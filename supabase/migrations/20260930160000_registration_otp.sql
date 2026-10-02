-- Đăng ký tài khoản có xác thực email bằng mã OTP 6 số.
--
-- Vì sao cần "bí mật máy chủ" (app_secrets): web chỉ dùng publishable key (ai cũng có), nên nếu hàm đăng ký gọi thẳng được thì bot bỏ qua OTP.
-- Mọi hàm đăng ký nhận p_secret và chỉ chạy khi p_secret khớp giá trị trong bảng app_secrets — giá trị này chỉ có ở database và ở
-- biến môi trường AUTH_SERVER_SECRET của máy chủ Next.js (KHÔNG nằm trong git). Cách tạo: xem .env.example.
-- Hàm cũ app_register (đăng ký không cần OTP, gọi được bằng publishable key) bị xóa.

create table public.app_secrets (
  key   text primary key,
  value text not null
);
alter table public.app_secrets enable row level security;  -- không có policy: chỉ hàm security definer đọc được

create function public._server_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_secrets where key = 'server_secret' and length(value) >= 32 and value = coalesce(p_secret, ''));
$$;

alter table public.users add column email_verified_at timestamptz;  -- null: tài khoản cũ (tạo trước khi có OTP) hoặc do admin tạo

-- Đăng ký đang chờ nhập mã OTP (chưa tạo tài khoản). Chỉ lưu băm của mật khẩu và của mã.
create table public.pending_registrations (
  email         text primary key,
  password_hash text not null,
  display_name  text,
  otp_hash      text not null,
  expires_at    timestamptz not null,
  attempts      int not null default 0,                 -- số lần nhập sai mã hiện tại
  send_count    int not null default 1,                 -- số mã đã gửi trong khung 1 giờ
  window_start  timestamptz not null default now(),
  last_sent_at  timestamptz not null default now(),
  created_at    timestamptz not null default now()
);
alter table public.pending_registrations enable row level security;

/** Mã 6 số ngẫu nhiên mật mã học. */
create function public._new_otp() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  b bytea := extensions.gen_random_bytes(4);
begin
  return lpad((((get_byte(b, 0)::bigint * 16777216) + (get_byte(b, 1) * 65536) + (get_byte(b, 2) * 256) + get_byte(b, 3)) % 1000000)::text, 6, '0');
end;
$$;

create function public._otp_hash(p_email text, p_code text) returns text
language sql immutable security definer set search_path = '' as $$
  select encode(extensions.digest(p_email || ':' || coalesce(p_code, ''), 'sha256'), 'hex');
$$;

/**
 * Bước 1: nhận thông tin đăng ký, tạo bản ghi chờ và trả về mã OTP để MÁY CHỦ gửi email (mã không bao giờ trả về trình duyệt).
 * Trả về { code } hoặc { error: 'invalid_email' | 'weak_password' | 'exists' | 'wait' (kèm seconds) | 'too_many' }.
 */
create function public.app_register_start(p_secret text, p_email text, p_password text, p_display_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_p     public.pending_registrations;
  v_code  text;
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then return jsonb_build_object('error', 'invalid_email'); end if;
  if length(coalesce(p_password, '')) < 8 or length(p_password) > 72 then return jsonb_build_object('error', 'weak_password'); end if;
  if exists (select 1 from public.users where email = v_email) then return jsonb_build_object('error', 'exists'); end if;

  delete from public.pending_registrations where expires_at < now() - interval '1 day';
  select * into v_p from public.pending_registrations where email = v_email for update;
  if v_p.email is not null then
    if v_p.last_sent_at > now() - interval '60 seconds' then
      return jsonb_build_object('error', 'wait', 'seconds', ceil(extract(epoch from (v_p.last_sent_at + interval '60 seconds' - now())))::int);
    end if;
    if v_p.window_start > now() - interval '1 hour' and v_p.send_count >= 5 then return jsonb_build_object('error', 'too_many'); end if;
  end if;

  v_code := public._new_otp();
  insert into public.pending_registrations (email, password_hash, display_name, otp_hash, expires_at)
  values (v_email, public._hash_password(p_password), nullif(left(trim(coalesce(p_display_name, '')), 100), ''), public._otp_hash(v_email, v_code), now() + interval '10 minutes')
  on conflict (email) do update set
    password_hash = excluded.password_hash, display_name = excluded.display_name, otp_hash = excluded.otp_hash,
    expires_at = excluded.expires_at, attempts = 0, last_sent_at = now(),
    send_count = case when public.pending_registrations.window_start > now() - interval '1 hour' then public.pending_registrations.send_count + 1 else 1 end,
    window_start = case when public.pending_registrations.window_start > now() - interval '1 hour' then public.pending_registrations.window_start else now() end;
  return jsonb_build_object('code', v_code);
end;
$$;

/** Gửi lại mã cho đăng ký đang chờ (cách nhau ≥ 60 giây, tối đa 5 mã/giờ). Trả về { code } hoặc { error: 'no_pending' | 'wait' | 'too_many' }. */
create function public.app_register_resend(p_secret text, p_email text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_p     public.pending_registrations;
  v_code  text;
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_p from public.pending_registrations where email = v_email for update;
  if v_p.email is null then return jsonb_build_object('error', 'no_pending'); end if;
  if v_p.last_sent_at > now() - interval '60 seconds' then
    return jsonb_build_object('error', 'wait', 'seconds', ceil(extract(epoch from (v_p.last_sent_at + interval '60 seconds' - now())))::int);
  end if;
  if v_p.window_start > now() - interval '1 hour' and v_p.send_count >= 5 then return jsonb_build_object('error', 'too_many'); end if;

  v_code := public._new_otp();
  update public.pending_registrations set otp_hash = public._otp_hash(v_email, v_code), expires_at = now() + interval '10 minutes', attempts = 0, last_sent_at = now(),
    send_count = case when window_start > now() - interval '1 hour' then send_count + 1 else 1 end,
    window_start = case when window_start > now() - interval '1 hour' then window_start else now() end
  where email = v_email;
  return jsonb_build_object('code', v_code);
end;
$$;

/** Huỷ đăng ký đang chờ (dùng khi gửi email thất bại để người dùng thử lại ngay, không bị chặn 60 giây). */
create function public.app_register_cancel(p_secret text, p_email text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.pending_registrations where email = lower(trim(coalesce(p_email, '')));
end;
$$;

/**
 * Bước 2: kiểm tra mã. Đúng → tạo tài khoản (role luôn 'user', đã xác thực email) + phiên đăng nhập → { token, user }.
 * Sai → { error: 'invalid_code', remaining } (tối đa 5 lần rồi phải xin mã mới). Lỗi khác: 'no_pending' | 'expired' | 'too_many_attempts' | 'exists'.
 */
create function public.app_register_verify(p_secret text, p_email text, p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_p     public.pending_registrations;
  v_user  public.users;
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_p from public.pending_registrations where email = v_email for update;
  if v_p.email is null then return jsonb_build_object('error', 'no_pending'); end if;
  if v_p.expires_at < now() then
    delete from public.pending_registrations where email = v_email;
    return jsonb_build_object('error', 'expired');
  end if;
  if v_p.attempts >= 5 then
    delete from public.pending_registrations where email = v_email;
    return jsonb_build_object('error', 'too_many_attempts');
  end if;

  if coalesce(p_code, '') !~ '^\d{6}$' or v_p.otp_hash <> public._otp_hash(v_email, p_code) then
    update public.pending_registrations set attempts = attempts + 1 where email = v_email;
    if v_p.attempts + 1 >= 5 then
      delete from public.pending_registrations where email = v_email;
      return jsonb_build_object('error', 'too_many_attempts');
    end if;
    return jsonb_build_object('error', 'invalid_code', 'remaining', 5 - (v_p.attempts + 1));
  end if;

  if exists (select 1 from public.users where email = v_email) then
    delete from public.pending_registrations where email = v_email;
    return jsonb_build_object('error', 'exists');
  end if;

  insert into public.users (email, password_hash, role, display_name, email_verified_at)
  values (v_email, v_p.password_hash, 'user', v_p.display_name, now())
  returning * into v_user;
  delete from public.pending_registrations where email = v_email;

  return jsonb_build_object(
    'token', public._create_session(v_user.id),
    'user', jsonb_build_object('id', v_user.id, 'email', v_user.email, 'role', v_user.role, 'display_name', v_user.display_name)
  );
exception when unique_violation then
  return jsonb_build_object('error', 'exists');
end;
$$;

-- Đăng ký cũ không cần OTP: gỡ bỏ.
drop function public.app_register(text, text, text);

revoke execute on function public._server_ok(text), public._new_otp(), public._otp_hash(text, text) from public, anon, authenticated;
revoke execute on function
  public.app_register_start(text, text, text, text), public.app_register_resend(text, text),
  public.app_register_cancel(text, text), public.app_register_verify(text, text, text) from public;
grant execute on function
  public.app_register_start(text, text, text, text), public.app_register_resend(text, text),
  public.app_register_cancel(text, text), public.app_register_verify(text, text, text) to anon, authenticated;
