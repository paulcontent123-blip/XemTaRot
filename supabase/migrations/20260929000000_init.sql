-- XemTarot — schema cho web SEO.
-- Nguyên tắc RLS: web dùng publishable (anon) key nên
--   * bảng nội dung: chỉ cho ĐỌC công khai; sửa nội dung qua Supabase Dashboard (hoặc service role).
--   * readings / leads: chỉ cho THÊM (có giới hạn kích thước), không cho sửa/xóa; leads không cho đọc.

-- ── Lá bài ────────────────────────────────────────────────────
create table public.cards (
  slug              text primary key check (slug ~ '^[a-z0-9-]+$'),
  sort_order        smallint not null unique,
  arcana            text not null check (arcana in ('major', 'minor')),
  suit              text check (suit in ('wands', 'cups', 'swords', 'pentacles')),
  number            smallint not null,
  name_en           text not null,
  name_vi           text not null,
  keywords_upright  text[] not null default '{}',
  keywords_reversed text[] not null default '{}',
  image_url         text,
  summary           text,              -- đoạn mở đầu / meta description của trang lá bài
  updated_at        timestamptz not null default now(),
  check ((arcana = 'major' and suit is null and number between 0 and 21)
      or (arcana = 'minor' and suit is not null and number between 1 and 14))
);

create table public.card_meanings (
  card_slug   text not null references public.cards (slug) on update cascade on delete cascade,
  topic       text not null check (topic in ('general', 'love', 'work', 'money', 'health')),
  orientation text not null check (orientation in ('upright', 'reversed')),
  content     text not null check (length(content) > 0),
  updated_at  timestamptz not null default now(),
  primary key (card_slug, topic, orientation)
);

-- ── Blog ──────────────────────────────────────────────────────
create table public.categories (
  slug        text primary key check (slug ~ '^[a-z0-9-]+$'),
  name        text not null,
  description text
);

create table public.posts (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title              text not null,
  excerpt            text,
  content            text not null default '',   -- Markdown
  cover_url          text,
  category_slug      text references public.categories (slug) on update cascade on delete set null,
  related_card_slugs text[] not null default '{}',
  meta_title         text,
  meta_description   text,
  status             text not null default 'draft' check (status in ('draft', 'published')),
  published_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (status = 'draft' or published_at is not null)
);

create index posts_published_idx on public.posts (published_at desc) where status = 'published';
create index posts_category_idx on public.posts (category_slug);
create index posts_related_cards_idx on public.posts using gin (related_card_slugs);

-- ── Kết quả rút bài được chia sẻ ──────────────────────────────
create table public.readings (
  id         text primary key check (id ~ '^[A-Za-z0-9]{10}$'),
  spread     text not null check (spread in ('1-la', '3-la', '5-la', 'celtic-cross')),
  topic      text not null check (topic in ('tinh-yeu', 'cong-viec', 'tai-chinh', 'suc-khoe', 'hom-nay')),
  cards      jsonb not null check (jsonb_typeof(cards) = 'array' and jsonb_array_length(cards) between 1 and 10),
  created_at timestamptz not null default now()
);

-- ── Form liên hệ / thu lead ───────────────────────────────────
create table public.leads (
  id         uuid primary key default gen_random_uuid(),
  type       text not null check (type in ('contact', 'b2b', 'reader', 'booking')),
  payload    jsonb not null check (pg_column_size(payload) < 8192),
  created_at timestamptz not null default now()
);

-- ── updated_at tự động ────────────────────────────────────────
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger cards_updated_at before update on public.cards for each row execute function public.set_updated_at();
create trigger card_meanings_updated_at before update on public.card_meanings for each row execute function public.set_updated_at();
create trigger posts_updated_at before update on public.posts for each row execute function public.set_updated_at();

-- ── RLS ───────────────────────────────────────────────────────
alter table public.cards         enable row level security;
alter table public.card_meanings enable row level security;
alter table public.categories    enable row level security;
alter table public.posts         enable row level security;
alter table public.readings      enable row level security;
alter table public.leads         enable row level security;

create policy "public read" on public.cards         for select to anon, authenticated using (true);
create policy "public read" on public.card_meanings for select to anon, authenticated using (true);
create policy "public read" on public.categories    for select to anon, authenticated using (true);
create policy "public read published" on public.posts for select to anon, authenticated
  using (status = 'published' and published_at <= now());

create policy "public read"   on public.readings for select to anon, authenticated using (true);
create policy "public insert" on public.readings for insert to anon, authenticated with check (true);

create policy "public insert" on public.leads for insert to anon, authenticated with check (true);
