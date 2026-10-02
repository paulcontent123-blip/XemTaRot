-- 1. Đánh giá Reader ngay khi buổi xem đã qua giờ (không cần admin chuyển «Hoàn tất»); nếu Reader không vào phòng thì khách báo
--    kèm đánh giá → đánh giá được giữ lại (không hiện công khai, không tính điểm) để admin xem xét.
-- 2. Phản hồi / khiếu nại: khách báo vấn đề cần giải quyết (Reader không vào phòng, chất lượng, thanh toán, kỹ thuật…), admin xử lý và trả lời.

-- ── Thời lượng buổi xem theo gói (phút) để biết khi nào buổi xem kết thúc ──
alter table public.booking_plans add column duration_min int not null default 45 check (duration_min between 5 and 600);
update public.booking_plans set duration_min = 30 where slug = 'co-ban';
update public.booking_plans set duration_min = 45 where slug = 'tieu-chuan';
update public.booking_plans set duration_min = 90 where slug = 'healing';
update public.booking_plans set duration_min = 45 where slug = 'vip-nam';

-- ── Đánh giá: cờ «Reader không vào phòng» + cần xem xét ──
alter table public.reader_ratings
  add column reader_no_show boolean not null default false,
  add column needs_review   boolean not null default false;

/** Buổi xem đã kết thúc (giờ bắt đầu + thời lượng gói đã qua, giờ Việt Nam). */
create function public._booking_ended(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (b.session_date + b.session_time::time) + make_interval(mins => p.duration_min) <= (now() at time zone 'Asia/Ho_Chi_Minh')
  from public.bookings b join public.booking_plans p on p.slug = b.plan_slug where b.id = p_id;
$$;

drop function public.app_rate_booking(text, uuid, int, text);

/**
 * Khách đánh giá buổi xem của chính mình sau khi buổi xem đã qua giờ (lịch đã xác nhận hoặc hoàn tất).
 * p_no_show = true: Reader không vào phòng → đánh giá chờ admin xem xét (ẩn, không tính điểm) và tự tạo một phản hồi để admin xử lý.
 * Trả về { ok, review: bool } hoặc { error: 'login' | 'not_found' | 'state' (chưa tới giờ / lịch chưa xác nhận) | 'exists' | 'invalid' }.
 */
create function public.app_rate_booking(p_token text, p_booking uuid, p_stars int, p_comment text, p_no_show boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid     uuid := (public.app_session(p_token) ->> 'id')::uuid;
  v_b       public.bookings;
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
  v_parts   text[];
  v_no_show boolean := coalesce(p_no_show, false);
begin
  if v_uid is null then return jsonb_build_object('error', 'login'); end if;
  if p_stars is null or p_stars not between 1 and 5 or length(coalesce(v_comment, '')) > 500 or (v_no_show and v_comment is null) then
    return jsonb_build_object('error', 'invalid');
  end if;
  select * into v_b from public.bookings where id = p_booking and user_id = v_uid;
  if v_b.id is null then return jsonb_build_object('error', 'not_found'); end if;
  if v_b.status not in ('confirmed', 'done') or not public._booking_ended(p_booking) then return jsonb_build_object('error', 'state'); end if;
  if exists (select 1 from public.reader_ratings where booking_id = p_booking) then return jsonb_build_object('error', 'exists'); end if;

  v_parts := regexp_split_to_array(btrim(v_b.name), '\s+');
  insert into public.reader_ratings (booking_id, reader_slug, user_id, author, stars, comment, is_visible, reader_no_show, needs_review)
  values (p_booking, v_b.reader_slug, v_uid, left(v_parts[array_length(v_parts, 1)], 60), p_stars, v_comment, not v_no_show, v_no_show, v_no_show);

  if v_no_show then
    insert into public.booking_feedback (booking_id, user_id, category, content)
    values (p_booking, v_uid, 'no_show', left('[Kèm đánh giá ' || p_stars || ' sao] ' || v_comment, 1000));
  end if;
  perform public._reader_recalc(v_b.reader_slug);
  return jsonb_build_object('ok', true, 'review', v_no_show);
end;
$$;

/** Ẩn / hiện đánh giá: duyệt hay ẩn đều coi như đã xem xét xong. */
create or replace function public.admin_rating_set_visible(p_token text, p_id uuid, p_visible boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_slug text;
begin
  perform public._require_admin(p_token);
  update public.reader_ratings set is_visible = coalesce(p_visible, true), needs_review = false where id = p_id returning reader_slug into v_slug;
  if v_slug is not null then perform public._reader_recalc(v_slug); end if;
end;
$$;

drop function public.admin_rating_list(text, int, int);
create function public.admin_rating_list(p_token text, p_limit int, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return jsonb_build_object(
    'total', (select count(*) from public.reader_ratings),
    'review', (select count(*) from public.reader_ratings where needs_review),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.needs_review desc, t.created_at desc) from (
        select rr.id, rr.stars, rr.comment, rr.author, rr.is_visible, rr.reader_no_show, rr.needs_review, rr.created_at,
               r.name as reader_name, b.session_date, b.session_time
        from public.reader_ratings rr
        join public.readers r on r.slug = rr.reader_slug
        join public.bookings b on b.id = rr.booking_id
        order by rr.needs_review desc, rr.created_at desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
      ) t), '[]'::jsonb));
end;
$$;

-- ── Phản hồi / khiếu nại ──
create table public.booking_feedback (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid references public.bookings (id) on delete set null,
  user_id     uuid not null references public.users (id) on delete cascade,
  category    text not null check (category in ('no_show', 'quality', 'payment', 'technical', 'other')),
  content     text not null check (length(content) between 10 and 1000),
  status      text not null default 'new' check (status in ('new', 'processing', 'resolved')),
  admin_reply text check (admin_reply is null or length(admin_reply) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger booking_feedback_updated_at before update on public.booking_feedback for each row execute function public.set_updated_at();
create index booking_feedback_status_idx on public.booking_feedback (status, created_at desc);
create index booking_feedback_user_idx on public.booking_feedback (user_id, created_at desc);
alter table public.booking_feedback enable row level security;

/** Khách gửi phản hồi (gắn với một lịch của mình hoặc chung). Lỗi: login | invalid | not_found | rate (tối đa 5 phản hồi / 24 giờ). */
create function public.app_create_feedback(p_token text, p_booking uuid, p_category text, p_content text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid     uuid := (public.app_session(p_token) ->> 'id')::uuid;
  v_content text := btrim(coalesce(p_content, ''));
  v_id      uuid;
begin
  if v_uid is null then return jsonb_build_object('error', 'login'); end if;
  if p_category not in ('no_show', 'quality', 'payment', 'technical', 'other') or length(v_content) not between 10 and 1000 then
    return jsonb_build_object('error', 'invalid');
  end if;
  if p_booking is not null and not exists (select 1 from public.bookings where id = p_booking and user_id = v_uid) then
    return jsonb_build_object('error', 'not_found');
  end if;
  if (select count(*) from public.booking_feedback where user_id = v_uid and created_at > now() - interval '24 hours') >= 5 then
    return jsonb_build_object('error', 'rate');
  end if;
  insert into public.booking_feedback (booking_id, user_id, category, content) values (p_booking, v_uid, p_category, v_content) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

/** Phản hồi của người đang đăng nhập (mới nhất trước) kèm lịch liên quan và câu trả lời của admin. */
create function public.app_my_feedback(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.id, 'category', f.category, 'content', f.content, 'status', f.status, 'admin_reply', f.admin_reply, 'created_at', f.created_at,
    'booking', case when b.id is null then null else jsonb_build_object('date', b.session_date, 'time', b.session_time, 'reader', r.name) end)
    order by f.created_at desc), '[]'::jsonb)
  from public.booking_feedback f
  left join public.bookings b on b.id = f.booking_id
  left join public.readers r on r.slug = b.reader_slug
  where f.user_id = (public.app_session(p_token) ->> 'id')::uuid;
$$;

create function public.admin_feedback_list(p_token text, p_status text, p_limit int, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return jsonb_build_object(
    'counts', jsonb_build_object('all', (select count(*) from public.booking_feedback), 'new', (select count(*) from public.booking_feedback where status = 'new'),
                'processing', (select count(*) from public.booking_feedback where status = 'processing'), 'resolved', (select count(*) from public.booking_feedback where status = 'resolved')),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(t) order by (t.status = 'resolved'), t.created_at desc) from (
        select f.id, f.category, f.content, f.status, f.admin_reply, f.created_at, u.display_name as user_name, u.email as user_email,
               b.id as booking_id, b.session_date, b.session_time, b.phone, r.name as reader_name
        from public.booking_feedback f
        join public.users u on u.id = f.user_id
        left join public.bookings b on b.id = f.booking_id
        left join public.readers r on r.slug = b.reader_slug
        where p_status is null or f.status = p_status
        order by (f.status = 'resolved'), f.created_at desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
      ) t), '[]'::jsonb));
end;
$$;

/** Đổi trạng thái / trả lời một phản hồi. Lỗi: invalid. */
create function public.admin_feedback_update(p_token text, p_id uuid, p_status text, p_reply text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  if p_status not in ('new', 'processing', 'resolved') or length(coalesce(p_reply, '')) > 1000 then return jsonb_build_object('error', 'invalid'); end if;
  update public.booking_feedback set status = p_status, admin_reply = nullif(btrim(coalesce(p_reply, '')), '') where id = p_id;
  if not found then return jsonb_build_object('error', 'invalid'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ── Lịch đã đặt: can_rate = đã qua giờ + chưa đánh giá; ended = buổi xem đã kết thúc ──
create or replace function public.app_my_bookings(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'reader', r.name, 'reader_slug', b.reader_slug, 'plan', p.name, 'amount', b.amount, 'date', b.session_date, 'time', b.session_time,
    'status', b.status, 'created_at', b.created_at, 'reschedule_count', b.reschedule_count,
    'can_change', b.status in ('pending', 'confirmed') and (b.session_date + b.session_time::time) >= (now() at time zone 'Asia/Ho_Chi_Minh') + interval '24 hours',
    'my_stars', (select rr.stars from public.reader_ratings rr where rr.booking_id = b.id),
    'ended', (b.session_date + b.session_time::time) + make_interval(mins => p.duration_min) <= (now() at time zone 'Asia/Ho_Chi_Minh'),
    'can_rate', b.status in ('confirmed', 'done')
                and (b.session_date + b.session_time::time) + make_interval(mins => p.duration_min) <= (now() at time zone 'Asia/Ho_Chi_Minh')
                and not exists (select 1 from public.reader_ratings rr where rr.booking_id = b.id))
    order by b.session_date desc, b.session_time desc), '[]'::jsonb)
  from public.bookings b
  join public.readers r on r.slug = b.reader_slug
  join public.booking_plans p on p.slug = b.plan_slug
  where b.user_id = (public.app_session(p_token) ->> 'id')::uuid;
$$;

revoke execute on function public._booking_ended(uuid) from public, anon, authenticated;
revoke execute on function
  public.app_rate_booking(text, uuid, int, text, boolean), public.admin_rating_list(text, int, int),
  public.app_create_feedback(text, uuid, text, text), public.app_my_feedback(text),
  public.admin_feedback_list(text, text, int, int), public.admin_feedback_update(text, uuid, text, text) from public;
grant execute on function
  public.app_rate_booking(text, uuid, int, text, boolean), public.admin_rating_list(text, int, int),
  public.app_create_feedback(text, uuid, text, text), public.app_my_feedback(text),
  public.admin_feedback_list(text, text, int, int), public.admin_feedback_update(text, uuid, text, text) to anon, authenticated;
