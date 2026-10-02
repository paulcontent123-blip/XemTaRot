-- 1. Chỉ đặt / đổi được lịch cách hiện tại ít nhất N giờ (mặc định 5), tính xuyên ngày (đặt 23:00 thì 02:00 sáng mai chưa chọn được).
-- 2. Lịch CHƯA thanh toán chỉ giữ chỗ N giờ (mặc định 2) thay vì 24 giờ. Hết hạn giữ chỗ → khung giờ mở lại cho người khác ngay (không chờ cron):
--    khi hiển thị khung giờ đã đặt và khi có người đặt đúng khung giờ đó, lịch hết hạn được tự hủy.
--    Lịch có voucher, lịch đã thanh toán hoặc khách đã báo «Đã chuyển khoản» chờ admin duyệt thì KHÔNG bị hủy.

insert into public.site_settings (key, value, description) values
  ('booking_min_lead_hours', '5', 'Chỉ cho đặt / đổi lịch cách hiện tại ít nhất bao nhiêu giờ.'),
  ('booking_hold_hours', '2', 'Lịch chưa thanh toán giữ khung giờ tối đa bao nhiêu giờ; hết hạn thì tự hủy và mở lại khung giờ.')
on conflict (key) do nothing;

/** Lịch chờ thanh toán đã quá hạn giữ chỗ (không voucher, chưa trả tiền, khách chưa báo chuyển khoản). */
create function public._booking_hold_expired(p_booking uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.bookings b
    where b.id = p_booking and b.status = 'pending' and b.voucher_gift_id is null
      and b.created_at < now() - make_interval(hours => public._setting_int('booking_hold_hours', 2))
      and not exists (select 1 from public.payments p where p.kind = 'booking' and p.target_id = b.id
                      and (p.status = 'paid' or (p.status = 'pending' and p.customer_confirmed_at is not null)))
  );
$$;

/** Giải phóng khung giờ đang bị một lịch hết hạn giữ chỗ chiếm: hủy lịch đó (kèm đơn thanh toán chờ) và xóa khóa slot. Trả về id lịch bị hủy (null nếu không có). */
create function public._release_expired_slot(p_reader text, p_date date, p_time text) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  select bs.booking_id into v_id from public.booked_slots bs
  where bs.reader_slug = p_reader and bs.slot_date = p_date and bs.slot_time = p_time and public._booking_hold_expired(bs.booking_id);
  if v_id is null then return null; end if;
  update public.bookings set status = 'cancelled',
    admin_note = left(btrim(coalesce(admin_note, '') || E'\n[Tự hủy: hết hạn giữ chỗ chưa thanh toán]', E' \n'), 2000)
  where id = v_id;
  update public.payments set status = 'cancelled', admin_note = 'Tự hủy: hết hạn giữ chỗ' where kind = 'booking' and target_id = v_id and status = 'pending' and customer_confirmed_at is null;
  delete from public.booked_slots where booking_id = v_id;
  return v_id;
end;
$$;

/** Các khung giờ đã có người đặt (bỏ qua lịch đã hết hạn giữ chỗ). */
create or replace function public.app_booked_slots(p_reader text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('d', s.slot_date, 't', s.slot_time) order by s.slot_date, s.slot_time), '[]'::jsonb)
  from public.booked_slots s
  where s.reader_slug = p_reader and s.slot_date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date
    and not public._booking_hold_expired(s.booking_id);
$$;

create or replace function public.app_create_booking(
  p_reader text, p_plan text, p_date date, p_time text,
  p_name text, p_phone text, p_topic text, p_notes text, p_token text, p_voucher text
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_now    timestamp := now() at time zone 'Asia/Ho_Chi_Minh';
  v_today  date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_lead   int := public._setting_int('booking_min_lead_hours', 5);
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

  -- Phải đặt trước giờ hẹn ít nhất v_lead giờ (tính xuyên ngày).
  if (p_date + p_time::time) < v_now + make_interval(hours => v_lead) then
    return jsonb_build_object('error', 'past');
  end if;

  if (select count(*) from public.bookings where phone = v_phone and status <> 'cancelled' and created_at > now() - interval '24 hours') >= 3 then
    return jsonb_build_object('error', 'rate');
  end if;

  v_user := (public.app_session(p_token) ->> 'id')::uuid;

  -- Khung giờ đang bị lịch đã hết hạn giữ chỗ chiếm → giải phóng trước khi đặt.
  perform public._release_expired_slot(p_reader, p_date, p_time);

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

create or replace function public.app_booking_reschedule(p_token text, p_id uuid, p_date date, p_time text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid   uuid := (public.app_session(p_token) ->> 'id')::uuid;
  v_now   timestamp := now() at time zone 'Asia/Ho_Chi_Minh';
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_lead  int := public._setting_int('booking_min_lead_hours', 5);
  v_days  int;
  v_times text[];
  v_b     public.bookings;
begin
  if v_uid is null then return jsonb_build_object('error', 'login'); end if;
  select * into v_b from public.bookings where id = p_id and user_id = v_uid for update;
  if v_b.id is null then return jsonb_build_object('error', 'not_found'); end if;
  if v_b.status not in ('pending', 'confirmed') then return jsonb_build_object('error', 'state'); end if;
  if (v_b.session_date + v_b.session_time::time) < v_now + interval '24 hours' then return jsonb_build_object('error', 'too_late'); end if;
  if v_b.reschedule_count >= 2 then return jsonb_build_object('error', 'limit'); end if;

  select value::int into v_days from public.site_settings where key = 'booking_days_ahead';
  select string_to_array(value, ',') into v_times from public.site_settings where key = 'booking_slot_times';
  if p_time is null or not (p_time = any (v_times)) or p_date is null or p_date < v_today or p_date > v_today + (coalesce(v_days, 7) - 1) then
    return jsonb_build_object('error', 'invalid');
  end if;
  if (p_date + p_time::time) < v_now + make_interval(hours => v_lead) then return jsonb_build_object('error', 'past'); end if;
  if p_date = v_b.session_date and p_time = v_b.session_time then return jsonb_build_object('error', 'same'); end if;

  perform public._release_expired_slot(v_b.reader_slug, p_date, p_time);
  begin
    update public.booked_slots set slot_date = p_date, slot_time = p_time where booking_id = p_id;
    if not found then
      insert into public.booked_slots (reader_slug, slot_date, slot_time, booking_id) values (v_b.reader_slug, p_date, p_time, p_id);
    end if;
  exception when unique_violation then
    return jsonb_build_object('error', 'slot_taken');
  end;
  update public.bookings set session_date = p_date, session_time = p_time, reschedule_count = reschedule_count + 1,
    admin_note = left(btrim(coalesce(admin_note, '') || E'\n[Khách đổi lịch từ ' || to_char(v_b.session_date, 'DD/MM/YYYY') || ' ' || v_b.session_time || ' lúc '
      || to_char(v_now, 'DD/MM/YYYY HH24:MI') || ']', E' \n'), 2000)
  where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

/**
 * Việc định kỳ (cron): hủy đơn gói/quà chưa thanh toán quá p_hours giờ; hủy lịch chờ thanh toán quá hạn giữ chỗ (booking_hold_hours) cùng đơn thanh toán của lịch đó;
 * mở lại khung giờ. Trả về { payments, bookings: [id lịch đã hủy] } (máy chủ gửi email báo khách).
 */
create or replace function public.system_expire_payments(p_secret text, p_hours int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_cut      timestamptz := now() - make_interval(hours => greatest(p_hours, 1));
  v_hold     timestamptz := now() - make_interval(hours => public._setting_int('booking_hold_hours', 2));
  v_payments int;
  v_bookings uuid[];
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;

  with b as (
    update public.bookings bk set status = 'cancelled',
      admin_note = left(btrim(coalesce(bk.admin_note, '') || E'\n[Tự hủy: hết hạn giữ chỗ chưa thanh toán]', E' \n'), 2000)
    where bk.status = 'pending' and bk.voucher_gift_id is null and bk.created_at < v_hold
      and not exists (select 1 from public.payments p where p.kind = 'booking' and p.target_id = bk.id
                      and (p.status = 'paid' or (p.status = 'pending' and p.customer_confirmed_at is not null)))
    returning bk.id
  ) select coalesce(array_agg(id), '{}') into v_bookings from b;
  delete from public.booked_slots where booking_id = any (v_bookings);

  with c as (
    update public.payments set status = 'cancelled', admin_note = 'Tự hủy: quá hạn thanh toán'
    where status = 'pending' and customer_confirmed_at is null
      and (created_at < v_cut or (kind = 'booking' and target_id = any (v_bookings)))
    returning 1
  ) select count(*) into v_payments from c;

  delete from public.rate_events where at < now() - interval '2 days';
  return jsonb_build_object('payments', v_payments, 'bookings', to_jsonb(v_bookings));
end;
$$;

revoke execute on function public._booking_hold_expired(uuid), public._release_expired_slot(text, date, text) from public, anon, authenticated;
