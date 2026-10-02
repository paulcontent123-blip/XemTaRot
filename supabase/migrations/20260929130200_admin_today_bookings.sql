-- Tổng quan admin: lịch hẹn của hôm nay (giờ Việt Nam) và số lịch chờ xác nhận.
create function public.admin_today_bookings(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return jsonb_build_object(
    'pending', (select count(*) from public.bookings where status = 'pending'),
    'today', coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'time', b.session_time, 'name', b.name, 'phone', b.phone, 'reader', r.name, 'plan', p.name, 'status', b.status) order by b.session_time)
      from public.bookings b
      join public.readers r on r.slug = b.reader_slug
      join public.booking_plans p on p.slug = b.plan_slug
      where b.session_date = (now() at time zone 'Asia/Ho_Chi_Minh')::date and b.status <> 'cancelled'
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.admin_today_bookings(text) from public;
grant execute on function public.admin_today_bookings(text) to anon, authenticated;
