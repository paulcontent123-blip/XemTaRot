-- Tài khoản quản trị (trang /admin).
-- Người dùng Supabase Auth chỉ có quyền quản trị khi có dòng trong bảng staff.
-- Ai tự đăng ký qua API (nếu chưa tắt sign-up) cũng không có quyền gì.

create table public.staff (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  role         text not null check (role in ('admin', 'editor')),
  display_name text,
  created_at   timestamptz not null default now()
);

alter table public.staff enable row level security;

-- Mỗi người chỉ đọc được dòng của chính mình. Thêm/sửa/xóa staff: làm bằng SQL (quyền postgres).
create policy "read own staff row" on public.staff for select to authenticated
  using (user_id = (select auth.uid()));

-- Helper cho RLS của các bảng khác. security definer để đọc staff mà không phụ thuộc policy của staff.
create function public.staff_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.staff where user_id = (select auth.uid());
$$;

create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = (select auth.uid()));
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = (select auth.uid()) and role = 'admin');
$$;

revoke execute on function public.staff_role(), public.is_staff(), public.is_admin() from public, anon;
grant execute on function public.staff_role(), public.is_staff(), public.is_admin() to authenticated;

-- Lead chứa thông tin cá nhân: chỉ admin được đọc.
create policy "admin read" on public.leads for select to authenticated using ((select public.is_admin()));
