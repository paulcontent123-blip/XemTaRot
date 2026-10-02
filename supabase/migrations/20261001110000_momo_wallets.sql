-- Dọn cấu hình MoMo API (migration 20261001100000_momo_config đã được áp dụng trước đó, nay bỏ vì chuyển sang ví MoMo cá nhân).
drop function if exists public.admin_momo_get(text);
drop function if exists public.admin_momo_save(text, text, text, text, text, boolean);
drop function if exists public.admin_momo_delete(text);
drop function if exists public.system_momo_get(text);
drop table if exists public.momo_config;

-- Ví MoMo nhận tiền (thanh toán thủ công như chuyển khoản): admin thêm số điện thoại + tên chủ ví + ảnh mã QR nhận tiền.
-- Khách chọn "Ví MoMo" → thấy QR + số điện thoại + nội dung (mã đơn) → chuyển tiền → bấm "Tôi đã thanh toán" → admin đối soát và duyệt (cùng luồng với VietQR).
-- momo_wallets bật RLS và KHÔNG có policy: chỉ đọc/ghi qua các hàm security definer. Chỉ một ví được bật tại một thời điểm.

create table public.momo_wallets (
  id         uuid primary key default gen_random_uuid(),
  phone      text not null check (phone ~ '^(\+?84|0)\d{9}$'),
  owner_name text not null check (length(owner_name) between 2 and 100),
  qr_url     text check (qr_url is null or (qr_url ~ '^https://' and length(qr_url) <= 500)),
  note       text check (note is null or length(note) <= 200),
  is_active  boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger momo_wallets_updated_at before update on public.momo_wallets for each row execute function public.set_updated_at();
create unique index momo_wallets_one_active on public.momo_wallets (is_active) where is_active;
alter table public.momo_wallets enable row level security;

alter table public.payments add column wallet_id uuid references public.momo_wallets (id) on delete set null;

-- ── Hàm quản trị (chỉ admin) ──────────────────────────────────
create function public.admin_momo_wallet_list(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return coalesce((select jsonb_agg(to_jsonb(w) order by w.is_active desc, w.created_at desc) from public.momo_wallets w), '[]'::jsonb);
end;
$$;

/** Thêm (p_id null) hoặc sửa ví. p_active = true → tắt ví đang dùng khác. Ví đầu tiên tự động được bật. Lỗi: invalid. */
create function public.admin_momo_wallet_save(p_token text, p_id uuid, p_phone text, p_owner text, p_qr_url text, p_note text, p_active boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[\s.\-()]', '', 'g');
  v_owner text := btrim(coalesce(p_owner, ''));
  v_qr    text := nullif(btrim(coalesce(p_qr_url, '')), '');
  v_note  text := nullif(btrim(coalesce(p_note, '')), '');
  v_id    uuid := p_id;
  v_first boolean := not exists (select 1 from public.momo_wallets);
begin
  perform public._require_admin(p_token);
  if v_phone !~ '^(\+?84|0)\d{9}$' or length(v_owner) not between 2 and 100
     or (v_qr is not null and (v_qr !~ '^https://' or length(v_qr) > 500)) or length(coalesce(v_note, '')) > 200 then
    return jsonb_build_object('error', 'invalid');
  end if;
  if p_id is null then
    insert into public.momo_wallets (phone, owner_name, qr_url, note) values (v_phone, upper(v_owner), v_qr, v_note) returning id into v_id;
  else
    update public.momo_wallets set phone = v_phone, owner_name = upper(v_owner), qr_url = v_qr, note = v_note where id = p_id;
    if not found then return jsonb_build_object('error', 'invalid'); end if;
  end if;
  if coalesce(p_active, false) or v_first then
    update public.momo_wallets set is_active = false where is_active and id <> v_id;
    update public.momo_wallets set is_active = true where id = v_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

/** Bật một ví (tắt ví đang dùng). */
create function public.admin_momo_wallet_activate(p_token text, p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  if not exists (select 1 from public.momo_wallets where id = p_id) then return jsonb_build_object('error', 'invalid'); end if;
  update public.momo_wallets set is_active = false where is_active;
  update public.momo_wallets set is_active = true where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

/** Tắt ví (khách không còn thấy MoMo khi không có ví nào được bật). */
create function public.admin_momo_wallet_deactivate(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  update public.momo_wallets set is_active = false where id = p_id;
end;
$$;

create function public.admin_momo_wallet_delete(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  delete from public.momo_wallets where id = p_id; -- đơn cũ vẫn giữ (wallet_id → null)
end;
$$;

/** Khách có thấy được lựa chọn MoMo không (có ví đang bật). */
create function public.app_momo_available() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.momo_wallets where is_active);
$$;

-- ── Tạo đơn: method 'momo' = ví MoMo đang bật (giao diện khách hiện QR + số điện thoại) ──────────────────
create or replace function public.app_create_payment(p_token text, p_kind text, p_ref text, p_method text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user   uuid := (public.app_session(p_token) ->> 'id')::uuid;
  v_acc    public.payment_accounts;
  v_wal    public.momo_wallets;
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
  if p_method not in ('vietqr', 'momo') then return jsonb_build_object('error', 'method'); end if;
  if p_method = 'vietqr' then
    select * into v_acc from public.payment_accounts where is_active;
    if v_acc.id is null then return jsonb_build_object('error', 'no_account'); end if;
  else
    select * into v_wal from public.momo_wallets where is_active;
    if v_wal.id is null then return jsonb_build_object('error', 'no_account'); end if;
  end if;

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
    insert into public.payments (code, user_id, kind, item_slug, target_id, title, payer_name, payer_phone, amount, method, account_id, wallet_id)
    values (v_code, v_user, p_kind, v_item, v_target, v_title, v_payer, v_phone, v_amount, p_method, v_acc.id, v_wal.id)
    returning * into v_pay;
  else
    -- Đơn đang chờ của cùng mục: cập nhật phương thức mới khách chọn (đổi giữa VietQR ↔ MoMo).
    update public.payments set account_id = v_acc.id, wallet_id = v_wal.id, amount = v_amount, method = p_method where id = v_pay.id returning * into v_pay;
  end if;

  return jsonb_build_object(
    'id', v_pay.id, 'code', v_pay.code, 'amount', v_pay.amount, 'title', v_pay.title, 'method', v_pay.method,
    'status', v_pay.status, 'confirmed', v_pay.customer_confirmed_at is not null,
    'reject_reason', case when v_pay.customer_confirmed_at is null then v_pay.reject_reason end,
    'account', case when v_acc.id is null then null else jsonb_build_object(
      'bank_code', v_acc.bank_code, 'bank_name', v_acc.bank_name, 'account_no', v_acc.account_no, 'account_name', v_acc.account_name) end,
    'wallet', case when v_wal.id is null then null else jsonb_build_object('phone', v_wal.phone, 'owner_name', v_wal.owner_name, 'qr_url', v_wal.qr_url) end);
end;
$$;

-- Xem lại đơn: thêm ví MoMo (đơn MoMo giữ ví đã chọn lúc tạo, kể cả khi admin đổi ví sau đó).
create or replace function public.app_payment_view(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_p   public.payments;
  v_acc public.payment_accounts;
  v_wal public.momo_wallets;
begin
  select * into v_p from public.payments where code = upper(btrim(coalesce(p_code, '')));
  if v_p.id is null then return null; end if;
  if v_p.method = 'momo' then
    select * into v_wal from public.momo_wallets where id = v_p.wallet_id;
    if v_wal.id is null then select * into v_wal from public.momo_wallets where is_active; end if;
  else
    select * into v_acc from public.payment_accounts where id = v_p.account_id;
    if v_acc.id is null then select * into v_acc from public.payment_accounts where is_active; end if;
  end if;
  return jsonb_build_object(
    'id', v_p.id, 'code', v_p.code, 'amount', v_p.amount, 'title', v_p.title, 'status', v_p.status, 'method', v_p.method,
    'confirmed', v_p.customer_confirmed_at is not null,
    'reject_reason', case when v_p.status = 'pending' and v_p.customer_confirmed_at is null then v_p.reject_reason end,
    'account', case when v_acc.id is null then null else jsonb_build_object(
      'bank_code', v_acc.bank_code, 'bank_name', v_acc.bank_name, 'account_no', v_acc.account_no, 'account_name', v_acc.account_name) end,
    'wallet', case when v_wal.id is null then null else jsonb_build_object('phone', v_wal.phone, 'owner_name', v_wal.owner_name, 'qr_url', v_wal.qr_url) end);
end;
$$;

revoke execute on function
  public.admin_momo_wallet_list(text), public.admin_momo_wallet_save(text, uuid, text, text, text, text, boolean),
  public.admin_momo_wallet_activate(text, uuid), public.admin_momo_wallet_deactivate(text, uuid), public.admin_momo_wallet_delete(text, uuid),
  public.app_momo_available() from public;
grant execute on function
  public.admin_momo_wallet_list(text), public.admin_momo_wallet_save(text, uuid, text, text, text, text, boolean),
  public.admin_momo_wallet_activate(text, uuid), public.admin_momo_wallet_deactivate(text, uuid), public.admin_momo_wallet_delete(text, uuid),
  public.app_momo_available() to anon, authenticated;
