-- Thêm role "user" (khách hàng) theo yêu cầu TechSpec 3.5.
-- Bảng staff → profiles: mọi tài khoản Supabase Auth đều có 1 profile với 1 role.
--   admin  : quản trị toàn quyền (/admin)
--   editor : nhập nội dung (/admin)
--   user   : khách hàng (/tai-khoan) — mặc định cho mọi tài khoản mới

alter table public.staff rename to profiles;
alter table public.profiles rename constraint staff_pkey to profiles_pkey;
alter table public.profiles rename constraint staff_user_id_fkey to profiles_user_id_fkey;
alter table public.profiles drop constraint staff_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin', 'editor', 'user'));
alter table public.profiles alter column role set default 'user';

alter policy "read own staff row" on public.profiles rename to "read own profile";

-- Thân hàm SQL lưu dạng text nên phải tạo lại sau khi đổi tên bảng.
create or replace function public.staff_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where user_id = (select auth.uid()) and role in ('admin', 'editor');
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where user_id = (select auth.uid()) and role in ('admin', 'editor'));
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where user_id = (select auth.uid()) and role = 'admin');
$$;

-- Tự tạo profile role "user" cho mọi tài khoản mới (tạo trên Dashboard, hoặc tự đăng ký sau này).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, role, display_name)
  values (new.id, 'user', coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)))
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Tài khoản đã tồn tại trước migration này (nếu có) cũng nhận profile "user".
insert into public.profiles (user_id, role, display_name)
select id, 'user', split_part(email, '@', 1) from auth.users
on conflict (user_id) do nothing;
