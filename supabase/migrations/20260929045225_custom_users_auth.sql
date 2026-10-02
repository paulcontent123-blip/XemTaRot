-- Đăng nhập bằng bảng users riêng (KHÔNG dùng Supabase Authentication).
--
-- Thiết kế bảo mật:
--   * Mật khẩu lưu dạng bcrypt (pgcrypto crypt + gen_salt('bf')), không lưu mật khẩu gốc.
--   * Phiên đăng nhập: trình duyệt giữ token ngẫu nhiên trong cookie httpOnly; DB chỉ lưu SHA-256 của token.
--   * Bảng users / user_sessions / login_attempts bật RLS và KHÔNG có policy → không ai đọc/ghi trực tiếp
--     được bằng publishable key. Mọi thao tác đi qua các hàm security definer bên dưới.
--   * Chặn dò mật khẩu: sai quá 10 lần / 15 phút cho một email → tạm khóa đăng nhập email đó.

-- ── Gỡ phần dùng Supabase Auth (bảng profiles đang trống) ─────
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();
drop policy if exists "admin read" on public.leads;
drop function if exists public.staff_role();
drop function if exists public.is_staff();
drop function if exists public.is_admin();
drop table if exists public.profiles;

-- ── Bảng ──────────────────────────────────────────────────────
create table public.users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  password_hash text not null,
  role          text not null default 'user' check (role in ('admin', 'editor', 'user')),
  display_name  text,
  is_active     boolean not null default true,
  last_login_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create trigger users_updated_at before update on public.users for each row execute function public.set_updated_at();

create table public.user_sessions (
  token_hash text primary key,                 -- SHA-256 (hex) của token trong cookie
  user_id    uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index user_sessions_user_idx on public.user_sessions (user_id);
create index user_sessions_expires_idx on public.user_sessions (expires_at);

create table public.login_attempts (
  id           bigint generated always as identity primary key,
  email        text not null,
  attempted_at timestamptz not null default now()
);

create index login_attempts_email_idx on public.login_attempts (email, attempted_at desc);

alter table public.users          enable row level security;
alter table public.user_sessions  enable row level security;
alter table public.login_attempts enable row level security;
-- Cố ý không tạo policy: chỉ các hàm security definer bên dưới được truy cập.

-- ── Hàm nội bộ ────────────────────────────────────────────────
create function public._hash_token(p_token text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(p_token, 'sha256'), 'hex');
$$;

create function public._hash_password(p_password text) returns text
language sql volatile set search_path = '' as $$
  select extensions.crypt(p_password, extensions.gen_salt('bf', 10));
$$;

/** Tạo phiên mới cho user, trả về token gốc (chỉ trả về đúng 1 lần). */
create function public._create_session(p_user_id uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  insert into public.user_sessions (token_hash, user_id, expires_at)
  values (public._hash_token(v_token), p_user_id, now() + interval '30 days');
  -- Dọn phiên hết hạn và lượt đăng nhập cũ.
  delete from public.user_sessions where expires_at < now();
  delete from public.login_attempts where attempted_at < now() - interval '1 day';
  return v_token;
end;
$$;

-- ── Hàm công khai (gọi qua RPC bằng publishable key) ──────────

/** Đăng nhập. Trả về { token, user } hoặc { error: 'invalid' | 'locked' | 'inactive' }. */
create function public.app_login(p_email text, p_password text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user  public.users;
  v_fails int;
begin
  select count(*) into v_fails from public.login_attempts
  where email = v_email and attempted_at > now() - interval '15 minutes';
  if v_fails >= 10 then
    return jsonb_build_object('error', 'locked');
  end if;

  select * into v_user from public.users where email = v_email;

  -- Luôn chạy bcrypt (kể cả khi email không tồn tại) để thời gian phản hồi không lộ email nào có thật.
  if v_user.id is null
     or v_user.password_hash <> extensions.crypt(coalesce(p_password, ''), v_user.password_hash) then
    if v_user.id is null then
      perform extensions.crypt(coalesce(p_password, ''), '$2a$10$abcdefghijklmnopqrstuu');
    end if;
    insert into public.login_attempts (email) values (v_email);
    return jsonb_build_object('error', 'invalid');
  end if;

  if not v_user.is_active then
    return jsonb_build_object('error', 'inactive');
  end if;

  delete from public.login_attempts where email = v_email;
  update public.users set last_login_at = now() where id = v_user.id;

  return jsonb_build_object(
    'token', public._create_session(v_user.id),
    'user', jsonb_build_object('id', v_user.id, 'email', v_user.email, 'role', v_user.role, 'display_name', v_user.display_name)
  );
end;
$$;

/** Đăng ký khách hàng. Role luôn là 'user'. Trả về { token, user } hoặc { error: 'invalid_email' | 'weak_password' | 'exists' }. */
create function public.app_register(p_email text, p_password text, p_display_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user  public.users;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then
    return jsonb_build_object('error', 'invalid_email');
  end if;
  if length(coalesce(p_password, '')) < 8 or length(p_password) > 72 then
    return jsonb_build_object('error', 'weak_password');
  end if;
  if exists (select 1 from public.users where email = v_email) then
    return jsonb_build_object('error', 'exists');
  end if;

  insert into public.users (email, password_hash, role, display_name)
  values (v_email, public._hash_password(p_password), 'user', nullif(left(trim(coalesce(p_display_name, '')), 100), ''))
  returning * into v_user;

  return jsonb_build_object(
    'token', public._create_session(v_user.id),
    'user', jsonb_build_object('id', v_user.id, 'email', v_user.email, 'role', v_user.role, 'display_name', v_user.display_name)
  );
exception when unique_violation then
  return jsonb_build_object('error', 'exists');
end;
$$;

/** Người dùng của phiên (token trong cookie). null nếu token sai / hết hạn / tài khoản bị khóa. */
create function public.app_session(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'email', u.email, 'role', u.role, 'display_name', u.display_name)
  from public.user_sessions s
  join public.users u on u.id = s.user_id
  where s.token_hash = public._hash_token(coalesce(p_token, ''))
    and s.expires_at > now()
    and u.is_active;
$$;

/** Đăng xuất: xóa phiên. */
create function public.app_logout(p_token text) returns void
language sql volatile security definer set search_path = '' as $$
  delete from public.user_sessions where token_hash = public._hash_token(coalesce(p_token, ''));
$$;

/** Số lead — chỉ admin. Trả về null nếu token không phải admin. */
create function public.admin_lead_count(p_token text) returns bigint
language sql stable security definer set search_path = '' as $$
  select case
    when (public.app_session(p_token) ->> 'role') = 'admin' then (select count(*) from public.leads)
    else null
  end;
$$;

-- ── Quyền gọi hàm ─────────────────────────────────────────────
revoke execute on function public._hash_token(text), public._hash_password(text), public._create_session(uuid) from public, anon, authenticated;
revoke execute on function public.app_login(text, text), public.app_register(text, text, text), public.app_session(text),
  public.app_logout(text), public.admin_lead_count(text) from public;
grant execute on function public.app_login(text, text), public.app_register(text, text, text), public.app_session(text),
  public.app_logout(text), public.admin_lead_count(text) to anon, authenticated;
