-- 1. Lịch chưa thanh toán còn dưới 2 giờ là tới giờ hẹn cũng coi là hết hạn giữ chỗ (không giữ slot sát giờ), bên cạnh hạn giữ chỗ theo booking_hold_hours.
-- 2. Nhắc admin các đơn khách đã báo «Đã chuyển khoản» nhưng chờ duyệt quá N giờ (slot vẫn được giữ, chỉ nhắc, không tự hủy).
-- 3. Lịch sử AI Tarot của người dùng (mọi ngày) cho trang «Lịch sử xem bài».

-- ── 1 ──
create or replace function public._booking_hold_expired(p_booking uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.bookings b
    where b.id = p_booking and b.status = 'pending' and b.voucher_gift_id is null
      and (b.created_at < now() - make_interval(hours => public._setting_int('booking_hold_hours', 2))
           or (b.session_date + b.session_time::time) < (now() at time zone 'Asia/Ho_Chi_Minh') + interval '2 hours')
      and not exists (select 1 from public.payments p where p.kind = 'booking' and p.target_id = b.id
                      and (p.status = 'paid' or (p.status = 'pending' and p.customer_confirmed_at is not null)))
  );
$$;

create or replace function public.system_expire_payments(p_secret text, p_hours int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_cut      timestamptz := now() - make_interval(hours => greatest(p_hours, 1));
  v_payments int;
  v_bookings uuid[];
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;

  with b as (
    update public.bookings bk set status = 'cancelled',
      admin_note = left(btrim(coalesce(bk.admin_note, '') || E'\n[Tự hủy: hết hạn giữ chỗ chưa thanh toán]', E' \n'), 2000)
    where public._booking_hold_expired(bk.id)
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

-- ── 2 ──
alter table public.payments add column admin_reminded_at timestamptz;

/** Đơn khách đã báo chuyển khoản quá p_hours giờ mà admin chưa duyệt và chưa nhắc → đánh dấu đã nhắc và trả danh sách (máy chủ gửi email cho admin). */
create function public.system_payments_awaiting(p_secret text, p_hours int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_res jsonb;
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  with due as (
    update public.payments p set admin_reminded_at = now()
    where p.status = 'pending' and p.customer_confirmed_at is not null
      and p.customer_confirmed_at < now() - make_interval(hours => greatest(p_hours, 1))
      and (p.admin_reminded_at is null or p.admin_reminded_at < p.customer_confirmed_at)
    returning p.code, p.title, p.amount, p.payer_name, p.payer_phone, p.customer_confirmed_at
  )
  select coalesce(jsonb_agg(to_jsonb(d) order by d.customer_confirmed_at), '[]'::jsonb) into v_res from due d;
  return v_res;
end;
$$;

-- ── 3 ──
/** AI Tarot của người đang đăng nhập (mới nhất trước), chỉ các câu đã có trả lời. */
create function public.app_my_ai_chats(p_token text, p_limit int) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb) from (
    select c.id, c.question, c.cards, c.answer, c.created_at from public.ai_chats c
    where c.user_id = (public.app_session(p_token) ->> 'id')::uuid and c.answer is not null
    order by c.created_at desc limit least(greatest(p_limit, 1), 200)
  ) t;
$$;

revoke execute on function public.system_payments_awaiting(text, int), public.app_my_ai_chats(text, int) from public;
grant execute on function public.system_payments_awaiting(text, int), public.app_my_ai_chats(text, int) to anon, authenticated;
