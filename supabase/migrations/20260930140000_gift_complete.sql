-- Hoàn thiện tính năng Quà tặng:
--  1) Admin từ chối xác nhận thanh toán kèm lý do (đơn quay về "Chưa thanh toán", khách thấy lý do).
--  2) Thanh toán được xác nhận → tự phát hành voucher (mã, số buổi, hạn dùng).
--  3) Trang thiệp cho người nhận, dùng voucher khi đặt lịch (miễn phí gói, trừ buổi), quà gắn với tài khoản người tặng.

-- ══ 1. Từ chối thanh toán kèm lý do ═══════════════════════════════════════
alter table public.payments add column reject_reason text check (length(reject_reason) <= 300), add column rejected_at timestamptz;

/** Admin từ chối xác nhận đơn khách đã báo thanh toán (vd. chuyển chưa đủ tiền). Đơn quay về "chưa thanh toán" kèm lý do. */
create function public.admin_payment_reject(p_token text, p_id uuid, p_reason text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_p      public.payments;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform public._require_admin(p_token);
  if length(v_reason) < 3 or length(v_reason) > 300 then return jsonb_build_object('error', 'invalid'); end if;
  select * into v_p from public.payments where id = p_id for update;
  if v_p.id is null then return jsonb_build_object('error', 'invalid'); end if;
  if v_p.status <> 'pending' then return jsonb_build_object('error', 'state'); end if;
  if v_p.customer_confirmed_at is null then return jsonb_build_object('error', 'unconfirmed'); end if;
  update public.payments set customer_confirmed_at = null, reject_reason = v_reason, rejected_at = now() where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

-- Khách báo lại "Đã thanh toán" thì xóa lý do cũ.
create or replace function public.app_payment_mark(p_code text, p_confirmed boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_p public.payments;
begin
  update public.payments
     set customer_confirmed_at = case when p_confirmed then coalesce(customer_confirmed_at, now()) end,
         reject_reason = case when p_confirmed then null else reject_reason end
   where code = upper(btrim(coalesce(p_code, ''))) and status = 'pending'
   returning * into v_p;
  if v_p.id is null then return jsonb_build_object('error', 'state'); end if;
  return jsonb_build_object('ok', true, 'confirmed', v_p.customer_confirmed_at is not null);
end;
$$;

create or replace function public.app_payment_view(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_p   public.payments;
  v_acc public.payment_accounts;
begin
  select * into v_p from public.payments where code = upper(btrim(coalesce(p_code, '')));
  if v_p.id is null then return null; end if;
  select * into v_acc from public.payment_accounts where id = v_p.account_id;
  if v_acc.id is null then select * into v_acc from public.payment_accounts where is_active; end if;
  return jsonb_build_object(
    'id', v_p.id, 'code', v_p.code, 'amount', v_p.amount, 'title', v_p.title, 'status', v_p.status,
    'confirmed', v_p.customer_confirmed_at is not null,
    'reject_reason', case when v_p.status = 'pending' and v_p.customer_confirmed_at is null then v_p.reject_reason end,
    'account', case when v_acc.id is null then null else jsonb_build_object(
      'bank_code', v_acc.bank_code, 'bank_name', v_acc.bank_name, 'account_no', v_acc.account_no, 'account_name', v_acc.account_name) end);
end;
$$;

create or replace function public.app_my_payments(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'code', p.code, 'title', p.title, 'amount', p.amount, 'status', p.status,
    'confirmed', p.customer_confirmed_at is not null,
    'reject_reason', case when p.status = 'pending' and p.customer_confirmed_at is null then p.reject_reason end,
    'created_at', p.created_at, 'paid_at', p.paid_at)
    order by p.created_at desc), '[]'::jsonb)
  from public.payments p
  where p.user_id = (public.app_session(p_token) ->> 'id')::uuid;
$$;

-- ══ 2. Voucher: cấu hình gói quà + dữ liệu quà ═══════════════════════════
alter table public.gift_packages
  add column sessions          int  not null default 1 check (sessions between 1 and 20),      -- số buổi xem bài trong voucher
  add column booking_plan_slug text references public.booking_plans (slug) on update cascade,  -- gói xem bài được miễn phí khi dùng voucher
  add column valid_days        int  not null default 180 check (valid_days between 1 and 1095);  -- hạn dùng tính từ ngày phát hành mã

update public.gift_packages set sessions = 1, booking_plan_slug = 'tieu-chuan' where slug = 'gift-tieu-chuan';
update public.gift_packages set sessions = 1, booking_plan_slug = 'healing'    where slug = 'gift-healing';
update public.gift_packages set sessions = 3, booking_plan_slug = 'tieu-chuan' where slug = 'gift-vip-bundle';
alter table public.gift_packages alter column booking_plan_slug set not null;

alter table public.gifts
  add column user_id           uuid references public.users (id) on delete set null,   -- người tặng đã đăng nhập
  add column sessions_total    int,
  add column sessions_used     int not null default 0 check (sessions_used >= 0),
  add column booking_plan_slug text references public.booking_plans (slug) on update cascade,
  add column expires_at        timestamptz,
  add column sent_at           timestamptz;
create index gifts_user_idx on public.gifts (user_id) where user_id is not null;

-- Trạng thái mới 'issued' = đã phát hành mã, chờ admin gửi thiệp.
alter table public.gifts drop constraint gifts_status_check;
alter table public.gifts add constraint gifts_status_check check (status in ('pending', 'issued', 'sent', 'redeemed', 'cancelled'));

-- Quà đã có mã từ trước (admin cấp tay): bổ sung số buổi + hạn.
update public.gifts g set sessions_total = p.sessions, booking_plan_slug = p.booking_plan_slug,
  expires_at = coalesce(g.updated_at, g.created_at) + make_interval(days => p.valid_days)
from public.gift_packages p where p.slug = g.package_slug and g.voucher_code is not null;

alter table public.bookings add column voucher_gift_id uuid references public.gifts (id) on delete set null;  -- lịch đặt bằng voucher (amount = 0)

/** Chuẩn hóa mã voucher người dùng nhập: bỏ khoảng trắng/gạch, viết hoa, dựng lại dạng XT-XXXX-XXXX. */
create function public._norm_voucher(p_code text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  v text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if v = '' then return null; end if;
  if v ~ '^XT[A-Z0-9]{8}$' then return 'XT-' || substr(v, 3, 4) || '-' || substr(v, 7, 4); end if;
  return v;
end;
$$;

/** Phát hành voucher cho một quà: sinh mã, số buổi, hạn dùng (chỉ một lần; quà đã hủy thì bỏ qua). Trả về mã. */
create function public._gift_issue(p_id uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_g     public.gifts;
  v_pkg   public.gift_packages;
  v_code  text;
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  select * into v_g from public.gifts where id = p_id for update;
  if v_g.id is null or v_g.status = 'cancelled' then return null; end if;
  if v_g.voucher_code is not null then return v_g.voucher_code; end if;
  select * into v_pkg from public.gift_packages where slug = v_g.package_slug;
  loop
    v_code := 'XT-' || (select string_agg(substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1), '') from generate_series(1, 4))
              || '-' || (select string_agg(substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1), '') from generate_series(1, 4));
    exit when not exists (select 1 from public.gifts where voucher_code = v_code);
  end loop;
  update public.gifts set voucher_code = v_code, status = case when status = 'pending' then 'issued' else status end,
    sessions_total = v_pkg.sessions, sessions_used = 0, booking_plan_slug = v_pkg.booking_plan_slug,
    expires_at = now() + make_interval(days => v_pkg.valid_days)
  where id = p_id;
  return v_code;
end;
$$;

-- Thanh toán được xác nhận → phát hành voucher (thêm nhánh 'gift'; phần còn lại giữ nguyên).
create or replace function public.admin_payment_set_status(p_token text, p_id uuid, p_status text, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_p    public.payments;
  v_plan public.plans;
begin
  perform public._require_admin(p_token);
  select * into v_p from public.payments where id = p_id for update;
  if v_p.id is null or p_status not in ('paid', 'cancelled') then return jsonb_build_object('error', 'invalid'); end if;
  if v_p.status <> 'pending' then return jsonb_build_object('error', 'state'); end if;
  if p_status = 'paid' and v_p.customer_confirmed_at is null then return jsonb_build_object('error', 'unconfirmed'); end if;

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
    elsif v_p.kind = 'gift' then
      perform public._gift_issue(v_p.target_id);
    end if;
  end if;

  update public.payments set status = p_status, admin_note = nullif(btrim(coalesce(p_note, '')), ''),
    paid_at = case when p_status = 'paid' then now() end
  where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

-- app_create_payment: như bản trước, thêm reject_reason vào kết quả.
create or replace function public.app_create_payment(p_token text, p_kind text, p_ref text, p_method text) returns jsonb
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
    'status', v_pay.status, 'confirmed', v_pay.customer_confirmed_at is not null,
    'reject_reason', case when v_pay.customer_confirmed_at is null then v_pay.reject_reason end,
    'account', jsonb_build_object('bank_code', v_acc.bank_code, 'bank_name', v_acc.bank_name, 'account_no', v_acc.account_no, 'account_name', v_acc.account_name));
end;
$$;

-- ══ 3. Tạo quà (gắn tài khoản nếu đã đăng nhập) ═════════════════════════════
drop function public.app_create_gift(text, text, text, text, text, text, text);
create function public.app_create_gift(
  p_package text, p_sender_name text, p_sender_phone text, p_recipient_name text, p_recipient_zalo text, p_recipient_email text, p_message text, p_token text
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_pkg   public.gift_packages;
  v_phone text := regexp_replace(coalesce(p_sender_phone, ''), '[\s.\-()]', '', 'g');
  v_zalo  text := nullif(regexp_replace(coalesce(p_recipient_zalo, ''), '[\s.\-()]', '', 'g'), '');
  v_email text := nullif(lower(btrim(coalesce(p_recipient_email, ''))), '');
  v_name  text := btrim(coalesce(p_sender_name, ''));
  v_id    uuid;
begin
  select * into v_pkg from public.gift_packages where slug = p_package and is_active;
  if v_pkg.slug is null
     or length(v_name) < 2 or length(v_name) > 100
     or v_phone !~ '^\+?\d{9,12}$'
     or (v_zalo is null and v_email is null)
     or (v_zalo is not null and v_zalo !~ '^\+?\d{9,12}$')
     or (v_email is not null and (v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254))
     or length(coalesce(p_recipient_name, '')) > 100
     or length(coalesce(p_message, '')) > 500 then
    return jsonb_build_object('error', 'invalid');
  end if;
  if (select count(*) from public.gifts where sender_phone = v_phone and status <> 'cancelled' and created_at > now() - interval '24 hours') >= 3 then
    return jsonb_build_object('error', 'rate');
  end if;

  insert into public.gifts (package_slug, amount, sender_name, sender_phone, recipient_name, recipient_zalo, recipient_email, message, user_id)
  values (p_package, v_pkg.price, v_name, v_phone, nullif(btrim(coalesce(p_recipient_name, '')), ''), v_zalo, v_email, nullif(btrim(coalesce(p_message, '')), ''),
          (public.app_session(p_token) ->> 'id')::uuid)
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

-- ══ 4. Thiệp, kiểm tra + dùng voucher, quà của tôi ════════════════════════════

/** Dữ liệu trang thiệp (công khai theo mã): không lộ số điện thoại/email. Chỉ quà đã phát hành mã. */
create function public.app_gift_card(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'code', g.voucher_code, 'package_name', p.name, 'icon', p.icon,
    'sender_name', g.sender_name, 'recipient_name', g.recipient_name, 'message', g.message,
    'sessions_total', g.sessions_total, 'sessions_used', g.sessions_used, 'expires_at', g.expires_at, 'status', g.status,
    'plan_name', bp.name, 'plan_time_label', bp.time_label)
  from public.gifts g
  join public.gift_packages p on p.slug = g.package_slug
  left join public.booking_plans bp on bp.slug = g.booking_plan_slug
  where g.voucher_code = public._norm_voucher(p_code) and g.status in ('issued', 'sent', 'redeemed');
$$;

/** Kiểm tra mã khi đặt lịch. Trả về { ok, plan_slug, plan_name, remaining, expires_at, package_name } hoặc { error: 'invalid' | 'used' | 'expired' }. */
create function public.app_gift_check(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_g public.gifts;
begin
  select * into v_g from public.gifts where voucher_code = public._norm_voucher(p_code);
  if v_g.id is null or v_g.status not in ('issued', 'sent', 'redeemed') then return jsonb_build_object('error', 'invalid'); end if;
  if v_g.status = 'redeemed' or v_g.sessions_used >= coalesce(v_g.sessions_total, 0) then return jsonb_build_object('error', 'used'); end if;
  if v_g.expires_at is null or v_g.expires_at <= now() then return jsonb_build_object('error', 'expired'); end if;
  return jsonb_build_object('ok', true, 'plan_slug', v_g.booking_plan_slug, 'remaining', v_g.sessions_total - v_g.sessions_used,
    'expires_at', v_g.expires_at, 'package_name', (select name from public.gift_packages where slug = v_g.package_slug),
    'plan_name', (select name from public.booking_plans where slug = v_g.booking_plan_slug));
end;
$$;

-- Đặt lịch: thêm p_voucher (mã quà tặng). Có voucher hợp lệ → gói lấy theo voucher, giá 0, trừ 1 buổi khi khóa được khung giờ.
drop function public.app_create_booking(text, text, date, text, text, text, text, text, text);
create function public.app_create_booking(
  p_reader text, p_plan text, p_date date, p_time text,
  p_name text, p_phone text, p_topic text, p_notes text, p_token text, p_voucher text
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_now    timestamp := now() at time zone 'Asia/Ho_Chi_Minh';
  v_today  date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_days   int;
  v_times  text[];
  v_phone  text := regexp_replace(coalesce(p_phone, ''), '[\s.\-()]', '', 'g');
  v_name   text := btrim(coalesce(p_name, ''));
  v_vcode  text := public._norm_voucher(p_voucher);
  v_gift   public.gifts;
  v_slug   text := p_plan;
  v_plan   public.booking_plans;
  v_user   uuid;
  v_id     uuid;
begin
  select value::int into v_days from public.site_settings where key = 'booking_days_ahead';
  select string_to_array(value, ',') into v_times from public.site_settings where key = 'booking_slot_times';

  if v_vcode is not null then
    select * into v_gift from public.gifts where voucher_code = v_vcode for update;
    if v_gift.id is null or v_gift.status not in ('issued', 'sent') or v_gift.sessions_used >= coalesce(v_gift.sessions_total, 0)
       or v_gift.expires_at is null or v_gift.expires_at <= now() then
      return jsonb_build_object('error', 'voucher');
    end if;
    v_slug := v_gift.booking_plan_slug;
  end if;

  select * into v_plan from public.booking_plans where slug = v_slug and is_active;
  if v_plan.slug is null
     or not exists (select 1 from public.readers where slug = p_reader and is_active)
     or p_time is null or not (p_time = any (v_times))
     or p_date is null or p_date < v_today or p_date > v_today + (coalesce(v_days, 7) - 1)
     or length(v_name) < 2 or length(v_name) > 100
     or v_phone !~ '^\+?\d{9,12}$'
     or length(coalesce(p_notes, '')) > 1000
     or (nullif(p_topic, '') is not null and not exists (select 1 from public.topics where key = p_topic)) then
    return jsonb_build_object('error', 'invalid');
  end if;

  if p_date = v_today and (p_date + p_time::time) < v_now + interval '30 minutes' then
    return jsonb_build_object('error', 'past');
  end if;

  if (select count(*) from public.bookings where phone = v_phone and status <> 'cancelled' and created_at > now() - interval '24 hours') >= 3 then
    return jsonb_build_object('error', 'rate');
  end if;

  v_user := (public.app_session(p_token) ->> 'id')::uuid;

  insert into public.bookings (reader_slug, plan_slug, amount, session_date, session_time, name, phone, topic, notes, user_id, voucher_gift_id)
  values (p_reader, v_slug, case when v_gift.id is not null then 0 else v_plan.price end, p_date, p_time, v_name, v_phone, nullif(p_topic, ''),
          nullif(btrim(coalesce(p_notes, '')), ''), v_user, v_gift.id)
  returning id into v_id;

  begin
    insert into public.booked_slots (reader_slug, slot_date, slot_time, booking_id) values (p_reader, p_date, p_time, v_id);
  exception when unique_violation then
    delete from public.bookings where id = v_id;
    return jsonb_build_object('error', 'slot_taken');
  end;

  if v_gift.id is not null then
    update public.gifts set sessions_used = sessions_used + 1,
      status = case when sessions_used + 1 >= sessions_total then 'redeemed' else status end
    where id = v_gift.id;
  end if;

  return jsonb_build_object('id', v_id, 'voucher', v_gift.id is not null);
end;
$$;

-- Hủy / xóa lịch đặt bằng voucher → hoàn lại buổi; khôi phục lịch đã hủy → trừ lại (báo 'voucher_used' nếu voucher đã hết buổi).
create or replace function public.admin_booking_update(p_token text, p_id uuid, p_status text, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_b public.bookings;
begin
  perform public._require_admin(p_token);
  select * into v_b from public.bookings where id = p_id for update;
  if v_b.id is null or p_status not in ('pending', 'confirmed', 'done', 'cancelled') then
    return jsonb_build_object('error', 'invalid');
  end if;

  if p_status = 'cancelled' then
    delete from public.booked_slots where booking_id = p_id;
    if v_b.status <> 'cancelled' and v_b.voucher_gift_id is not null then
      update public.gifts set sessions_used = greatest(sessions_used - 1, 0), status = case when status = 'redeemed' then 'sent' else status end
      where id = v_b.voucher_gift_id;
    end if;
  elsif v_b.status = 'cancelled' then
    begin
      insert into public.booked_slots (reader_slug, slot_date, slot_time, booking_id) values (v_b.reader_slug, v_b.session_date, v_b.session_time, p_id);
    exception when unique_violation then
      return jsonb_build_object('error', 'slot_taken');
    end;
    if v_b.voucher_gift_id is not null then
      update public.gifts set sessions_used = sessions_used + 1, status = case when sessions_used + 1 >= sessions_total then 'redeemed' else status end
      where id = v_b.voucher_gift_id and sessions_used < coalesce(sessions_total, 0);
      if not found then
        delete from public.booked_slots where booking_id = p_id;
        return jsonb_build_object('error', 'voucher_used');
      end if;
    end if;
  end if;

  update public.bookings set status = p_status, admin_note = nullif(btrim(coalesce(p_note, '')), '') where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_booking_delete(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_b public.bookings;
begin
  perform public._require_admin(p_token);
  select * into v_b from public.bookings where id = p_id for update;
  if v_b.id is not null and v_b.status <> 'cancelled' and v_b.voucher_gift_id is not null then
    update public.gifts set sessions_used = greatest(sessions_used - 1, 0), status = case when status = 'redeemed' then 'sent' else status end
    where id = v_b.voucher_gift_id;
  end if;
  delete from public.bookings where id = p_id; -- booked_slots xóa theo (on delete cascade)
end;
$$;

/** Quà đã tặng của người đang đăng nhập (mới nhất trước). */
create function public.app_my_gifts(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'package_name', p.name, 'amount', g.amount, 'status', g.status, 'recipient_name', g.recipient_name,
    'recipient_contact', coalesce(g.recipient_zalo, g.recipient_email), 'voucher_code', g.voucher_code,
    'sessions_total', g.sessions_total, 'sessions_used', g.sessions_used, 'expires_at', g.expires_at, 'created_at', g.created_at,
    'payment_code', (select pay.code from public.payments pay where pay.kind = 'gift' and pay.target_id = g.id and pay.status = 'pending' order by pay.created_at desc limit 1))
    order by g.created_at desc), '[]'::jsonb)
  from public.gifts g join public.gift_packages p on p.slug = g.package_slug
  where g.user_id = (public.app_session(p_token) ->> 'id')::uuid;
$$;

-- ══ 5. Quản trị quà tặng ═══════════════════════════════════════════════════

create or replace function public.admin_gift_list(p_token text, p_q text, p_status text, p_limit int, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q    text := nullif(btrim(coalesce(p_q, '')), '');
  v_like text;
  v_res  jsonb;
begin
  perform public._require_admin(p_token);
  v_like := '%' || replace(replace(replace(coalesce(v_q, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  with base as (
    select g.*, p.name as package_name from public.gifts g join public.gift_packages p on p.slug = g.package_slug
    where v_q is null or g.sender_name ilike v_like or g.sender_phone ilike v_like or coalesce(g.recipient_name, '') ilike v_like
       or coalesce(g.recipient_zalo, '') ilike v_like or coalesce(g.recipient_email, '') ilike v_like or coalesce(g.voucher_code, '') ilike v_like
  ), page as (
    select * from base where p_status is null or status = p_status
    order by created_at desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select jsonb_build_object(
    'total',  (select count(*) from base where p_status is null or status = p_status),
    'counts', jsonb_build_object('all', (select count(*) from base), 'pending', (select count(*) from base where status = 'pending'),
                'issued', (select count(*) from base where status = 'issued'), 'sent', (select count(*) from base where status = 'sent'),
                'redeemed', (select count(*) from base where status = 'redeemed'), 'cancelled', (select count(*) from base where status = 'cancelled')),
    'rows',   coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc) from page p), '[]'::jsonb)
  ) into v_res;
  return v_res;
end;
$$;

/** Chi tiết quà + đơn thanh toán gần nhất của quà. */
create or replace function public.admin_gift_get(p_token text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return (
    select to_jsonb(g) || jsonb_build_object(
      'package_name', p.name,
      'plan_name', (select name from public.booking_plans where slug = g.booking_plan_slug),
      'payment', (select jsonb_build_object('code', pay.code, 'status', pay.status, 'confirmed', pay.customer_confirmed_at is not null, 'reject_reason', pay.reject_reason)
                  from public.payments pay where pay.kind = 'gift' and pay.target_id = g.id order by pay.created_at desc limit 1))
    from public.gifts g join public.gift_packages p on p.slug = g.package_slug where g.id = p_id);
end;
$$;

/**
 * Đổi trạng thái / ghi chú. Sang 'issued' | 'sent' | 'redeemed' mà chưa có mã thì phát hành voucher (mã + số buổi + hạn).
 * 'sent' ghi lại thời điểm gửi thiệp. 'cancelled' hủy luôn đơn thanh toán đang chờ của quà.
 */
create or replace function public.admin_gift_update(p_token text, p_id uuid, p_status text, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_g    public.gifts;
  v_code text;
begin
  perform public._require_admin(p_token);
  select * into v_g from public.gifts where id = p_id for update;
  if v_g.id is null or p_status not in ('pending', 'issued', 'sent', 'redeemed', 'cancelled') then
    return jsonb_build_object('error', 'invalid');
  end if;

  v_code := v_g.voucher_code;
  if v_code is null and p_status in ('issued', 'sent', 'redeemed') then
    v_code := public._gift_issue(p_id);
  end if;

  update public.gifts set status = p_status, admin_note = nullif(btrim(coalesce(p_note, '')), ''),
    sent_at = case when p_status = 'sent' and sent_at is null then now() else sent_at end
  where id = p_id;

  if p_status = 'cancelled' then
    update public.payments set status = 'cancelled', admin_note = coalesce(admin_note, 'Quà tặng đã bị hủy')
    where kind = 'gift' and target_id = p_id and status = 'pending';
  end if;
  return jsonb_build_object('ok', true, 'voucher_code', v_code);
end;
$$;

-- ── Quyền gọi hàm ─────────────────────────────────────────────────────────
revoke execute on function public._norm_voucher(text), public._gift_issue(uuid) from public, anon, authenticated;
revoke execute on function
  public.admin_payment_reject(text, uuid, text), public.app_create_gift(text, text, text, text, text, text, text, text),
  public.app_gift_card(text), public.app_gift_check(text),
  public.app_create_booking(text, text, date, text, text, text, text, text, text, text), public.app_my_gifts(text) from public;
grant execute on function
  public.admin_payment_reject(text, uuid, text), public.app_create_gift(text, text, text, text, text, text, text, text),
  public.app_gift_card(text), public.app_gift_check(text),
  public.app_create_booking(text, text, date, text, text, text, text, text, text, text), public.app_my_gifts(text) to anon, authenticated;
