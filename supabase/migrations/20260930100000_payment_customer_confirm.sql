-- Khách tự báo "Đã thanh toán", admin chỉ xác nhận "Đã nhận tiền" được khi khách đã báo. Xem lại đơn theo mã.
-- Trạng thái hiển thị (suy ra từ status + customer_confirmed_at):
--   unpaid   = pending, khách chưa báo        → "Chưa thanh toán"
--   awaiting = pending, khách đã báo          → "Đã thanh toán" (chờ admin xác nhận)
--   paid     = admin xác nhận đã nhận tiền    → "Đã nhận tiền"
--   cancelled

alter table public.payments add column customer_confirmed_at timestamptz;

/** Lấy lại đơn theo mã (dùng cho trang xem lại QR): { id, code, amount, title, status, confirmed, account } hoặc null. */
create function public.app_payment_view(p_code text) returns jsonb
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
    'account', case when v_acc.id is null then null else jsonb_build_object(
      'bank_code', v_acc.bank_code, 'bank_name', v_acc.bank_name, 'account_no', v_acc.account_no, 'account_name', v_acc.account_name) end);
end;
$$;

/** Khách bấm "Đã thanh toán" (p_confirmed = true) hoặc hoàn tác (false). Chỉ đơn đang chờ. Trả về { ok, confirmed } hoặc { error: 'state' }. */
create function public.app_payment_mark(p_code text, p_confirmed boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_p public.payments;
begin
  update public.payments
     set customer_confirmed_at = case when p_confirmed then coalesce(customer_confirmed_at, now()) end
   where code = upper(btrim(coalesce(p_code, ''))) and status = 'pending'
   returning * into v_p;
  if v_p.id is null then return jsonb_build_object('error', 'state'); end if;
  return jsonb_build_object('ok', true, 'confirmed', v_p.customer_confirmed_at is not null);
end;
$$;

-- app_create_payment: như bản trước, thêm status + confirmed vào kết quả (đơn cũ đang chờ có thể đã được khách báo).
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
    'account', jsonb_build_object('bank_code', v_acc.bank_code, 'bank_name', v_acc.bank_name, 'account_no', v_acc.account_no, 'account_name', v_acc.account_name));
end;
$$;

/** Giao dịch của người đang đăng nhập; thêm cờ confirmed. */
create or replace function public.app_my_payments(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'code', p.code, 'title', p.title, 'amount', p.amount, 'status', p.status,
    'confirmed', p.customer_confirmed_at is not null, 'created_at', p.created_at, 'paid_at', p.paid_at)
    order by p.created_at desc), '[]'::jsonb)
  from public.payments p
  where p.user_id = (public.app_session(p_token) ->> 'id')::uuid;
$$;

/** Bộ lọc p_status: unpaid | awaiting | paid | cancelled. */
create or replace function public.admin_payment_list(p_token text, p_q text, p_status text, p_limit int, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q    text := nullif(btrim(coalesce(p_q, '')), '');
  v_like text;
  v_res  jsonb;
begin
  perform public._require_admin(p_token);
  v_like := '%' || replace(replace(replace(coalesce(v_q, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  with base as (
    select p.*,
           case when p.status = 'pending' and p.customer_confirmed_at is null then 'unpaid'
                when p.status = 'pending' then 'awaiting' else p.status end as state
    from public.payments p
    where v_q is null or p.code ilike v_like or p.title ilike v_like or coalesce(p.payer_name, '') ilike v_like or coalesce(p.payer_phone, '') ilike v_like
  ), page as (
    select * from base where p_status is null or state = p_status
    order by created_at desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select jsonb_build_object(
    'total',  (select count(*) from base where p_status is null or state = p_status),
    'counts', jsonb_build_object('all', (select count(*) from base), 'unpaid', (select count(*) from base where state = 'unpaid'),
                'awaiting', (select count(*) from base where state = 'awaiting'), 'paid', (select count(*) from base where state = 'paid'),
                'cancelled', (select count(*) from base where state = 'cancelled')),
    'stats',  jsonb_build_object(
                'revenue',        (select coalesce(sum(amount), 0) from public.payments where status = 'paid'),
                'pending_amount', (select coalesce(sum(amount), 0) from public.payments where status = 'pending' and customer_confirmed_at is not null),
                'plan_paid',      (select count(*) from public.payments where status = 'paid' and kind = 'plan'),
                'service_paid',   (select count(*) from public.payments where status = 'paid' and kind in ('booking', 'gift'))),
    'rows',   coalesce((select jsonb_agg(to_jsonb(p) - 'customer_confirmed_at' || jsonb_build_object('confirmed', p.customer_confirmed_at is not null) order by p.created_at desc) from page p), '[]'::jsonb)
  ) into v_res;
  return v_res;
end;
$$;

/**
 * Đối soát đơn đang chờ. 'paid' (đã nhận tiền) chỉ được khi khách đã bấm "Đã thanh toán" → nếu chưa trả { error: 'unconfirmed' }.
 * 'cancelled' hủy được mọi đơn chưa xác nhận nhận tiền. Trả về { ok: true } hoặc { error: 'invalid' | 'state' | 'unconfirmed' }.
 */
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
    end if;
  end if;

  update public.payments set status = p_status, admin_note = nullif(btrim(coalesce(p_note, '')), ''),
    paid_at = case when p_status = 'paid' then now() end
  where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.app_payment_view(text), public.app_payment_mark(text, boolean) from public;
grant execute on function public.app_payment_view(text), public.app_payment_mark(text, boolean) to anon, authenticated;
