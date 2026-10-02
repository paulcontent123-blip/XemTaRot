-- Vận hành thanh toán + chống spam theo IP.
--   1. Đơn chưa thanh toán tự hết hạn sau 24 giờ (hủy đơn, hủy lịch chưa trả tiền, mở lại khung giờ).
--   2. Nhắc khách khi gói trả phí còn ≤ 1 ngày là hết hạn (đánh dấu đã nhắc để không nhắc lặp).
--   3. Hoàn tiền (ghi nhận thủ công): đơn đã nhận tiền → «Đã hoàn tiền»; thu hồi gói / hủy lịch / hủy quà.
--   4. Giới hạn tần suất theo IP cho các form công khai.
-- Các hàm system_* và app_rate_limit chỉ chạy khi kèm bí mật máy chủ (AUTH_SERVER_SECRET).

-- ══ 3. Trạng thái «Đã hoàn tiền» ═════════════════════════════════════════
do $$
declare c text;
begin
  select conname into c from pg_constraint
  where conrelid = 'public.payments'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%status%pending%';
  if c is not null then execute format('alter table public.payments drop constraint %I', c); end if;
end $$;
alter table public.payments add constraint payments_status_check check (status in ('pending', 'paid', 'cancelled', 'refunded'));
alter table public.payments
  add column refunded_at timestamptz,
  add column refund_note text check (length(refund_note) <= 500);

alter table public.users add column expiry_reminded_for timestamptz;  -- hạn gói đã gửi email nhắc (đổi hạn → nhắc lại)

/** Admin ghi nhận đã hoàn tiền (chuyển tiền ngoài hệ thống) cho đơn đã nhận tiền. Lỗi: note | invalid | state | used (lịch đã hoàn tất / quà đã dùng buổi). */
create function public.admin_payment_refund(p_token text, p_id uuid, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_p       public.payments;
  v_note    text := btrim(coalesce(p_note, ''));
  v_default text;
begin
  perform public._require_admin(p_token);
  if length(v_note) < 3 then return jsonb_build_object('error', 'note'); end if;
  select * into v_p from public.payments where id = p_id for update;
  if v_p.id is null then return jsonb_build_object('error', 'invalid'); end if;
  if v_p.status <> 'paid' then return jsonb_build_object('error', 'state'); end if;

  if v_p.kind = 'plan' then
    select slug into v_default from public.plans where is_default limit 1;
    update public.users set plan_slug = v_default, plan_expires_at = null, expiry_reminded_for = null
    where id = v_p.user_id and plan_slug = v_p.item_slug;
  elsif v_p.kind = 'booking' then
    if exists (select 1 from public.bookings where id = v_p.target_id and status = 'done') then return jsonb_build_object('error', 'used'); end if;
    delete from public.booked_slots where booking_id = v_p.target_id;
    update public.bookings set status = 'cancelled',
      admin_note = left(btrim(coalesce(admin_note, '') || E'\n[Đã hoàn tiền đơn ' || v_p.code || ']', E' \n'), 2000)
    where id = v_p.target_id and status <> 'cancelled';
  elsif v_p.kind = 'gift' then
    if exists (select 1 from public.gifts where id = v_p.target_id and sessions_used > 0) then return jsonb_build_object('error', 'used'); end if;
    update public.gifts set status = 'cancelled' where id = v_p.target_id;
  end if;

  update public.payments set status = 'refunded', refunded_at = now(), refund_note = left(v_note, 500) where id = p_id;
  return jsonb_build_object('ok', true, 'kind', v_p.kind, 'target_id', v_p.target_id, 'payment_id', p_id);
end;
$$;

-- Danh sách đơn: thêm bộ lọc / đếm «refunded» (doanh thu chỉ tính đơn status = 'paid' nên tự loại đơn đã hoàn).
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
                'cancelled', (select count(*) from base where state = 'cancelled'), 'refunded', (select count(*) from base where state = 'refunded')),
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

-- Email hoàn tiền cần lý do: thêm refund_note vào thông tin đơn (phần còn lại giữ nguyên như bản trước).
create or replace function public.system_payment_info(p_secret text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (
    select jsonb_build_object(
      'id', p.id, 'code', p.code, 'kind', p.kind, 'title', p.title, 'amount', p.amount, 'method', p.method, 'status', p.status, 'paid_at', p.paid_at,
      'payer_name', coalesce(p.payer_name, u.display_name), 'payer_phone', p.payer_phone,
      'email', coalesce(u.email, b.email),
      'plan_name', pl.name, 'plan_expires_at', u.plan_expires_at, 'refund_note', p.refund_note)
    from public.payments p
    left join public.users u on u.id = p.user_id
    left join public.bookings b on p.kind = 'booking' and b.id = p.target_id
    left join public.plans pl on p.kind = 'plan' and pl.slug = p.item_slug
    where p.id = p_id
  );
end;
$$;

-- ══ 1 + 2. Việc định kỳ (gọi từ /api/cron mỗi giờ) ═══════════════════════
/**
 * Hủy đơn chưa thanh toán quá p_hours giờ (khách chưa bấm «Đã thanh toán»), hủy lịch chưa trả tiền (không dùng voucher) quá hạn và mở lại khung giờ.
 * Trả về { payments: số đơn đã hủy, bookings: [id lịch đã hủy] }. Cũng dọn nhật ký giới hạn tần suất cũ.
 */
create function public.system_expire_payments(p_secret text, p_hours int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_cut      timestamptz := now() - make_interval(hours => greatest(p_hours, 1));
  v_payments int;
  v_bookings uuid[];
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;

  with c as (
    update public.payments set status = 'cancelled', admin_note = 'Tự hủy: quá hạn thanh toán'
    where status = 'pending' and customer_confirmed_at is null and created_at < v_cut returning 1
  ) select count(*) into v_payments from c;

  with b as (
    update public.bookings bk set status = 'cancelled',
      admin_note = left(btrim(coalesce(bk.admin_note, '') || E'\n[Tự hủy: quá hạn thanh toán]', E' \n'), 2000)
    where bk.status = 'pending' and bk.voucher_gift_id is null and bk.created_at < v_cut
      and not exists (select 1 from public.payments p where p.kind = 'booking' and p.target_id = bk.id
                      and (p.status = 'paid' or (p.status = 'pending' and p.customer_confirmed_at is not null)))
    returning bk.id
  ) select coalesce(array_agg(id), '{}') into v_bookings from b;
  delete from public.booked_slots where booking_id = any (v_bookings);

  delete from public.rate_events where at < now() - interval '2 days';
  return jsonb_build_object('payments', v_payments, 'bookings', to_jsonb(v_bookings));
end;
$$;

/** Gói trả phí còn ≤ 1 ngày là hết hạn mà chưa nhắc → đánh dấu đã nhắc và trả danh sách để gửi email. */
create function public.system_plans_expiring(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_default text;
  v_res     jsonb;
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  select slug into v_default from public.plans where is_default limit 1;
  with due as (
    update public.users u set expiry_reminded_for = u.plan_expires_at
    where u.is_active and u.plan_expires_at > now() and u.plan_expires_at <= now() + interval '1 day'
      and u.expiry_reminded_for is distinct from u.plan_expires_at and u.plan_slug is distinct from v_default
    returning u.id, u.email, u.display_name, u.plan_slug, u.plan_expires_at
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'email', d.email, 'name', d.display_name, 'plan_name', coalesce(p.name, d.plan_slug), 'expires_at', d.plan_expires_at)), '[]'::jsonb)
  into v_res from due d left join public.plans p on p.slug = d.plan_slug;
  return v_res;
end;
$$;

-- ══ 4. Giới hạn tần suất theo IP ═════════════════════════════════════════
create table public.rate_events (
  key text not null,
  at  timestamptz not null default now()
);
create index rate_events_key_idx on public.rate_events (key, at desc);
alter table public.rate_events enable row level security;  -- không policy: chỉ hàm security definer

/** true = cho phép (và ghi nhận lượt này); false = đã quá p_max lượt trong p_window giây. Khóa p_key do máy chủ băm từ IP + loại thao tác. */
create function public.app_rate_limit(p_secret text, p_key text, p_max int, p_window int) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext(p_key));
  if (select count(*) from public.rate_events where key = p_key and at > now() - make_interval(secs => greatest(p_window, 1))) >= p_max then
    return false;
  end if;
  insert into public.rate_events (key) values (p_key);
  return true;
end;
$$;

revoke execute on function
  public.admin_payment_refund(text, uuid, text), public.system_expire_payments(text, int), public.system_plans_expiring(text),
  public.app_rate_limit(text, text, int, int) from public;
grant execute on function
  public.admin_payment_refund(text, uuid, text), public.system_expire_payments(text, int), public.system_plans_expiring(text),
  public.app_rate_limit(text, text, int, int) to anon, authenticated;
