-- Voucher không còn ép gói: chỉ áp dụng khi khách chọn đúng gói của voucher (khác gói → lỗi 'voucher_plan', không trừ buổi).
-- Khách chọn gói khác thì đặt lịch trả phí bình thường (không gửi mã) và voucher giữ nguyên để dùng lần sau.
create or replace function public.app_create_booking(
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
    if v_gift.booking_plan_slug is distinct from p_plan then return jsonb_build_object('error', 'voucher_plan'); end if;
  end if;

  select * into v_plan from public.booking_plans where slug = p_plan and is_active;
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
  values (p_reader, p_plan, case when v_gift.id is not null then 0 else v_plan.price end, p_date, p_time, v_name, v_phone, nullif(p_topic, ''),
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
