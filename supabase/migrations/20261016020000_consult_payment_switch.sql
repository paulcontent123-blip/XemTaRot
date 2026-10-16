-- Công tắc thanh toán cho tư vấn tổng hợp: consult_require_payment = '0' → khách nhận phiên ngay, không tạo đơn (dùng khi thử nghiệm
-- hoặc chưa có tài khoản nhận tiền). Bật lại: đổi về '1'. Phiên miễn thanh toán có payment_id = null và không vào bảng payments (không tính doanh thu).

insert into public.site_settings (key, value, description) values
  ('consult_require_payment', '0', 'Tư vấn tổng hợp: 1 = khách phải thanh toán mới dùng được; 0 = miễn thanh toán (chế độ thử nghiệm).')
on conflict (key) do nothing;

alter table public.consult_sessions alter column payment_id drop not null;

create or replace function public._consult_state(s public.consult_sessions) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p.id is not null and p.status = 'pending' then 'awaiting_payment'
    when p.id is not null and p.status <> 'paid' then 'cancelled'
    when s.started_at is null then 'ready'
    when s.closed_at is not null or now() >= s.ends_at or s.questions_used >= s.max_questions then 'closed'
    else 'active'
  end
  from (select 1) x left join public.payments p on p.id = s.payment_id;
$$;

create or replace function public.app_consult_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'price', public._setting_int('consult_price', 149000),
    'minutes', public._setting_int('consult_minutes', 30),
    'max_questions', public._setting_int('consult_max_questions', 10),
    'payment_required', public._setting_int('consult_require_payment', 1) <> 0);
$$;

/** Như bản cũ; thêm: khi tắt thanh toán trả { free: true, id } (phiên sẵn sàng, không có đơn). */
create or replace function public.app_consult_create_order(p_token text, p_method text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user   uuid := (public.app_session(p_token) ->> 'id')::uuid;
  v_acc    public.payment_accounts;
  v_wal    public.momo_wallets;
  v_pay    public.payments;
  v_free   public.consult_sessions;
  v_sid    uuid := gen_random_uuid();
  v_amount int  := public._setting_int('consult_price', 149000);
  v_payer  text;
  v_code   text;
  v_chars  constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if v_user is null then return jsonb_build_object('error', 'login'); end if;

  if public._setting_int('consult_require_payment', 1) = 0 then
    select * into v_free from public.consult_sessions where user_id = v_user and payment_id is null and started_at is null order by created_at desc limit 1;
    if v_free.id is null then
      insert into public.consult_sessions (id, user_id, max_questions, max_minutes)
      values (v_sid, v_user, public._setting_int('consult_max_questions', 10), public._setting_int('consult_minutes', 30))
      returning * into v_free;
    end if;
    return jsonb_build_object('free', true, 'id', v_free.id);
  end if;

  if p_method not in ('vietqr', 'momo') then return jsonb_build_object('error', 'method'); end if;
  if p_method = 'vietqr' then
    select * into v_acc from public.payment_accounts where is_active;
    if v_acc.id is null then return jsonb_build_object('error', 'no_account'); end if;
  else
    select * into v_wal from public.momo_wallets where is_active;
    if v_wal.id is null then return jsonb_build_object('error', 'no_account'); end if;
  end if;

  select p.* into v_pay from public.payments p
    join public.consult_sessions s on s.payment_id = p.id
    where s.user_id = v_user and p.status = 'pending' order by p.created_at desc limit 1;

  if v_pay.id is null then
    select coalesce(display_name, email) into v_payer from public.users where id = v_user;
    loop
      v_code := 'XT' || (select string_agg(substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1), '') from generate_series(1, 6));
      exit when not exists (select 1 from public.payments where code = v_code);
    end loop;
    insert into public.payments (code, user_id, kind, target_id, title, payer_name, amount, method, account_id, wallet_id)
    values (v_code, v_user, 'consult', v_sid, 'Tư vấn câu hỏi tổng hợp', v_payer, v_amount, p_method, v_acc.id, v_wal.id)
    returning * into v_pay;
    insert into public.consult_sessions (id, user_id, payment_id, max_questions, max_minutes)
    values (v_sid, v_user, v_pay.id, public._setting_int('consult_max_questions', 10), public._setting_int('consult_minutes', 30));
  else
    update public.payments set account_id = v_acc.id, wallet_id = v_wal.id, amount = v_amount, method = p_method where id = v_pay.id;
  end if;
  return public.app_payment_view(v_pay.code);
end;
$$;
