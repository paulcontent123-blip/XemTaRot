-- Cài đặt hệ thống trong trang admin: cấu hình hiển thị/đặt lịch và các gói đặt lịch (chỉ admin ghi).

create function public.admin_setting_set(p_token text, p_key text, p_value text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  update public.site_settings set value = coalesce(p_value, '') where key = p_key;
  if not found then raise exception 'unknown setting' using errcode = '22023'; end if;
end;
$$;

create function public.admin_booking_plan_update(
  p_token text, p_slug text, p_name text, p_time_label text, p_price int, p_original_price int,
  p_is_hot boolean, p_features text[], p_is_active boolean
) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  update public.booking_plans set
    name = btrim(p_name), time_label = btrim(p_time_label), price = p_price, original_price = p_original_price,
    is_hot = p_is_hot, features = p_features, is_active = p_is_active
  where slug = p_slug;
end;
$$;

revoke execute on function public.admin_setting_set(text, text, text), public.admin_booking_plan_update(text, text, text, text, int, int, boolean, text[], boolean) from public;
grant execute on function public.admin_setting_set(text, text, text), public.admin_booking_plan_update(text, text, text, text, int, int, boolean, text[], boolean) to anon, authenticated;
