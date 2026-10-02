-- Đặt lịch xem bài 1-1 (TechSpec 3.1 "Đặt Lịch Reader"): gói · Reader · lịch 7 ngày × 12 khung giờ · khóa khung giờ sau khi đặt.
-- Múi giờ nghiệp vụ: Asia/Ho_Chi_Minh. Khách không cần đăng nhập; đăng nhập rồi thì lịch gắn vào tài khoản.
-- Bảng bookings / booked_slots bật RLS và KHÔNG có policy: chỉ đọc/ghi qua các hàm security definer bên dưới.

-- ── Gói xem bài (4 gói theo TechSpec) ─────────────────────────
create table public.booking_plans (
  slug           text primary key check (slug ~ '^[a-z0-9-]+$'),
  sort_order     smallint not null default 0,
  icon           text not null,
  name           text not null,
  time_label     text not null,                                   -- "Không giới hạn câu hỏi · 45 phút"
  price          int not null check (price >= 0),                 -- VNĐ
  original_price int check (original_price is null or original_price >= 0),
  is_hot         boolean not null default false,                  -- dải "PHỔ BIẾN"
  features       text[] not null default '{}',
  is_active      boolean not null default true
);

insert into public.booking_plans (slug, sort_order, icon, name, time_label, price, original_price, is_hot, features) values
  ('co-ban', 1, '🎴', 'Gói Cơ Bản', '1 câu hỏi · 30 phút', 99000, 150000, false,
   array['Xem 1 câu hỏi bất kỳ', 'Qua Zalo Chat / Video', 'Phân tích 1-3 lá bài', 'Phản hồi trong 30 phút', 'Đổi Reader nếu không hợp']),
  ('tieu-chuan', 2, '🌟', 'Gói Tiêu Chuẩn', 'Không giới hạn câu hỏi · 45 phút', 199000, 299000, true,
   array['Không giới hạn câu hỏi', 'Xem qua Zalo Video / Zoom', 'Đồng hồ đếm ngược minh bạch', 'Gia hạn thêm 15 phút dễ dàng', 'Ghi âm buổi xem nếu muốn', 'Đổi Reader miễn phí 100%']),
  ('healing', 3, '✨', 'Gói Healing', 'Chữa lành · 90 phút', 350000, 499000, false,
   array['Kết nối và ổn định năng lượng', 'Tarot + Chữa lành cảm xúc', 'Xử lý vết thương tâm lý', 'Hướng dẫn thiền & buông bỏ', 'Tài liệu theo dõi sau buổi', 'Hỗ trợ chat 7 ngày sau']),
  ('vip-nam', 4, '👑', 'Gói VIP Năm', 'Trọn năm · Ưu tiên', 1500000, null, false,
   array['Ưu đãi trọn năm cho khách thân thiết', 'Ưu tiên chọn khung giờ với Reader', 'Không giới hạn câu hỏi mỗi buổi', 'Hỗ trợ chat Zalo cả năm']);

alter table public.booking_plans enable row level security;
create policy "public read active" on public.booking_plans for select to anon, authenticated using (is_active);

-- ── Cấu hình lịch ─────────────────────────────────────────────
insert into public.site_settings (key, value, description) values
  ('booking_slot_times', '08:00,08:45,09:30,10:15,14:00,14:45,15:30,16:15,19:00,19:45,20:30,21:15', 'Các khung giờ đặt lịch mỗi ngày (HH:MM, cách nhau bởi dấu phẩy, giờ Việt Nam).'),
  ('booking_days_ahead', '7', 'Số ngày có thể đặt lịch tính từ hôm nay.');

-- ── Lịch đặt ──────────────────────────────────────────────────
create table public.bookings (
  id           uuid primary key default gen_random_uuid(),
  reader_slug  text not null references public.readers (slug) on update cascade,
  plan_slug    text not null references public.booking_plans (slug) on update cascade,
  amount       int not null check (amount >= 0),                    -- giá gói tại thời điểm đặt
  session_date date not null,
  session_time text not null check (session_time ~ '^\d{2}:\d{2}$'),
  name         text not null check (length(name) between 2 and 100),
  phone        text not null check (phone ~ '^\+?\d{9,12}$'),       -- Zalo / SĐT
  topic        text references public.topics (key) on update cascade,
  notes        text check (length(notes) <= 1000),
  status       text not null default 'pending' check (status in ('pending', 'confirmed', 'done', 'cancelled')),
  admin_note   text check (length(admin_note) <= 2000),
  user_id      uuid references public.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger bookings_updated_at before update on public.bookings for each row execute function public.set_updated_at();
create index bookings_status_created_idx on public.bookings (status, created_at desc);
create index bookings_user_idx on public.bookings (user_id) where user_id is not null;
create index bookings_phone_idx on public.bookings (phone, created_at desc);

-- Khóa khung giờ: khóa chính chặn hai người đặt cùng một (Reader, ngày, giờ).
create table public.booked_slots (
  reader_slug text not null references public.readers (slug) on update cascade,
  slot_date   date not null,
  slot_time   text not null,
  booking_id  uuid not null references public.bookings (id) on delete cascade,
  primary key (reader_slug, slot_date, slot_time)
);

alter table public.bookings     enable row level security;
alter table public.booked_slots enable row level security;

-- ── Hàm công khai ─────────────────────────────────────────────

/** Các khung giờ đã có người đặt của một Reader từ hôm nay trở đi (không lộ thông tin khách). */
create function public.app_booked_slots(p_reader text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('d', slot_date, 't', slot_time) order by slot_date, slot_time), '[]'::jsonb)
  from public.booked_slots
  where reader_slug = p_reader and slot_date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date;
$$;

/** Đặt lịch. Trả về { id } hoặc { error: 'invalid' | 'slot_taken' | 'past' | 'rate' }. p_token (tùy chọn) để gắn với tài khoản. */
create function public.app_create_booking(
  p_reader text, p_plan text, p_date date, p_time text,
  p_name text, p_phone text, p_topic text, p_notes text, p_token text
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_now    timestamp := now() at time zone 'Asia/Ho_Chi_Minh';
  v_today  date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_days   int;
  v_times  text[];
  v_phone  text := regexp_replace(coalesce(p_phone, ''), '[\s.\-()]', '', 'g');
  v_name   text := btrim(coalesce(p_name, ''));
  v_plan   public.booking_plans;
  v_user   uuid;
  v_id     uuid;
begin
  select value::int into v_days from public.site_settings where key = 'booking_days_ahead';
  select string_to_array(value, ',') into v_times from public.site_settings where key = 'booking_slot_times';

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

  -- Không cho đặt khung giờ đã qua / sắp tới trong vòng 30 phút.
  if p_date = v_today and (p_date + p_time::time) < v_now + interval '30 minutes' then
    return jsonb_build_object('error', 'past');
  end if;

  -- Chống spam: tối đa 3 lịch còn hiệu lực trong 24 giờ cho một số điện thoại.
  if (select count(*) from public.bookings where phone = v_phone and status <> 'cancelled' and created_at > now() - interval '24 hours') >= 3 then
    return jsonb_build_object('error', 'rate');
  end if;

  v_user := (public.app_session(p_token) ->> 'id')::uuid;

  insert into public.bookings (reader_slug, plan_slug, amount, session_date, session_time, name, phone, topic, notes, user_id)
  values (p_reader, p_plan, v_plan.price, p_date, p_time, v_name, v_phone, nullif(p_topic, ''), nullif(btrim(coalesce(p_notes, '')), ''), v_user)
  returning id into v_id;

  begin
    insert into public.booked_slots (reader_slug, slot_date, slot_time, booking_id) values (p_reader, p_date, p_time, v_id);
  exception when unique_violation then
    delete from public.bookings where id = v_id;
    return jsonb_build_object('error', 'slot_taken');
  end;

  return jsonb_build_object('id', v_id);
end;
$$;

/** Lịch đã đặt của người đang đăng nhập (trang tài khoản). */
create function public.app_my_bookings(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'reader', r.name, 'plan', p.name, 'amount', b.amount, 'date', b.session_date, 'time', b.session_time,
    'status', b.status, 'created_at', b.created_at) order by b.session_date desc, b.session_time desc), '[]'::jsonb)
  from public.bookings b
  join public.readers r on r.slug = b.reader_slug
  join public.booking_plans p on p.slug = b.plan_slug
  where b.user_id = (public.app_session(p_token) ->> 'id')::uuid;
$$;

-- ── Hàm quản trị (chỉ admin) ──────────────────────────────────

create function public.admin_booking_list(p_token text, p_q text, p_status text, p_limit int, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q      text := nullif(btrim(coalesce(p_q, '')), '');
  v_like   text;
  v_result jsonb;
begin
  perform public._require_admin(p_token);
  v_like := '%' || replace(replace(replace(coalesce(v_q, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  with base as (
    select b.*, r.name as reader_name, p.name as plan_name
    from public.bookings b
    join public.readers r on r.slug = b.reader_slug
    join public.booking_plans p on p.slug = b.plan_slug
    where v_q is null or b.name ilike v_like or b.phone ilike v_like or r.name ilike v_like or coalesce(b.notes, '') ilike v_like
  ), page as (
    select * from base where p_status is null or status = p_status
    order by session_date desc, session_time desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select jsonb_build_object(
    'total',  (select count(*) from base where p_status is null or status = p_status),
    'counts', jsonb_build_object(
                'all',       (select count(*) from base),
                'pending',   (select count(*) from base where status = 'pending'),
                'confirmed', (select count(*) from base where status = 'confirmed'),
                'done',      (select count(*) from base where status = 'done'),
                'cancelled', (select count(*) from base where status = 'cancelled')),
    'rows',   coalesce((select jsonb_agg(to_jsonb(p) order by p.session_date desc, p.session_time desc) from page p), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

create function public.admin_booking_get(p_token text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return (
    select to_jsonb(b) || jsonb_build_object('reader_name', r.name, 'plan_name', p.name, 'topic_name', t.name)
    from public.bookings b
    join public.readers r on r.slug = b.reader_slug
    join public.booking_plans p on p.slug = b.plan_slug
    left join public.topics t on t.key = b.topic
    where b.id = p_id
  );
end;
$$;

/** Đổi trạng thái / ghi chú. Hủy → mở lại khung giờ; khôi phục lịch đã hủy → khóa lại (báo 'slot_taken' nếu đã có người đặt). */
create function public.admin_booking_update(p_token text, p_id uuid, p_status text, p_note text) returns jsonb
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
  elsif v_b.status = 'cancelled' then
    begin
      insert into public.booked_slots (reader_slug, slot_date, slot_time, booking_id) values (v_b.reader_slug, v_b.session_date, v_b.session_time, p_id);
    exception when unique_violation then
      return jsonb_build_object('error', 'slot_taken');
    end;
  end if;

  update public.bookings set status = p_status, admin_note = nullif(btrim(coalesce(p_note, '')), '') where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.admin_booking_delete(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  delete from public.bookings where id = p_id; -- booked_slots xóa theo (on delete cascade)
end;
$$;

-- ── Quyền gọi hàm ─────────────────────────────────────────────
revoke execute on function
  public.app_booked_slots(text), public.app_create_booking(text, text, date, text, text, text, text, text, text), public.app_my_bookings(text),
  public.admin_booking_list(text, text, text, int, int), public.admin_booking_get(text, uuid),
  public.admin_booking_update(text, uuid, text, text), public.admin_booking_delete(text, uuid) from public;
grant execute on function
  public.app_booked_slots(text), public.app_create_booking(text, text, date, text, text, text, text, text, text), public.app_my_bookings(text),
  public.admin_booking_list(text, text, text, int, int), public.admin_booking_get(text, uuid),
  public.admin_booking_update(text, uuid, text, text), public.admin_booking_delete(text, uuid) to anon, authenticated;
