-- Đánh giá Reader thật: khách đã hoàn tất buổi xem (bookings.status = 'done') chấm 1-5 sao + nhận xét, mỗi lịch một đánh giá.
-- Điểm hiển thị của Reader (readers.rating / stars / review_count) = điểm khởi đầu admin nhập (base_rating × base_count) cộng với các đánh giá thật đang hiện,
-- tự tính lại mỗi khi có đánh giá mới hoặc admin ẩn / hiện đánh giá.
-- reader_ratings bật RLS và KHÔNG có policy: chỉ đọc/ghi qua hàm security definer.

alter table public.readers
  add column base_rating numeric(2,1) not null default 5.0 check (base_rating between 0 and 5),
  add column base_count  int not null default 0 check (base_count >= 0);
update public.readers set base_rating = rating, base_count = review_count;

create table public.reader_ratings (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null unique references public.bookings (id) on delete cascade,   -- một lịch một đánh giá
  reader_slug text not null references public.readers (slug) on update cascade on delete cascade,
  user_id     uuid references public.users (id) on delete set null,
  author      text not null check (length(author) between 1 and 60),                   -- tên hiển thị (rút gọn)
  stars       smallint not null check (stars between 1 and 5),
  comment     text check (comment is null or length(comment) <= 500),
  is_visible  boolean not null default true,
  created_at  timestamptz not null default now()
);
create index reader_ratings_reader_idx on public.reader_ratings (reader_slug, created_at desc) where is_visible;
alter table public.reader_ratings enable row level security;

/** Tính lại điểm hiển thị của một Reader từ điểm khởi đầu + đánh giá thật đang hiện. */
create function public._reader_recalc(p_slug text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_n   int;
  v_sum int;
  v_r   public.readers;
  v_cnt int;
  v_avg numeric;
begin
  select * into v_r from public.readers where slug = p_slug for update;
  if v_r.slug is null then return; end if;
  select count(*), coalesce(sum(stars), 0) into v_n, v_sum from public.reader_ratings where reader_slug = p_slug and is_visible;
  v_cnt := v_r.base_count + v_n;
  v_avg := case when v_cnt = 0 then v_r.base_rating else (v_r.base_rating * v_r.base_count + v_sum) / v_cnt end;
  update public.readers set review_count = v_cnt, rating = round(least(greatest(v_avg, 0), 5), 1), stars = round(least(greatest(v_avg, 0), 5))::smallint where slug = p_slug;
end;
$$;

/**
 * Khách đánh giá buổi xem đã hoàn tất của chính mình.
 * Trả về { ok: true } hoặc { error: 'login' | 'not_found' | 'state' (lịch chưa hoàn tất) | 'exists' | 'invalid' }.
 */
create function public.app_rate_booking(p_token text, p_booking uuid, p_stars int, p_comment text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid     uuid := (public.app_session(p_token) ->> 'id')::uuid;
  v_b       public.bookings;
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
  v_parts   text[];
begin
  if v_uid is null then return jsonb_build_object('error', 'login'); end if;
  if p_stars is null or p_stars not between 1 and 5 or length(coalesce(v_comment, '')) > 500 then return jsonb_build_object('error', 'invalid'); end if;
  select * into v_b from public.bookings where id = p_booking and user_id = v_uid;
  if v_b.id is null then return jsonb_build_object('error', 'not_found'); end if;
  if v_b.status <> 'done' then return jsonb_build_object('error', 'state'); end if;
  if exists (select 1 from public.reader_ratings where booking_id = p_booking) then return jsonb_build_object('error', 'exists'); end if;

  -- Tên hiển thị rút gọn: chỉ tên gọi (từ cuối) để giữ riêng tư.
  v_parts := regexp_split_to_array(btrim(v_b.name), '\s+');
  insert into public.reader_ratings (booking_id, reader_slug, user_id, author, stars, comment)
  values (p_booking, v_b.reader_slug, v_uid, left(v_parts[array_length(v_parts, 1)], 60), p_stars, v_comment);
  perform public._reader_recalc(v_b.reader_slug);
  return jsonb_build_object('ok', true);
end;
$$;

/** Đánh giá công khai gần nhất (mỗi Reader tối đa p_limit) cho trang chủ / đặt lịch: { <slug>: [{ stars, comment, author, created_at }] }. */
create function public.app_reader_ratings(p_limit int) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(slug, items), '{}'::jsonb) from (
    select reader_slug as slug,
           jsonb_agg(jsonb_build_object('stars', stars, 'comment', comment, 'author', author, 'created_at', created_at) order by created_at desc) as items
    from (
      select *, row_number() over (partition by reader_slug order by created_at desc) as rn from public.reader_ratings where is_visible
    ) t where rn <= least(greatest(p_limit, 1), 20) group by reader_slug
  ) s;
$$;

-- ── Lịch đã đặt: thêm số sao đã chấm (null = chưa đánh giá) ──
create or replace function public.app_my_bookings(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'reader', r.name, 'reader_slug', b.reader_slug, 'plan', p.name, 'amount', b.amount, 'date', b.session_date, 'time', b.session_time,
    'status', b.status, 'created_at', b.created_at, 'reschedule_count', b.reschedule_count,
    'can_change', b.status in ('pending', 'confirmed') and (b.session_date + b.session_time::time) >= (now() at time zone 'Asia/Ho_Chi_Minh') + interval '24 hours',
    'my_stars', (select rr.stars from public.reader_ratings rr where rr.booking_id = b.id))
    order by b.session_date desc, b.session_time desc), '[]'::jsonb)
  from public.bookings b
  join public.readers r on r.slug = b.reader_slug
  join public.booking_plans p on p.slug = b.plan_slug
  where b.user_id = (public.app_session(p_token) ->> 'id')::uuid;
$$;

-- ── Quản trị ──
create function public.admin_rating_list(p_token text, p_limit int, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return jsonb_build_object(
    'total', (select count(*) from public.reader_ratings),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (
        select rr.id, rr.stars, rr.comment, rr.author, rr.is_visible, rr.created_at, r.name as reader_name, b.session_date, b.session_time
        from public.reader_ratings rr
        join public.readers r on r.slug = rr.reader_slug
        join public.bookings b on b.id = rr.booking_id
        order by rr.created_at desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
      ) t), '[]'::jsonb));
end;
$$;

/** Ẩn / hiện một đánh giá (điểm của Reader tính lại ngay). */
create function public.admin_rating_set_visible(p_token text, p_id uuid, p_visible boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_slug text;
begin
  perform public._require_admin(p_token);
  update public.reader_ratings set is_visible = coalesce(p_visible, true) where id = p_id returning reader_slug into v_slug;
  if v_slug is not null then perform public._reader_recalc(v_slug); end if;
end;
$$;

-- ── Admin sửa Reader: rating / review_count trong form là ĐIỂM KHỞI ĐIỂM (cộng với đánh giá thật) ──
create or replace function public.admin_reader_save(
  p_token text, p_slug text, p_sort_order int, p_icon text, p_name text, p_experience_label text, p_specialties text[],
  p_energy text, p_tagline text, p_rating numeric, p_stars int, p_review_count int, p_is_active boolean, p_reviews text[]
) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  insert into public.readers (slug, sort_order, icon, name, experience_label, specialties, energy, tagline, rating, stars, review_count, base_rating, base_count, is_active)
  values (p_slug, p_sort_order, p_icon, btrim(p_name), btrim(p_experience_label), p_specialties, nullif(btrim(p_energy), ''), nullif(btrim(p_tagline), ''), p_rating, p_stars, p_review_count, p_rating, p_review_count, p_is_active)
  on conflict (slug) do update set
    sort_order = excluded.sort_order, icon = excluded.icon, name = excluded.name, experience_label = excluded.experience_label,
    specialties = excluded.specialties, energy = excluded.energy, tagline = excluded.tagline,
    base_rating = excluded.base_rating, base_count = excluded.base_count, is_active = excluded.is_active;

  delete from public.reader_reviews where reader_slug = p_slug;
  insert into public.reader_reviews (reader_slug, sort_order, content)
  select p_slug, i, r from unnest(p_reviews) with ordinality as t(r, i);
  perform public._reader_recalc(p_slug);
end;
$$;

revoke execute on function public._reader_recalc(text) from public, anon, authenticated;
revoke execute on function
  public.app_rate_booking(text, uuid, int, text), public.app_reader_ratings(int), public.admin_rating_list(text, int, int), public.admin_rating_set_visible(text, uuid, boolean) from public;
grant execute on function
  public.app_rate_booking(text, uuid, int, text), public.app_reader_ratings(int), public.admin_rating_list(text, int, int), public.admin_rating_set_visible(text, uuid, boolean) to anon, authenticated;
