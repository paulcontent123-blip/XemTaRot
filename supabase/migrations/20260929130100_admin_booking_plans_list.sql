-- Admin cần thấy cả gói đang ẩn (bảng booking_plans chỉ cho khách đọc gói is_active).
create function public.admin_booking_plans(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return coalesce((select jsonb_agg(to_jsonb(p) order by p.sort_order) from public.booking_plans p), '[]'::jsonb);
end;
$$;
revoke execute on function public.admin_booking_plans(text) from public;
grant execute on function public.admin_booking_plans(text) to anon, authenticated;
