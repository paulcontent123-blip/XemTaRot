-- Vận hành tài khoản + email giao dịch + quản lý người dùng (admin).
--   1. Email giao dịch: bookings.email (khách vãng lai), hàm system_* để máy chủ lấy thông tin gửi email (cần bí mật máy chủ).
--   2. Tài khoản: quên mật khẩu (OTP email), đổi mật khẩu, sửa hồ sơ, khách tự hủy / đổi lịch.
--   3. Admin: danh sách / tạo / khóa / đổi vai trò / đặt lại mật khẩu / cấp gói cho người dùng.
-- Mọi hàm giữ mô hình cũ: security definer, bảng vẫn bật RLS không policy.

-- ══ 1. Email giao dịch ═══════════════════════════════════════════════════
alter table public.bookings
  add column email text check (email is null or (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254)),
  add column reschedule_count smallint not null default 0;

/** Khách vãng lai để lại email để nhận xác nhận lịch. Chỉ ghi được 1 lần, trong 10 phút sau khi đặt (id lịch là bí mật của người đặt). */
create function public.app_booking_set_email(p_booking uuid, p_email text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then return; end if;
  update public.bookings set email = v_email where id = p_booking and email is null and created_at > now() - interval '10 minutes';
end;
$$;

/** Thông tin lịch đặt để gửi email (khách + admin). email = email khách để lại, hoặc email tài khoản đã đăng nhập. */
create function public.system_booking_info(p_secret text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (
    select jsonb_build_object(
      'id', b.id, 'email', coalesce(b.email, u.email), 'name', b.name, 'phone', b.phone,
      'reader_name', r.name, 'plan_name', p.name, 'amount', b.amount, 'date', b.session_date, 'time', b.session_time,
      'status', b.status, 'voucher', b.voucher_gift_id is not null, 'topic_name', t.name, 'notes', b.notes,
      'paid', exists (select 1 from public.payments pm where pm.kind = 'booking' and pm.target_id = b.id and pm.status = 'paid'))
    from public.bookings b
    join public.readers r on r.slug = b.reader_slug
    join public.booking_plans p on p.slug = b.plan_slug
    left join public.topics t on t.key = b.topic
    left join public.users u on u.id = b.user_id
    where b.id = p_id
  );
end;
$$;

/** Email các admin đang hoạt động (nhận thông báo đơn / lead mới khi chưa cấu hình ADMIN_NOTIFY_EMAIL). */
create function public.system_admin_emails(p_secret text) returns text[]
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select array_agg(email order by created_at) from public.users where role = 'admin' and is_active), '{}');
end;
$$;

-- _payment_mark_paid trả thêm payment_id để máy chủ gửi email xác nhận (phần còn lại giữ nguyên như bản MoMo).
create or replace function public._payment_mark_paid(p_id uuid, p_note text) returns jsonb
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
  return jsonb_build_object('ok', true, 'kind', v_p.kind, 'target_id', v_p.target_id, 'payment_id', p_id);
end;
$$;

/** Thông tin đơn thanh toán để gửi email xác nhận / báo admin. Người nhận: tài khoản của đơn, hoặc email khách để lại ở lịch đặt. */
create function public.system_payment_info(p_secret text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (
    select jsonb_build_object(
      'id', p.id, 'code', p.code, 'kind', p.kind, 'title', p.title, 'amount', p.amount, 'method', p.method, 'status', p.status, 'paid_at', p.paid_at,
      'payer_name', coalesce(p.payer_name, u.display_name), 'payer_phone', p.payer_phone,
      'email', coalesce(u.email, b.email),
      'plan_name', pl.name, 'plan_expires_at', u.plan_expires_at)
    from public.payments p
    left join public.users u on u.id = p.user_id
    left join public.bookings b on p.kind = 'booking' and b.id = p.target_id
    left join public.plans pl on p.kind = 'plan' and pl.slug = p.item_slug
    where p.id = p_id
  );
end;
$$;

/** Lấy id đơn theo mã (webhook MoMo chỉ có mã đơn). */
create function public.system_payment_id(p_secret text, p_code text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select id from public.payments where code = upper(btrim(coalesce(p_code, ''))));
end;
$$;

-- ══ 2. Tài khoản khách ═══════════════════════════════════════════════════

-- ── Quên mật khẩu (OTP email, giống đăng ký) ─────────────────
create table public.password_resets (
  email        text primary key,
  otp_hash     text not null,
  expires_at   timestamptz not null,
  attempts     int not null default 0,
  send_count   int not null default 1,
  window_start timestamptz not null default now(),
  last_sent_at timestamptz not null default now()
);
alter table public.password_resets enable row level security;

/**
 * Xin mã đặt lại mật khẩu. Luôn trả { ok: true } để không lộ email nào có tài khoản; chỉ khi thật sự cần gửi mới kèm { code, name }
 * (email có tài khoản đang hoạt động, cách lần gửi trước ≥ 60 giây, tối đa 5 mã/giờ). Mã chỉ trả về máy chủ, không bao giờ về trình duyệt.
 */
create function public.app_reset_start(p_secret text, p_email text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user  public.users;
  v_r     public.password_resets;
  v_code  text;
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then return jsonb_build_object('ok', true); end if;

  select * into v_user from public.users where email = v_email and is_active;
  if v_user.id is null then return jsonb_build_object('ok', true); end if;

  delete from public.password_resets where expires_at < now() - interval '1 day';
  select * into v_r from public.password_resets where email = v_email for update;
  if v_r.email is not null then
    if v_r.last_sent_at > now() - interval '60 seconds' then return jsonb_build_object('ok', true); end if;
    if v_r.window_start > now() - interval '1 hour' and v_r.send_count >= 5 then return jsonb_build_object('ok', true); end if;
  end if;

  v_code := public._new_otp();
  insert into public.password_resets (email, otp_hash, expires_at)
  values (v_email, public._otp_hash(v_email, v_code), now() + interval '10 minutes')
  on conflict (email) do update set
    otp_hash = excluded.otp_hash, expires_at = excluded.expires_at, attempts = 0, last_sent_at = now(),
    send_count = case when public.password_resets.window_start > now() - interval '1 hour' then public.password_resets.send_count + 1 else 1 end,
    window_start = case when public.password_resets.window_start > now() - interval '1 hour' then public.password_resets.window_start else now() end;
  return jsonb_build_object('ok', true, 'code', v_code, 'name', v_user.display_name);
end;
$$;

/** Nhập mã + mật khẩu mới. Đúng → đổi mật khẩu, đăng xuất mọi thiết bị, mở khóa đăng nhập. Lỗi: no_pending | expired | too_many_attempts | invalid_code (kèm remaining) | weak_password. */
create function public.app_reset_verify(p_secret text, p_email text, p_code text, p_password text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_r     public.password_resets;
  v_uid   uuid;
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  if length(coalesce(p_password, '')) < 8 or length(p_password) > 72 then return jsonb_build_object('error', 'weak_password'); end if;

  select * into v_r from public.password_resets where email = v_email for update;
  if v_r.email is null then return jsonb_build_object('error', 'no_pending'); end if;
  if v_r.expires_at < now() then
    delete from public.password_resets where email = v_email;
    return jsonb_build_object('error', 'expired');
  end if;
  if v_r.attempts >= 5 then
    delete from public.password_resets where email = v_email;
    return jsonb_build_object('error', 'too_many_attempts');
  end if;

  if coalesce(p_code, '') !~ '^\d{6}$' or v_r.otp_hash <> public._otp_hash(v_email, p_code) then
    update public.password_resets set attempts = attempts + 1 where email = v_email;
    if v_r.attempts + 1 >= 5 then
      delete from public.password_resets where email = v_email;
      return jsonb_build_object('error', 'too_many_attempts');
    end if;
    return jsonb_build_object('error', 'invalid_code', 'remaining', 5 - (v_r.attempts + 1));
  end if;

  select id into v_uid from public.users where email = v_email and is_active;
  delete from public.password_resets where email = v_email;
  if v_uid is null then return jsonb_build_object('error', 'no_pending'); end if;

  update public.users set password_hash = public._hash_password(p_password), email_verified_at = coalesce(email_verified_at, now()) where id = v_uid;
  delete from public.user_sessions where user_id = v_uid;
  delete from public.login_attempts where email = v_email;
  return jsonb_build_object('ok', true);
end;
$$;

-- ── Đổi mật khẩu / sửa hồ sơ ─────────────────────────────────
/** Đổi mật khẩu khi đã đăng nhập. Đăng xuất các thiết bị khác (giữ phiên hiện tại). Lỗi: login | weak_password | wrong_password | locked. */
create function public.app_change_password(p_token text, p_old text, p_new text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid  uuid := (public.app_session(p_token) ->> 'id')::uuid;
  v_user public.users;
begin
  if v_uid is null then return jsonb_build_object('error', 'login'); end if;
  if length(coalesce(p_new, '')) < 8 or length(p_new) > 72 then return jsonb_build_object('error', 'weak_password'); end if;
  select * into v_user from public.users where id = v_uid;

  -- Dùng chung bộ đếm sai mật khẩu với đăng nhập để không dò mật khẩu cũ được từ phiên đã đăng nhập.
  if (select count(*) from public.login_attempts where email = v_user.email and attempted_at > now() - interval '15 minutes') >= 10 then
    return jsonb_build_object('error', 'locked');
  end if;
  if v_user.password_hash <> extensions.crypt(coalesce(p_old, ''), v_user.password_hash) then
    insert into public.login_attempts (email) values (v_user.email);
    return jsonb_build_object('error', 'wrong_password');
  end if;

  update public.users set password_hash = public._hash_password(p_new) where id = v_uid;
  delete from public.user_sessions where user_id = v_uid and token_hash <> public._hash_token(p_token);
  return jsonb_build_object('ok', true);
end;
$$;

/** Sửa tên hiển thị. Trả về { ok, display_name } hoặc { error: 'login' | 'invalid' }. */
create function public.app_update_profile(p_token text, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid  uuid := (public.app_session(p_token) ->> 'id')::uuid;
  v_name text := btrim(coalesce(p_name, ''));
begin
  if v_uid is null then return jsonb_build_object('error', 'login'); end if;
  if length(v_name) < 2 or length(v_name) > 100 then return jsonb_build_object('error', 'invalid'); end if;
  update public.users set display_name = v_name where id = v_uid;
  return jsonb_build_object('ok', true, 'display_name', v_name);
end;
$$;

-- ── Lịch đã đặt: khách tự hủy / đổi lịch (trước giờ hẹn ≥ 24 giờ) ──
create or replace function public.app_my_bookings(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'reader', r.name, 'reader_slug', b.reader_slug, 'plan', p.name, 'amount', b.amount, 'date', b.session_date, 'time', b.session_time,
    'status', b.status, 'created_at', b.created_at, 'reschedule_count', b.reschedule_count,
    'can_change', b.status in ('pending', 'confirmed') and (b.session_date + b.session_time::time) >= (now() at time zone 'Asia/Ho_Chi_Minh') + interval '24 hours')
    order by b.session_date desc, b.session_time desc), '[]'::jsonb)
  from public.bookings b
  join public.readers r on r.slug = b.reader_slug
  join public.booking_plans p on p.slug = b.plan_slug
  where b.user_id = (public.app_session(p_token) ->> 'id')::uuid;
$$;

/**
 * Khách hủy lịch của chính mình. Mở lại khung giờ, hoàn buổi voucher, hủy đơn thanh toán chưa chuyển tiền.
 * Trả về { ok, paid } (paid = đã thanh toán / đã báo chuyển khoản → admin liên hệ hoàn tiền) hoặc { error: 'login' | 'not_found' | 'state' | 'too_late' }.
 */
create function public.app_booking_cancel(p_token text, p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid  uuid := (public.app_session(p_token) ->> 'id')::uuid;
  v_b    public.bookings;
  v_paid boolean;
begin
  if v_uid is null then return jsonb_build_object('error', 'login'); end if;
  select * into v_b from public.bookings where id = p_id and user_id = v_uid for update;
  if v_b.id is null then return jsonb_build_object('error', 'not_found'); end if;
  if v_b.status not in ('pending', 'confirmed') then return jsonb_build_object('error', 'state'); end if;
  if (v_b.session_date + v_b.session_time::time) < (now() at time zone 'Asia/Ho_Chi_Minh') + interval '24 hours' then
    return jsonb_build_object('error', 'too_late');
  end if;

  delete from public.booked_slots where booking_id = p_id;
  if v_b.voucher_gift_id is not null then
    update public.gifts set sessions_used = greatest(sessions_used - 1, 0), status = case when status = 'redeemed' then 'sent' else status end
    where id = v_b.voucher_gift_id;
  end if;

  select exists (select 1 from public.payments where kind = 'booking' and target_id = p_id and (status = 'paid' or (status = 'pending' and customer_confirmed_at is not null)))
    into v_paid;
  update public.payments set status = 'cancelled', admin_note = 'Khách hủy lịch'
  where kind = 'booking' and target_id = p_id and status = 'pending' and customer_confirmed_at is null;

  update public.bookings set status = 'cancelled',
    admin_note = left(btrim(coalesce(admin_note, '') || E'\n[Khách tự hủy lúc ' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI') || ']', E' \n'), 2000)
  where id = p_id;
  return jsonb_build_object('ok', true, 'paid', v_paid);
end;
$$;

/**
 * Khách đổi sang khung giờ khác (cùng Reader, cùng gói). Đổi trước giờ hẹn ≥ 24 giờ, tối đa 2 lần.
 * Trả về { ok } hoặc { error: 'login' | 'not_found' | 'state' | 'too_late' | 'limit' | 'invalid' | 'past' | 'same' | 'slot_taken' }.
 */
create function public.app_booking_reschedule(p_token text, p_id uuid, p_date date, p_time text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid   uuid := (public.app_session(p_token) ->> 'id')::uuid;
  v_now   timestamp := now() at time zone 'Asia/Ho_Chi_Minh';
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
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
  if (p_date + p_time::time) < v_now + interval '30 minutes' then return jsonb_build_object('error', 'past'); end if;
  if p_date = v_b.session_date and p_time = v_b.session_time then return jsonb_build_object('error', 'same'); end if;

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

-- ══ 3. Admin: quản lý người dùng ═════════════════════════════════════════

/** Danh sách người dùng + đếm theo vai trò (đếm theo bộ lọc tìm kiếm, không theo vai trò). */
create function public.admin_user_list(p_token text, p_q text, p_role text, p_limit int, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q      text := nullif(btrim(coalesce(p_q, '')), '');
  v_like   text;
  v_result jsonb;
begin
  perform public._require_admin(p_token);
  v_like := '%' || replace(replace(replace(coalesce(v_q, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  with base as (
    select u.* from public.users u where v_q is null or u.email ilike v_like or coalesce(u.display_name, '') ilike v_like
  ), page as (
    select b.id, b.email, b.display_name, b.role, b.is_active, public._effective_plan(b.id) as plan_slug, b.plan_expires_at,
           b.email_verified_at, b.last_login_at, b.created_at
    from base b where p_role is null or b.role = p_role
    order by b.created_at desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select jsonb_build_object(
    'total',  (select count(*) from base where p_role is null or role = p_role),
    'counts', jsonb_build_object(
                'all',    (select count(*) from base),
                'admin',  (select count(*) from base where role = 'admin'),
                'editor', (select count(*) from base where role = 'editor'),
                'user',   (select count(*) from base where role = 'user')),
    'rows',   coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc) from page p), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

/** Chi tiết một người dùng (không gồm mật khẩu) + số lịch đặt, số đơn đã thanh toán, tổng tiền đã thanh toán. */
create function public.admin_user_get(p_token text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return (
    select jsonb_build_object(
      'id', u.id, 'email', u.email, 'display_name', u.display_name, 'role', u.role, 'is_active', u.is_active,
      'plan_slug', public._effective_plan(u.id), 'plan_expires_at', u.plan_expires_at,
      'email_verified_at', u.email_verified_at, 'last_login_at', u.last_login_at, 'created_at', u.created_at,
      'bookings', (select count(*) from public.bookings b where b.user_id = u.id),
      'paid_orders', (select count(*) from public.payments p where p.user_id = u.id and p.status = 'paid'),
      'paid_total', (select coalesce(sum(p.amount), 0) from public.payments p where p.user_id = u.id and p.status = 'paid'),
      'sessions', (select count(*) from public.user_sessions s where s.user_id = u.id and s.expires_at > now()))
    from public.users u where u.id = p_id
  );
end;
$$;

/** Tạo tài khoản (admin / editor / user) không cần OTP; email coi như đã xác thực. Lỗi: invalid_email | weak_password | invalid_role | exists. */
create function public.admin_user_create(p_token text, p_email text, p_password text, p_name text, p_role text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_id    uuid;
begin
  perform public._require_admin(p_token);
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then return jsonb_build_object('error', 'invalid_email'); end if;
  if length(coalesce(p_password, '')) < 8 or length(p_password) > 72 then return jsonb_build_object('error', 'weak_password'); end if;
  if p_role not in ('admin', 'editor', 'user') then return jsonb_build_object('error', 'invalid_role'); end if;
  if exists (select 1 from public.users where email = v_email) then return jsonb_build_object('error', 'exists'); end if;

  insert into public.users (email, password_hash, role, display_name, email_verified_at, plan_slug)
  values (v_email, public._hash_password(p_password), p_role, nullif(left(btrim(coalesce(p_name, '')), 100), ''), now(),
          (select slug from public.plans where is_default limit 1))
  returning id into v_id;
  delete from public.pending_registrations where email = v_email;
  return jsonb_build_object('ok', true, 'id', v_id);
exception when unique_violation then
  return jsonb_build_object('error', 'exists');
end;
$$;

/** Sửa tên / vai trò / khóa tài khoản. Không tự đổi vai trò hay tự khóa chính mình (luôn còn ít nhất một admin). Khóa → đăng xuất mọi thiết bị. Lỗi: invalid | not_found | self. */
create function public.admin_user_update(p_token text, p_id uuid, p_name text, p_role text, p_active boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin uuid := (public.app_session(p_token) ->> 'id')::uuid;
  v_u     public.users;
  v_name  text := btrim(coalesce(p_name, ''));
begin
  perform public._require_admin(p_token);
  if p_role not in ('admin', 'editor', 'user') or (v_name <> '' and length(v_name) < 2) or length(v_name) > 100 then return jsonb_build_object('error', 'invalid'); end if;
  select * into v_u from public.users where id = p_id for update;
  if v_u.id is null then return jsonb_build_object('error', 'not_found'); end if;
  if v_u.id = v_admin and (p_role <> v_u.role or not p_active) then return jsonb_build_object('error', 'self'); end if;

  update public.users set display_name = nullif(v_name, ''), role = p_role, is_active = p_active where id = p_id;
  if not p_active then delete from public.user_sessions where user_id = p_id; end if;
  return jsonb_build_object('ok', true);
end;
$$;

/** Đặt mật khẩu mới cho người dùng (admin báo mật khẩu tạm cho họ). Đăng xuất mọi thiết bị, mở khóa đăng nhập. Lỗi: weak_password | not_found. */
create function public.admin_user_set_password(p_token text, p_id uuid, p_password text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text;
begin
  perform public._require_admin(p_token);
  if length(coalesce(p_password, '')) < 8 or length(p_password) > 72 then return jsonb_build_object('error', 'weak_password'); end if;
  update public.users set password_hash = public._hash_password(p_password) where id = p_id returning email into v_email;
  if v_email is null then return jsonb_build_object('error', 'not_found'); end if;
  delete from public.user_sessions where user_id = p_id;
  delete from public.login_attempts where email = v_email;
  return jsonb_build_object('ok', true);
end;
$$;

/** Cấp gói cho người dùng (p_expires null = không hết hạn). Gói phải tồn tại. Lỗi: invalid | not_found. */
create function public.admin_user_set_plan(p_token text, p_id uuid, p_plan text, p_expires timestamptz) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  if not exists (select 1 from public.plans where slug = p_plan) then return jsonb_build_object('error', 'invalid'); end if;
  update public.users set plan_slug = p_plan, plan_expires_at = p_expires where id = p_id;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ══ Quyền gọi hàm ═══════════════════════════════════════════════════════
revoke execute on function
  public.app_booking_set_email(uuid, text), public.system_booking_info(text, uuid), public.system_admin_emails(text),
  public.system_payment_info(text, uuid), public.system_payment_id(text, text),
  public.app_reset_start(text, text), public.app_reset_verify(text, text, text, text),
  public.app_change_password(text, text, text), public.app_update_profile(text, text),
  public.app_booking_cancel(text, uuid), public.app_booking_reschedule(text, uuid, date, text),
  public.admin_user_list(text, text, text, int, int), public.admin_user_get(text, uuid),
  public.admin_user_create(text, text, text, text, text), public.admin_user_update(text, uuid, text, text, boolean),
  public.admin_user_set_password(text, uuid, text), public.admin_user_set_plan(text, uuid, text, timestamptz) from public;
grant execute on function
  public.app_booking_set_email(uuid, text), public.system_booking_info(text, uuid), public.system_admin_emails(text),
  public.system_payment_info(text, uuid), public.system_payment_id(text, text),
  public.app_reset_start(text, text), public.app_reset_verify(text, text, text, text),
  public.app_change_password(text, text, text), public.app_update_profile(text, text),
  public.app_booking_cancel(text, uuid), public.app_booking_reschedule(text, uuid, date, text),
  public.admin_user_list(text, text, text, int, int), public.admin_user_get(text, uuid),
  public.admin_user_create(text, text, text, text, text), public.admin_user_update(text, uuid, text, text, boolean),
  public.admin_user_set_password(text, uuid, text), public.admin_user_set_plan(text, uuid, text, timestamptz) to anon, authenticated;
