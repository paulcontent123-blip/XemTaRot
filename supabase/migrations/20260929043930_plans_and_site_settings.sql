-- Gói dịch vụ (giá, hạn mức AI) + cấu hình hiển thị của site.
-- Trang chủ, trang tài khoản đọc các con số từ đây thay vì viết cứng trong code.

-- ── Gói dịch vụ (TechSpec: Free · AI Premium 49k/tháng · VIP Reader 199k/buổi) ──
create table public.plans (
  slug            text primary key check (slug ~ '^[a-z0-9-]+$'),
  sort_order      smallint not null default 0,
  name            text not null,
  price           int not null default 0 check (price >= 0),          -- VNĐ
  original_price  int check (original_price is null or original_price >= 0),
  period          text check (period in ('month', 'year', 'session')), -- null = miễn phí / không định kỳ
  ai_daily_limit  int check (ai_daily_limit is null or ai_daily_limit >= 0), -- null = không giới hạn
  features        text[] not null default '{}',
  is_default      boolean not null default false,                     -- gói mặc định của tài khoản mới
  is_active       boolean not null default true
);

create unique index plans_one_default on public.plans (is_default) where is_default;

insert into public.plans (slug, sort_order, name, price, original_price, period, ai_daily_limit, features, is_default) values
  ('free', 1, 'Free', 0, null, null, 1,
   array['1 câu hỏi AI/ngày', 'Rút bài miễn phí', 'Lộ trình cơ bản'], true),
  ('ai-premium', 2, 'AI Premium', 49000, 99000, 'month', null,
   array['AI không giới hạn', 'Phân tích chuyên sâu', 'Lưu nhật ký PDF', 'Gợi ý chủ đề thông minh'], false),
  ('vip-reader', 3, 'VIP Reader', 199000, null, 'session', null,
   array['Xem bài 1-1 với Reader', '45 phút chuyên sâu', 'Không giới hạn câu hỏi', 'Ghi âm buổi xem bài'], false);

-- ── Cấu hình hiển thị (key → value) ───────────────────────────
create table public.site_settings (
  key         text primary key check (key ~ '^[a-z0-9_]+$'),
  value       text not null,
  description text,
  updated_at  timestamptz not null default now()
);

create trigger site_settings_updated_at before update on public.site_settings
  for each row execute function public.set_updated_at();

insert into public.site_settings (key, value, description) values
  ('monthly_views', '120K+', 'Số lượt xem/tháng hiển thị ở trang chủ. Để trống ('''') để ẩn.');

-- ── RLS: chỉ đọc công khai ────────────────────────────────────
alter table public.plans         enable row level security;
alter table public.site_settings enable row level security;

create policy "public read active" on public.plans         for select to anon, authenticated using (is_active);
create policy "public read"        on public.site_settings for select to anon, authenticated using (true);
