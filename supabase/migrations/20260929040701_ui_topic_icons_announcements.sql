-- Dữ liệu phục vụ giao diện theo thiết kế tham khảo (document/xemtarot_final.html).

-- Icon + mô tả ngắn cho thẻ chủ đề (topic grid) và menu thả xuống.
alter table public.topics add column icon text not null default '🔮';
alter table public.topics add column short_description text not null default '';

update public.topics set icon = '❤️', short_description = 'Cảm xúc, mối quan hệ, tương lai tình duyên' where key = 'love';
update public.topics set icon = '💼', short_description = 'Định hướng nghề nghiệp, thăng tiến, thay đổi' where key = 'work';
update public.topics set icon = '💰', short_description = 'Dòng tiền, đầu tư, vận may tài lộc' where key = 'money';
update public.topics set icon = '🌿', short_description = 'Sức khỏe thể chất, tinh thần, cân bằng' where key = 'health';
update public.topics set icon = '🔮', short_description = 'Năng lượng, cơ hội và thách thức trong ngày' where key = 'general';

-- Icon cho danh mục blog (menu thả xuống Blog).
alter table public.categories add column icon text not null default '✨';

-- Dòng chữ chạy (ticker) dưới thanh menu.
create table public.announcements (
  id         uuid primary key default gen_random_uuid(),
  text       text not null check (length(text) between 1 and 200),
  href       text check (href is null or href ~ '^/'),   -- link nội bộ (tùy chọn)
  sort_order smallint not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.announcements enable row level security;
create policy "public read active" on public.announcements for select to anon, authenticated using (is_active);

insert into public.announcements (text, href, sort_order) values
  ('Rút bài Tarot miễn phí theo chủ đề tình yêu, công việc, tài chính', '/boi-bai-tarot', 1),
  ('Tra cứu ý nghĩa đầy đủ 78 lá bài Tarot', '/y-nghia-la-bai', 2),
  ('Trải bài Celtic Cross 10 lá — kiểu trải kinh điển nhất', '/trai-bai/celtic-cross', 3),
  ('Thông điệp Tarot mỗi ngày — rút 1 lá cho hôm nay', '/boi-bai-tarot/hom-nay', 4);
