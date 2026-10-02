-- Sửa: khách chưa có cookie ẩn danh (lần đầu vào trang) vẫn phải thấy hạn mức của gói mặc định, không phải "không giới hạn".
create or replace function public._ai_subject(p_token text, p_anon text, out o_subject text, out o_user uuid, out o_limit int, out o_plan text, out o_unlimited boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_sess jsonb := public.app_session(p_token);
begin
  if v_sess is not null then
    o_user := (v_sess ->> 'id')::uuid;
    o_subject := 'u:' || (v_sess ->> 'id');
    select u.plan_slug into o_plan from public.users u where u.id = o_user;
    if (v_sess ->> 'role') in ('admin', 'editor') then
      o_limit := null;
    else
      select pl.ai_daily_limit into o_limit from public.plans pl where pl.slug = o_plan;
    end if;
  else
    if p_anon ~ '^[a-f0-9]{24,64}$' then
      o_subject := 'a:' || p_anon;
    end if;
    -- Khách: luôn áp hạn mức của gói mặc định (kể cả khi chưa có cookie → o_subject null, chỉ dùng để hiển thị).
    select pl.slug, pl.ai_daily_limit into o_plan, o_limit from public.plans pl where pl.is_default limit 1;
  end if;
  o_unlimited := o_limit is null;
end;
$$;
