-- Lịch sử xem bài của tài khoản: kết quả rút bài của người đã đăng nhập được lưu kèm user_id.
alter table public.readings add column user_id uuid references public.users (id) on delete set null;
create index readings_user_idx on public.readings (user_id, created_at desc) where user_id is not null;

/** Lưu một lần rút bài cho người đang đăng nhập (id do ứng dụng sinh). Trả về false nếu token không hợp lệ. */
create function public.app_save_reading(p_token text, p_id text, p_spread text, p_topic text, p_cards jsonb) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user uuid := (public.app_session(p_token) ->> 'id')::uuid;
begin
  if v_user is null then return false; end if;
  insert into public.readings (id, spread, topic, cards, user_id) values (p_id, p_spread, p_topic, p_cards, v_user);
  return true;
end;
$$;

/** Lịch sử xem bài của người đang đăng nhập (mới nhất trước). */
create function public.app_my_readings(p_token text, p_limit int) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb)
  from (
    select id, spread, topic, cards, created_at from public.readings
    where user_id = (public.app_session(p_token) ->> 'id')::uuid
    order by created_at desc limit least(greatest(p_limit, 1), 100)
  ) r;
$$;

revoke execute on function public.app_save_reading(text, text, text, text, jsonb), public.app_my_readings(text, int) from public;
grant execute on function public.app_save_reading(text, text, text, text, jsonb), public.app_my_readings(text, int) to anon, authenticated;
