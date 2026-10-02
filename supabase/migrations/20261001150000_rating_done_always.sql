-- Lịch admin đã chuyển «Hoàn tất» thì đánh giá được ngay (không cần chờ qua giờ). Lịch «Đã xác nhận» vẫn phải chờ qua giờ kết thúc buổi xem.

create or replace function public.app_rate_booking(p_token text, p_booking uuid, p_stars int, p_comment text, p_no_show boolean) returns jsonb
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
  if not (v_b.status = 'done' or (v_b.status = 'confirmed' and public._booking_ended(p_booking))) then return jsonb_build_object('error', 'state'); end if;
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

create or replace function public.app_my_bookings(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'reader', r.name, 'reader_slug', b.reader_slug, 'plan', p.name, 'amount', b.amount, 'date', b.session_date, 'time', b.session_time,
    'status', b.status, 'created_at', b.created_at, 'reschedule_count', b.reschedule_count,
    'can_change', b.status in ('pending', 'confirmed') and (b.session_date + b.session_time::time) >= (now() at time zone 'Asia/Ho_Chi_Minh') + interval '24 hours',
    'my_stars', (select rr.stars from public.reader_ratings rr where rr.booking_id = b.id),
    'ended', (b.session_date + b.session_time::time) + make_interval(mins => p.duration_min) <= (now() at time zone 'Asia/Ho_Chi_Minh'),
    'can_rate', (b.status = 'done'
                 or (b.status = 'confirmed' and (b.session_date + b.session_time::time) + make_interval(mins => p.duration_min) <= (now() at time zone 'Asia/Ho_Chi_Minh')))
                and not exists (select 1 from public.reader_ratings rr where rr.booking_id = b.id))
    order by b.session_date desc, b.session_time desc), '[]'::jsonb)
  from public.bookings b
  join public.readers r on r.slug = b.reader_slug
  join public.booking_plans p on p.slug = b.plan_slug
  where b.user_id = (public.app_session(p_token) ->> 'id')::uuid;
$$;
