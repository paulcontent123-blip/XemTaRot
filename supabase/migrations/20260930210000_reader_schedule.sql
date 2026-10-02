-- Admin → Quản lý Reader → "Xem lịch": các lịch đặt (chưa hủy) của một Reader trong một khoảng ngày.
create function public.admin_reader_schedule(p_token text, p_slug text, p_from date, p_days int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', b.id, 'date', b.session_date, 'time', b.session_time, 'plan', p.name, 'name', b.name, 'phone', b.phone, 'status', b.status, 'amount', b.amount,
      'voucher', b.voucher_gift_id is not null) order by b.session_date, b.session_time)
    from public.bookings b join public.booking_plans p on p.slug = b.plan_slug
    where b.reader_slug = p_slug and b.status <> 'cancelled'
      and b.session_date >= p_from and b.session_date < p_from + least(greatest(p_days, 1), 31)
  ), '[]'::jsonb);
end;
$$;

revoke execute on function public.admin_reader_schedule(text, text, date, int) from public;
grant execute on function public.admin_reader_schedule(text, text, date, int) to anon, authenticated;
