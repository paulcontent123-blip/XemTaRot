-- Chuyển dữ liệu tham chiếu (bộ bài, chủ đề, kiểu trải bài) từ code vào database.
-- Sau migration này database là nguồn dữ liệu duy nhất; các ràng buộc check cứng được thay bằng khóa ngoại.

-- ── Bộ bài (suit) ─────────────────────────────────────────────
create table public.suits (
  key        text primary key check (key ~ '^[a-z]+$'),
  sort_order smallint not null unique,
  name_en    text not null,
  name_vi    text not null,
  element    text not null,
  theme      text not null   -- dùng trong thông điệp tổng hợp: "trọng tâm nằm ở {theme}"
);

insert into public.suits (key, sort_order, name_en, name_vi, element, theme) values
  ('wands',     1, 'Wands',     'Gậy',  'Lửa',  'hành động, đam mê và sự nghiệp'),
  ('cups',      2, 'Cups',      'Cốc',  'Nước', 'cảm xúc, tình yêu và các mối quan hệ'),
  ('swords',    3, 'Swords',    'Kiếm', 'Khí',  'suy nghĩ, mâu thuẫn và quyết định'),
  ('pentacles', 4, 'Pentacles', 'Tiền', 'Đất',  'tiền bạc, công việc và sức khỏe');

alter table public.cards drop constraint if exists cards_suit_check;
alter table public.cards
  add constraint cards_suit_fkey foreign key (suit) references public.suits (key) on update cascade;

-- ── Kiểu trải bài ─────────────────────────────────────────────
create table public.spreads (
  slug             text primary key check (slug ~ '^[a-z0-9-]+$'),
  sort_order       smallint not null unique,
  name             text not null,
  h1               text not null,
  meta_description text not null,
  description      text not null,
  layout           text not null default 'row' check (layout in ('row', 'grid')),
  grid_cols        smallint check (grid_cols between 1 and 10),
  grid_rows        smallint check (grid_rows between 1 and 10),
  is_default       boolean not null default false,
  check (layout = 'row' or (grid_cols is not null and grid_rows is not null))
);

create unique index spreads_one_default on public.spreads (is_default) where is_default;

create table public.spread_positions (
  spread_slug text not null references public.spreads (slug) on update cascade on delete cascade,
  position_no smallint not null check (position_no >= 1),
  name        text not null,
  meaning     text not null,
  grid_col    smallint check (grid_col >= 1),  -- chỉ dùng khi spreads.layout = 'grid'
  grid_row    smallint check (grid_row >= 1),
  crossing    boolean not null default false,  -- lá nằm ngang đè lên lá khác (Celtic Cross, lá 2)
  primary key (spread_slug, position_no)
);

insert into public.spreads (slug, sort_order, name, h1, meta_description, description, layout, grid_cols, grid_rows, is_default) values
  ('1-la', 1, '1 lá', 'Trải bài Tarot 1 lá',
   'Trải bài Tarot 1 lá: cách rút một lá để nhận thông điệp nhanh cho ngày hôm nay hoặc một câu hỏi đơn giản.',
   'Kiểu trải đơn giản nhất, phù hợp để nhận thông điệp trong ngày hoặc trả lời một câu hỏi ngắn.',
   'row', null, null, false),
  ('3-la', 2, '3 lá', 'Trải bài Tarot 3 lá: Quá khứ – Hiện tại – Tương lai',
   'Trải bài Tarot 3 lá Quá khứ – Hiện tại – Tương lai: ý nghĩa từng vị trí và cách đọc kết hợp các lá.',
   'Kiểu trải phổ biến nhất, cho thấy dòng chảy của sự việc từ quá khứ, hiện tại đến tương lai.',
   'row', null, null, true),
  ('5-la', 3, '5 lá', 'Trải bài Tarot 5 lá: Tổng quan tình huống',
   'Trải bài Tarot 5 lá: tình huống, thách thức, quá khứ, lời khuyên và kết quả — cách đọc chi tiết.',
   'Cho cái nhìn tổng quan về một tình huống kèm lời khuyên hành động cụ thể.',
   'row', null, null, false),
  ('celtic-cross', 4, 'Celtic Cross', 'Trải bài Celtic Cross 10 lá',
   'Trải bài Celtic Cross 10 lá: sơ đồ chuẩn, ý nghĩa 10 vị trí và cách đọc trải bài Tarot kinh điển nhất.',
   'Kiểu trải kinh điển và chi tiết nhất, phân tích tình huống từ nhiều góc độ.',
   'grid', 5, 4, false);

insert into public.spread_positions (spread_slug, position_no, name, meaning, grid_col, grid_row, crossing) values
  ('1-la', 1, 'Thông điệp', 'Thông điệp chính dành cho bạn lúc này', null, null, false),

  ('3-la', 1, 'Quá khứ', 'Những gì đã dẫn tới tình huống hiện tại', null, null, false),
  ('3-la', 2, 'Hiện tại', 'Năng lượng đang chi phối bạn lúc này', null, null, false),
  ('3-la', 3, 'Tương lai', 'Hướng đi có khả năng xảy ra nếu giữ nguyên hướng hiện tại', null, null, false),

  ('5-la', 1, 'Tình huống', 'Bản chất của vấn đề hiện tại', null, null, false),
  ('5-la', 2, 'Thách thức', 'Trở ngại bạn cần vượt qua', null, null, false),
  ('5-la', 3, 'Quá khứ', 'Nguyên nhân sâu xa từ quá khứ', null, null, false),
  ('5-la', 4, 'Lời khuyên', 'Cách hành động phù hợp nhất', null, null, false),
  ('5-la', 5, 'Kết quả', 'Kết quả có khả năng xảy ra', null, null, false),

  -- Bố cục chuẩn: chữ thập bên trái (lá 1–6), cột bên phải xếp từ dưới lên (lá 7–10).
  ('celtic-cross',  1, 'Tình huống hiện tại', 'Trọng tâm của vấn đề', 2, 2, false),
  ('celtic-cross',  2, 'Thách thức', 'Điều đang cản trở bạn', 2, 2, true),
  ('celtic-cross',  3, 'Gốc rễ', 'Nền tảng, nguyên nhân sâu xa', 2, 3, false),
  ('celtic-cross',  4, 'Quá khứ gần', 'Sự việc vừa qua', 1, 2, false),
  ('celtic-cross',  5, 'Mục tiêu', 'Điều bạn hướng tới hoặc có thể đạt được', 2, 1, false),
  ('celtic-cross',  6, 'Tương lai gần', 'Điều sắp xảy ra', 3, 2, false),
  ('celtic-cross',  7, 'Bản thân', 'Thái độ và vị thế của bạn', 5, 4, false),
  ('celtic-cross',  8, 'Môi trường', 'Ảnh hưởng từ người xung quanh', 5, 3, false),
  ('celtic-cross',  9, 'Hy vọng & nỗi sợ', 'Điều bạn mong đợi hoặc lo lắng', 5, 2, false),
  ('celtic-cross', 10, 'Kết quả', 'Kết quả có khả năng xảy ra', 5, 1, false);

-- ── Chủ đề ────────────────────────────────────────────────────
create table public.topics (
  key                 text primary key check (key ~ '^[a-z]+$'),    -- dùng trong card_meanings.topic
  slug                text not null unique check (slug ~ '^[a-z0-9-]+$'), -- dùng trong URL /boi-bai-tarot/[slug]
  sort_order          smallint not null unique,
  name                text not null,
  h1                  text not null,
  meta_title          text not null,
  meta_description    text not null,
  intro               text not null,
  advice              text not null,   -- câu kết của thông điệp tổng hợp
  default_spread_slug text not null references public.spreads (slug) on update cascade,
  is_default          boolean not null default false
);

create unique index topics_one_default on public.topics (is_default) where is_default;

insert into public.topics (key, slug, sort_order, name, h1, meta_title, meta_description, intro, advice, default_spread_slug, is_default) values
  ('love', 'tinh-yeu', 1, 'Tình yêu', 'Bói bài Tarot tình yêu', 'Bói bài Tarot tình yêu miễn phí',
   'Rút bài Tarot tình yêu miễn phí: xem năng lượng mối quan hệ, cảm xúc của người ấy và hướng đi cho chuyện tình cảm của bạn.',
   'Tập trung vào mối quan hệ hoặc người bạn đang nghĩ tới, chọn kiểu trải bài rồi rút lá để nhận thông điệp về chuyện tình cảm.',
   'Hãy lắng nghe cảm xúc thật của mình và trò chuyện thẳng thắn với người ấy.', '3-la', false),
  ('work', 'cong-viec', 2, 'Công việc', 'Bói bài Tarot công việc', 'Bói bài Tarot công việc, sự nghiệp',
   'Rút bài Tarot công việc miễn phí: định hướng sự nghiệp, cơ hội thăng tiến, chuyển việc và các thử thách sắp tới.',
   'Nghĩ về công việc hiện tại hoặc quyết định nghề nghiệp bạn đang cân nhắc, sau đó rút bài.',
   'Hãy xác định bước hành động nhỏ nhất bạn có thể làm ngay trong tuần này.', '3-la', false),
  ('money', 'tai-chinh', 3, 'Tài chính', 'Bói bài Tarot tài chính', 'Bói bài Tarot tài chính, tiền bạc',
   'Rút bài Tarot tài chính miễn phí: xem dòng tiền, vận may tài lộc và lời khuyên quản lý tiền bạc.',
   'Tập trung vào tình hình tiền bạc hoặc một quyết định tài chính cụ thể rồi rút bài.',
   'Tarot chỉ mang tính tham khảo — hãy cân nhắc kỹ và tham vấn chuyên gia trước quyết định tài chính lớn.', '3-la', false),
  ('health', 'suc-khoe', 4, 'Sức khỏe', 'Bói bài Tarot sức khỏe', 'Bói bài Tarot sức khỏe và năng lượng',
   'Rút bài Tarot sức khỏe miễn phí: nhìn lại năng lượng thể chất, tinh thần và sự cân bằng trong cuộc sống.',
   'Hướng sự chú ý vào cơ thể và tâm trí của bạn lúc này rồi rút bài.',
   'Tarot không thay thế chẩn đoán y khoa — nếu có vấn đề sức khỏe, hãy gặp bác sĩ.', '3-la', false),
  ('general', 'hom-nay', 5, 'Hôm nay', 'Bói bài Tarot hôm nay', 'Bói bài Tarot hôm nay — Thông điệp trong ngày',
   'Rút một lá Tarot mỗi ngày để nhận thông điệp, năng lượng, cơ hội và thử thách trong ngày hôm nay.',
   'Hít thở sâu, nghĩ về ngày hôm nay của bạn và rút bài để nhận thông điệp.',
   'Hãy mang thông điệp này theo bạn và quan sát xem nó xuất hiện thế nào trong ngày.', '1-la', true);

-- ── Thay check cứng bằng khóa ngoại ───────────────────────────
alter table public.card_meanings drop constraint if exists card_meanings_topic_check;
alter table public.card_meanings
  add constraint card_meanings_topic_fkey foreign key (topic) references public.topics (key) on update cascade;

alter table public.readings drop constraint if exists readings_spread_check;
alter table public.readings drop constraint if exists readings_topic_check;
alter table public.readings
  add constraint readings_spread_fkey foreign key (spread) references public.spreads (slug) on update cascade,
  add constraint readings_topic_fkey foreign key (topic) references public.topics (slug) on update cascade;

-- ── RLS: dữ liệu tham chiếu chỉ cho đọc công khai ─────────────
alter table public.suits            enable row level security;
alter table public.spreads          enable row level security;
alter table public.spread_positions enable row level security;
alter table public.topics           enable row level security;

create policy "public read" on public.suits            for select to anon, authenticated using (true);
create policy "public read" on public.spreads          for select to anon, authenticated using (true);
create policy "public read" on public.spread_positions for select to anon, authenticated using (true);
create policy "public read" on public.topics           for select to anon, authenticated using (true);
