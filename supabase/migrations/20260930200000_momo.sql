-- Thanh toán MoMo (TechSpec: VietQR + Momo). MoMo tự báo kết quả về webhook của máy chủ (IPN) → đơn được xác nhận và kích hoạt tự động,
-- không cần khách bấm "Đã thanh toán" hay admin đối soát. Các hàm dưới đây chỉ chạy khi kèm bí mật máy chủ (AUTH_SERVER_SECRET, xem migration registration_otp).

-- ══ Kích hoạt đơn đã thanh toán: dùng chung cho admin bấm "Đã nhận tiền" và MoMo IPN ═════════════
create function public._payment_mark_paid(p_id uuid, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_p    public.payments;
  v_plan public.plans;
begin
  select * into v_p from public.payments where id = p_id for update;
  if v_p.id is null then return jsonb_build_object('error', 'invalid'); end if;
  if v_p.status <> 'pending' then return jsonb_build_object('error', 'state'); end if;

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

  update public.payments set status = 'paid', paid_at = now(), admin_note = nullif(btrim(coalesce(p_note, '')), '') where id = p_id;
  return jsonb_build_object('ok', true, 'kind', v_p.kind, 'target_id', v_p.target_id);
end;
$$;

create or replace function public.admin_payment_set_status(p_token text, p_id uuid, p_status text, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_p public.payments;
begin
  perform public._require_admin(p_token);
  select * into v_p from public.payments where id = p_id for update;
  if v_p.id is null or p_status not in ('paid', 'cancelled') then return jsonb_build_object('error', 'invalid'); end if;
  if v_p.status <> 'pending' then return jsonb_build_object('error', 'state'); end if;

  if p_status = 'paid' then
    if v_p.customer_confirmed_at is null then return jsonb_build_object('error', 'unconfirmed'); end if;
    return public._payment_mark_paid(p_id, p_note);
  end if;

  update public.payments set status = 'cancelled', admin_note = nullif(btrim(coalesce(p_note, '')), '') where id = p_id;
  return jsonb_build_object('ok', true, 'kind', v_p.kind, 'target_id', v_p.target_id);
end;
$$;

-- ══ MoMo báo thanh toán thành công (gọi từ webhook, sau khi máy chủ đã kiểm tra chữ ký) ═══════════════
/** Trả về { ok, kind, target_id, duplicate? } hoặc { error: 'not_found' | 'method' | 'amount' | 'state' }. Gọi lặp lại (MoMo gửi lại IPN) vẫn an toàn. */
create function public.app_payment_momo_paid(p_secret text, p_code text, p_amount bigint, p_trans text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_p public.payments;
  v_r jsonb;
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_p from public.payments where code = upper(btrim(coalesce(p_code, ''))) for update;
  if v_p.id is null then return jsonb_build_object('error', 'not_found'); end if;
  if v_p.method <> 'momo' then return jsonb_build_object('error', 'method'); end if;
  if v_p.amount <> p_amount then return jsonb_build_object('error', 'amount'); end if;
  if v_p.status = 'paid' then return jsonb_build_object('ok', true, 'duplicate', true, 'kind', v_p.kind, 'target_id', v_p.target_id); end if;
  if v_p.status <> 'pending' then return jsonb_build_object('error', 'state'); end if;
  v_r := public._payment_mark_paid(v_p.id, 'MoMo transId ' || left(coalesce(p_trans, ''), 40));
  return v_r;
end;
$$;

-- ══ Tạo đơn: cho phép method 'momo' (không cần tài khoản ngân hàng) ═══════════════════════════════════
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
  if p_method not in ('vietqr', 'momo') then return jsonb_build_object('error', 'method'); end if;
  if p_method = 'vietqr' then
    select * into v_acc from public.payment_accounts where is_active;
    if v_acc.id is null then return jsonb_build_object('error', 'no_account'); end if;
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
    insert into public.payments (code, user_id, kind, item_slug, target_id, title, payer_name, payer_phone, amount, method, account_id)
    values (v_code, v_user, p_kind, v_item, v_target, v_title, v_payer, v_phone, v_amount, p_method, v_acc.id)
    returning * into v_pay;
  else
    -- Đơn đang chờ của cùng mục: cập nhật phương thức mới khách chọn (đổi giữa VietQR ↔ MoMo).
    update public.payments set account_id = v_acc.id, amount = v_amount, method = p_method where id = v_pay.id returning * into v_pay;
  end if;

  return jsonb_build_object(
    'id', v_pay.id, 'code', v_pay.code, 'amount', v_pay.amount, 'title', v_pay.title, 'method', v_pay.method,
    'status', v_pay.status, 'confirmed', v_pay.customer_confirmed_at is not null,
    'reject_reason', case when v_pay.customer_confirmed_at is null then v_pay.reject_reason end,
    'account', case when v_acc.id is null then null else jsonb_build_object(
      'bank_code', v_acc.bank_code, 'bank_name', v_acc.bank_name, 'account_no', v_acc.account_no, 'account_name', v_acc.account_name) end);
end;
$$;

-- Xem lại đơn: thêm method (trang thanh toán hiện đúng giao diện VietQR / MoMo).
create or replace function public.app_payment_view(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_p   public.payments;
  v_acc public.payment_accounts;
begin
  select * into v_p from public.payments where code = upper(btrim(coalesce(p_code, '')));
  if v_p.id is null then return null; end if;
  select * into v_acc from public.payment_accounts where id = v_p.account_id;
  if v_acc.id is null and v_p.method = 'vietqr' then select * into v_acc from public.payment_accounts where is_active; end if;
  return jsonb_build_object(
    'id', v_p.id, 'code', v_p.code, 'amount', v_p.amount, 'title', v_p.title, 'status', v_p.status, 'method', v_p.method,
    'confirmed', v_p.customer_confirmed_at is not null,
    'reject_reason', case when v_p.status = 'pending' and v_p.customer_confirmed_at is null then v_p.reject_reason end,
    'account', case when v_acc.id is null then null else jsonb_build_object(
      'bank_code', v_acc.bank_code, 'bank_name', v_acc.bank_name, 'account_no', v_acc.account_no, 'account_name', v_acc.account_name) end);
end;
$$;

-- ══ Gửi thiệp quà tặng từ webhook (không có phiên admin): bản dùng bí mật máy chủ ═════════════════════
create function public.system_gift_get(p_secret text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (
    select to_jsonb(g) || jsonb_build_object('package_name', p.name, 'plan_name', (select name from public.booking_plans where slug = g.booking_plan_slug))
    from public.gifts g join public.gift_packages p on p.slug = g.package_slug where g.id = p_id);
end;
$$;

create function public.system_gift_notify_result(p_secret text, p_id uuid, p_channel text, p_ok boolean, p_error text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_g public.gifts;
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_g from public.gifts where id = p_id for update;
  if v_g.id is null or p_channel not in ('email', 'zalo') then return jsonb_build_object('error', 'invalid'); end if;
  if p_channel = 'email' then
    update public.gifts set email_sent_at = case when p_ok then now() else email_sent_at end,
                            email_error = case when p_ok then null else left(coalesce(p_error, 'Lỗi không rõ'), 300) end where id = p_id;
  else
    update public.gifts set zalo_sent_at = case when p_ok then now() else zalo_sent_at end,
                            zalo_error = case when p_ok then null else left(coalesce(p_error, 'Lỗi không rõ'), 300) end where id = p_id;
  end if;
  if p_ok and v_g.status = 'issued' then update public.gifts set status = 'sent', sent_at = coalesce(sent_at, now()) where id = p_id; end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public._payment_mark_paid(uuid, text) from public, anon, authenticated;
revoke execute on function
  public.app_payment_momo_paid(text, text, bigint, text), public.system_gift_get(text, uuid), public.system_gift_notify_result(text, uuid, text, boolean, text) from public;
grant execute on function
  public.app_payment_momo_paid(text, text, bigint, text), public.system_gift_get(text, uuid), public.system_gift_notify_result(text, uuid, text, boolean, text) to anon, authenticated;
