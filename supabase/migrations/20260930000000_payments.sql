-- Thanh toán (TechSpec: VietQR + Momo; bảng payments). Hiện làm VietQR / chuyển khoản, admin đối soát thủ công rồi kích hoạt.
-- Momo: đã có trong TechSpec nhưng chưa có khóa merchant → giao diện hiện "Sắp có", cột method đã cho phép 'momo'.
-- payment_accounts / payments bật RLS và KHÔNG có policy: chỉ đọc/ghi qua hàm security definer.

-- ── Hạn dùng gói trả phí ──────────────────────────────────────
alter table public.users add column plan_expires_at timestamptz;  -- null = không hết hạn (gói mặc định hoặc admin cấp tay)

/** Gói đang hiệu lực của một người dùng: gói trả phí hết hạn thì quay về gói mặc định. */
create function public._effective_plan(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when u.plan_expires_at is not null and u.plan_expires_at <= now() then (select slug from public.plans where is_default limit 1)
    else u.plan_slug
  end
  from public.users u where u.id = p_user;
$$;

-- Hạn mức AI theo gói còn hiệu lực (thay bản trong 20260929170100_ai_subject_fix.sql; giữ nguyên phần còn lại).
create or replace function public._ai_subject(p_token text, p_anon text, out o_subject text, out o_user uuid, out o_limit int, out o_plan text, out o_unlimited boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_sess jsonb := public.app_session(p_token);
begin
  if v_sess is not null then
    o_user := (v_sess ->> 'id')::uuid;
    o_subject := 'u:' || (v_sess ->> 'id');
    o_plan := public._effective_plan(o_user);
    if (v_sess ->> 'role') in ('admin', 'editor') then
      o_limit := null;
    else
      select pl.ai_daily_limit into o_limit from public.plans pl where pl.slug = o_plan;
    end if;
  else
    if p_anon ~ '^[a-f0-9]{24,64}$' then
      o_subject := 'a:' || p_anon;
    end if;
    select pl.slug, pl.ai_daily_limit into o_plan, o_limit from public.plans pl where pl.is_default limit 1;
  end if;
  o_unlimited := o_limit is null;
end;
$$;

-- ── Tài khoản nhận tiền (sinh mã VietQR) ──────────────────────
create table public.payment_accounts (
  id           uuid primary key default gen_random_uuid(),
  bank_code    text not null check (bank_code ~ '^[A-Za-z0-9]{2,20}$'),   -- mã ngân hàng của VietQR (MB, VCB, TCB…)
  bank_name    text not null check (length(bank_name) between 2 and 100),
  account_no   text not null check (account_no ~ '^\d{6,20}$'),
  account_name text not null check (length(account_name) between 2 and 100),
  is_active    boolean not null default false,                             -- tài khoản đang hiện ở trang thanh toán
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger payment_accounts_updated_at before update on public.payment_accounts for each row execute function public.set_updated_at();
create unique index payment_accounts_one_active on public.payment_accounts (is_active) where is_active;
alter table public.payment_accounts enable row level security;

-- ── Giao dịch ─────────────────────────────────────────────────
create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^XT[A-Z0-9]{6}$'),       -- nội dung chuyển khoản để đối soát
  user_id     uuid references public.users (id) on delete set null,
  kind        text not null check (kind in ('plan', 'booking', 'gift')),
  item_slug   text,                                                        -- kind = plan: slug gói
  target_id   uuid,                                                        -- kind = booking | gift: id lịch / quà tặng
  title       text not null,
  payer_name  text,
  payer_phone text,
  amount      int not null check (amount > 0),                             -- VNĐ, chốt tại thời điểm tạo đơn
  method      text not null check (method in ('vietqr', 'momo', 'ck')),
  status      text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  account_id  uuid references public.payment_accounts (id) on delete set null,
  admin_note  text check (length(admin_note) <= 2000),
  paid_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger payments_updated_at before update on public.payments for each row execute function public.set_updated_at();
create index payments_status_created_idx on public.payments (status, created_at desc);
create index payments_user_idx on public.payments (user_id, created_at desc) where user_id is not null;
create index payments_target_idx on public.payments (target_id) where target_id is not null;
alter table public.payments enable row level security;

-- ── Hàm công khai ─────────────────────────────────────────────

/**
 * Tạo đơn thanh toán (hoặc lấy lại đơn đang chờ của cùng mục). p_kind: plan | booking | gift; p_ref: slug gói / id lịch / id quà.
 * Trả về { id, code, amount, title, method, account } hoặc { error: 'method' | 'no_account' | 'login' | 'invalid' | 'paid' }.
 */
create function public.app_create_payment(p_token text, p_kind text, p_ref text, p_method text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user   uuid := (public.app_session(p_token) ->> 'id')::uuid;
  v_acc    public.payment_accounts;
  v_pay    public.payments;
  v_amount int;
  v_title  text;
  v_item   text;
  v_target uuid;
  v_payer  text;
  v_phone  text;
  v_code   text;
  v_chars  constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if p_method <> 'vietqr' then return jsonb_build_object('error', 'method'); end if;
  select * into v_acc from public.payment_accounts where is_active;
  if v_acc.id is null then return jsonb_build_object('error', 'no_account'); end if;

  if p_kind = 'plan' then
    if v_user is null then return jsonb_build_object('error', 'login'); end if;
    select pl.price, 'Gói ' || pl.name, pl.slug, coalesce(u.display_name, u.email)
      into v_amount, v_title, v_item, v_payer
      from public.plans pl, public.users u
      where pl.slug = p_ref and pl.is_active and pl.price > 0 and pl.period in ('month', 'year') and u.id = v_user;
    if v_item is null then return jsonb_build_object('error', 'invalid'); end if;
    select * into v_pay from public.payments where kind = 'plan' and user_id = v_user and item_slug = v_item and status = 'pending';

  elsif p_kind in ('booking', 'gift') then
    if p_ref !~* '^[0-9a-f-]{36}$' then return jsonb_build_object('error', 'invalid'); end if;
    v_target := p_ref::uuid;
    if p_kind = 'booking' then
      select b.amount, 'Đặt lịch ' || bp.name, b.name, b.phone into v_amount, v_title, v_payer, v_phone
        from public.bookings b join public.booking_plans bp on bp.slug = b.plan_slug
        where b.id = v_target and b.status <> 'cancelled';
    else
      select g.amount, 'Quà tặng ' || gp.name, g.sender_name, g.sender_phone into v_amount, v_title, v_payer, v_phone
        from public.gifts g join public.gift_packages gp on gp.slug = g.package_slug
        where g.id = v_target and g.status <> 'cancelled';
    end if;
    if v_amount is null or v_amount <= 0 then return jsonb_build_object('error', 'invalid'); end if;
    if exists (select 1 from public.payments where target_id = v_target and status = 'paid') then return jsonb_build_object('error', 'paid'); end if;
    select * into v_pay from public.payments where kind = p_kind and target_id = v_target and status = 'pending';
  else
    return jsonb_build_object('error', 'invalid');
  end if;

  if v_pay.id is null then
    loop
      v_code := 'XT' || (select string_agg(substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1), '') from generate_series(1, 6));
      exit when not exists (select 1 from public.payments where code = v_code);
    end loop;
    insert into public.payments (code, user_id, kind, item_slug, target_id, title, payer_name, payer_phone, amount, method, account_id)
    values (v_code, v_user, p_kind, v_item, v_target, v_title, v_payer, v_phone, v_amount, p_method, v_acc.id)
    returning * into v_pay;
  else
    update public.payments set account_id = v_acc.id, amount = v_amount, method = p_method where id = v_pay.id returning * into v_pay;
  end if;

  return jsonb_build_object(
    'id', v_pay.id, 'code', v_pay.code, 'amount', v_pay.amount, 'title', v_pay.title, 'method', v_pay.method,
    'account', jsonb_build_object('bank_code', v_acc.bank_code, 'bank_name', v_acc.bank_name, 'account_no', v_acc.account_no, 'account_name', v_acc.account_name));
end;
$$;

/** Gói đang dùng + hạn của người đang đăng nhập. */
create function public.app_my_plan(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'plan_slug', public._effective_plan(u.id),
    'expires_at', case when u.plan_expires_at > now() then u.plan_expires_at end)
  from public.users u where u.id = (public.app_session(p_token) ->> 'id')::uuid;
$$;

/** Giao dịch của người đang đăng nhập (mới nhất trước). */
create function public.app_my_payments(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'code', p.code, 'title', p.title, 'amount', p.amount, 'status', p.status, 'created_at', p.created_at, 'paid_at', p.paid_at)
    order by p.created_at desc), '[]'::jsonb)
  from public.payments p
  where p.user_id = (public.app_session(p_token) ->> 'id')::uuid;
$$;

-- ── Hàm quản trị (chỉ admin) ──────────────────────────────────

create function public.admin_payment_list(p_token text, p_q text, p_status text, p_limit int, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q    text := nullif(btrim(coalesce(p_q, '')), '');
  v_like text;
  v_res  jsonb;
begin
  perform public._require_admin(p_token);
  v_like := '%' || replace(replace(replace(coalesce(v_q, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  with base as (
    select p.* from public.payments p
    where v_q is null or p.code ilike v_like or p.title ilike v_like or coalesce(p.payer_name, '') ilike v_like or coalesce(p.payer_phone, '') ilike v_like
  ), page as (
    select * from base where p_status is null or status = p_status
    order by created_at desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select jsonb_build_object(
    'total',  (select count(*) from base where p_status is null or status = p_status),
    'counts', jsonb_build_object('all', (select count(*) from base), 'pending', (select count(*) from base where status = 'pending'),
                'paid', (select count(*) from base where status = 'paid'), 'cancelled', (select count(*) from base where status = 'cancelled')),
    -- Thống kê toàn hệ thống (không theo bộ lọc tìm kiếm).
    'stats',  jsonb_build_object(
                'revenue',        (select coalesce(sum(amount), 0) from public.payments where status = 'paid'),
                'pending_amount', (select coalesce(sum(amount), 0) from public.payments where status = 'pending'),
                'plan_paid',      (select count(*) from public.payments where status = 'paid' and kind = 'plan'),
                'service_paid',   (select count(*) from public.payments where status = 'paid' and kind in ('booking', 'gift'))),
    'rows',   coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc) from page p), '[]'::jsonb)
  ) into v_res;
  return v_res;
end;
$$;

/**
 * Đối soát một đơn đang chờ: 'paid' (đã nhận tiền) hoặc 'cancelled'. Chỉ đổi được từ 'pending'.
 * Đã thu tiền → kích hoạt: gói = gán gói + cộng hạn (1 tháng / 1 năm, cộng dồn nếu còn hạn); lịch đặt = chuyển 'pending' → 'confirmed'.
 * Trả về { ok: true } hoặc { error: 'invalid' | 'state' }.
 */
create function public.admin_payment_set_status(p_token text, p_id uuid, p_status text, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_p    public.payments;
  v_plan public.plans;
begin
  perform public._require_admin(p_token);
  select * into v_p from public.payments where id = p_id for update;
  if v_p.id is null or p_status not in ('paid', 'cancelled') then return jsonb_build_object('error', 'invalid'); end if;
  if v_p.status <> 'pending' then return jsonb_build_object('error', 'state'); end if;

  if p_status = 'paid' then
    if v_p.kind = 'plan' then
      select * into v_plan from public.plans where slug = v_p.item_slug;
      update public.users set
        plan_slug = v_p.item_slug,
        plan_expires_at = case when plan_slug = v_p.item_slug then greatest(coalesce(plan_expires_at, now()), now()) else now() end
                          + case v_plan.period when 'year' then interval '1 year' else interval '1 month' end
      where id = v_p.user_id;
    elsif v_p.kind = 'booking' then
      update public.bookings set status = 'confirmed' where id = v_p.target_id and status = 'pending';
    end if;
  end if;

  update public.payments set status = p_status, admin_note = nullif(btrim(coalesce(p_note, '')), ''),
    paid_at = case when p_status = 'paid' then now() end
  where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.admin_payment_account_list(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return coalesce((select jsonb_agg(to_jsonb(a) order by a.is_active desc, a.created_at desc) from public.payment_accounts a), '[]'::jsonb);
end;
$$;

/** Thêm (p_id null) hoặc sửa tài khoản. Tài khoản đầu tiên tự động được bật. */
create function public.admin_payment_account_save(p_token text, p_id uuid, p_bank_code text, p_bank_name text, p_account_no text, p_account_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_no   text := regexp_replace(coalesce(p_account_no, ''), '\s', '', 'g');
  v_name text := upper(btrim(coalesce(p_account_name, '')));
begin
  perform public._require_admin(p_token);
  if coalesce(p_bank_code, '') !~ '^[A-Za-z0-9]{2,20}$' or length(btrim(coalesce(p_bank_name, ''))) not between 2 and 100
     or v_no !~ '^\d{6,20}$' or length(v_name) not between 2 and 100 then
    return jsonb_build_object('error', 'invalid');
  end if;
  if p_id is null then
    insert into public.payment_accounts (bank_code, bank_name, account_no, account_name, is_active)
    values (p_bank_code, btrim(p_bank_name), v_no, v_name, not exists (select 1 from public.payment_accounts where is_active));
  else
    update public.payment_accounts set bank_code = p_bank_code, bank_name = btrim(p_bank_name), account_no = v_no, account_name = v_name where id = p_id;
    if not found then return jsonb_build_object('error', 'invalid'); end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

/** Chọn tài khoản hiển thị ở trang thanh toán (chỉ một tài khoản được bật). */
create function public.admin_payment_account_activate(p_token text, p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  if not exists (select 1 from public.payment_accounts where id = p_id) then return jsonb_build_object('error', 'invalid'); end if;
  update public.payment_accounts set is_active = false where is_active;
  update public.payment_accounts set is_active = true where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

/** Xóa tài khoản; nếu đang bật thì tự bật tài khoản mới nhất còn lại. Đơn cũ vẫn giữ (account_id → null). */
create function public.admin_payment_account_delete(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_was boolean;
begin
  perform public._require_admin(p_token);
  delete from public.payment_accounts where id = p_id returning is_active into v_was;
  if coalesce(v_was, false) then
    update public.payment_accounts set is_active = true
    where id = (select id from public.payment_accounts order by created_at desc limit 1);
  end if;
end;
$$;

-- ── Quyền gọi hàm ─────────────────────────────────────────────
revoke execute on function public._effective_plan(uuid) from public, anon, authenticated;
revoke execute on function
  public.app_create_payment(text, text, text, text), public.app_my_plan(text), public.app_my_payments(text),
  public.admin_payment_list(text, text, text, int, int), public.admin_payment_set_status(text, uuid, text, text),
  public.admin_payment_account_list(text), public.admin_payment_account_save(text, uuid, text, text, text, text),
  public.admin_payment_account_activate(text, uuid), public.admin_payment_account_delete(text, uuid) from public;
grant execute on function
  public.app_create_payment(text, text, text, text), public.app_my_plan(text), public.app_my_payments(text),
  public.admin_payment_list(text, text, text, int, int), public.admin_payment_set_status(text, uuid, text, text),
  public.admin_payment_account_list(text), public.admin_payment_account_save(text, uuid, text, text, text, text),
  public.admin_payment_account_activate(text, uuid), public.admin_payment_account_delete(text, uuid) to anon, authenticated;
