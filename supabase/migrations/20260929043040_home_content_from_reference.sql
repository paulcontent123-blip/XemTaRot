-- Nội dung trang chủ lấy nguyên văn từ thiết kế tham khảo (document/xemtarot_final.html):
-- chủ đề (8 thẻ, 3 thẻ VIP), Reader nổi bật, phản hồi khách hàng, quà tặng, đối tác, blog.

-- ── Chủ đề: tên đầy đủ trên thẻ + đánh dấu VIP ────────────────
alter table public.topics add column full_name text not null default '';
alter table public.topics add column is_premium boolean not null default false;

update public.topics set full_name = 'Tình Yêu & Hôn Nhân' where key = 'love';
update public.topics set full_name = 'Công Việc & Sự Nghiệp' where key = 'work';
update public.topics set full_name = 'Tài Chính & Tiền Bạc' where key = 'money';
update public.topics set full_name = 'Sức Khoẻ & Năng Lượng', name = 'Sức khoẻ',
  short_description = 'Sức khoẻ thể chất, tinh thần, cân bằng' where key = 'health';
update public.topics set full_name = 'Tổng Quan Ngày Hôm Nay' where key = 'general';

insert into public.topics (key, slug, sort_order, name, full_name, icon, short_description, h1, meta_title, meta_description, intro, advice, default_spread_slug, is_premium) values
  ('year', 'tarot-nam', 6, 'Tarot năm', 'Bài Tarot Năm 2027', '⭐', 'Tổng quan vận mệnh cả năm — tình, tài, nghiệp',
   'Bói bài Tarot năm', 'Bói bài Tarot năm — Dự báo tổng quan cả năm',
   'Trải bài Tarot năm: tổng quan vận mệnh cả năm về tình yêu, tài chính, sự nghiệp và những cột mốc cần lưu ý.',
   'Nghĩ về một năm sắp tới của bạn, chọn kiểu trải bài rồi rút lá để nhận thông điệp tổng quan.',
   'Hãy dùng thông điệp này như la bàn cho cả năm — xem lại sau mỗi quý để điều chỉnh kế hoạch.', '5-la', true),
  ('pastlife', 'tien-kiep', 7, 'Tiền kiếp', 'Tiền Kiếp & Nghiệp', '🌙', 'Khám phá ảnh hưởng từ quá khứ đến hiện tại',
   'Bói bài Tarot tiền kiếp', 'Bói bài Tarot tiền kiếp & nghiệp',
   'Rút bài Tarot tiền kiếp: khám phá những bài học, khuôn mẫu lặp lại và ảnh hưởng từ quá khứ đến cuộc sống hiện tại.',
   'Tập trung vào điều bạn cảm thấy cứ lặp đi lặp lại trong cuộc sống, rồi rút bài.',
   'Nhận ra khuôn mẫu cũ là bước đầu tiên để thay đổi — hãy nhẹ nhàng với chính mình.', '3-la', true),
  ('healing', 'healing', 8, 'Healing', 'Healing & Chữa Lành', '💫', 'Xử lý vết thương tâm lý, buông bỏ, tái tạo',
   'Tarot Healing chữa lành', 'Tarot Healing — Chữa lành cảm xúc',
   'Trải bài Tarot Healing: nhìn lại vết thương cảm xúc, học cách buông bỏ và tái tạo năng lượng tích cực.',
   'Hít thở sâu, cho phép bản thân cảm nhận điều đang làm bạn nặng lòng, rồi rút bài.',
   'Chữa lành cần thời gian — nếu cảm xúc quá nặng nề, hãy tìm đến người thân hoặc chuyên gia tâm lý.', '3-la', true);

-- ── Reader ────────────────────────────────────────────────────
create table public.readers (
  slug              text primary key check (slug ~ '^[a-z0-9-]+$'),
  sort_order        smallint not null default 0,
  icon              text not null default '🔮',
  name              text not null,
  experience_label  text not null,           -- "4 năm"
  specialties       text[] not null default '{}',
  energy            text,                    -- "Năng lượng số 7 · Chiêm tinh Scorpio"
  tagline           text,
  rating            numeric(2,1) not null default 5.0 check (rating between 0 and 5),
  stars             smallint not null default 5 check (stars between 0 and 5),
  review_count      int not null default 0 check (review_count >= 0),
  is_active         boolean not null default true,
  created_at        timestamptz not null default now()
);

create table public.reader_reviews (
  id          uuid primary key default gen_random_uuid(),
  reader_slug text not null references public.readers (slug) on update cascade on delete cascade,
  content     text not null,
  sort_order  smallint not null default 0
);

insert into public.readers (slug, sort_order, icon, name, experience_label, specialties, energy, tagline, rating, stars, review_count) values
  ('luna-nguyen', 1, '🌙', 'Luna Nguyễn', '4 năm', array['Tình yêu','Healing','Tiền kiếp'], 'Năng lượng số 7 · Chiêm tinh Scorpio', 'Chuyên gỡ rối mối quan hệ và người yêu cũ', 4.9, 5, 312),
  ('sakura-tran', 2, '🌸', 'Sakura Trần', '3 năm', array['Công việc','Sự nghiệp','Định hướng'], 'Năng lượng số 3 · Chiêm tinh Gemini', 'Chuyên định hướng sự nghiệp và chuyển ngành', 4.8, 5, 247),
  ('stella-le', 3, '⭐', 'Stella Lê', '5 năm', array['Dự báo năm','Tổng quan','Astrology'], 'Năng lượng số 1 · Chiêm tinh Leo', 'Chuyên dự báo tổng quan và bản đồ năm', 4.9, 5, 428),
  ('butterfly-mai', 4, '🦋', 'Butterfly Mai', '2 năm', array['Sức khoẻ','Chữa lành','Thiền định'], 'Năng lượng số 2 · Chiêm tinh Pisces', 'Chuyên Healing và chữa lành cảm xúc sâu', 4.7, 4, 118);

insert into public.reader_reviews (reader_slug, sort_order, content) values
  ('luna-nguyen', 1, 'Đọc rất chính xác tình trạng mình đang gặp phải, không cần mình kể nhiều mà bài vẫn nói đúng.'),
  ('luna-nguyen', 2, 'Luna giúp mình thấy rõ pattern tiêu cực mình đang lặp lại trong tình yêu.'),
  ('sakura-tran', 1, 'Giúp mình quyết định chuyển việc đúng thời điểm, bài nói rất hợp với cảm giác của mình.'),
  ('sakura-tran', 2, 'Sakura rất bình tĩnh và không phán xét, dễ chia sẻ hơn.'),
  ('stella-le', 1, 'Xem dự báo năm với Stella rất chi tiết và có hướng dẫn cụ thể từng quý.'),
  ('stella-le', 2, 'Bài nói về tài chính năm 2024 của mình đúng đến từng giai đoạn.'),
  ('butterfly-mai', 1, 'Buổi Healing với Butterfly giúp mình khóc và nhẹ lòng hơn rất nhiều.'),
  ('butterfly-mai', 2, 'Butterfly có năng lượng rất nhẹ nhàng và an toàn để chia sẻ.');

-- ── Phản hồi khách hàng ───────────────────────────────────────
create table public.testimonials (
  id          uuid primary key default gen_random_uuid(),
  sort_order  smallint not null default 0,
  stars       smallint not null default 5 check (stars between 1 and 5),
  content     text not null,
  author      text not null,     -- "Phương Anh, TP.HCM"
  topic_label text,              -- "Tình yêu · Gói Tiêu chuẩn"
  is_active   boolean not null default true
);

insert into public.testimonials (sort_order, stars, content, author, topic_label) values
  (1, 5, 'Reader Luna hiểu rõ tình huống của mình dù chưa kể nhiều. Những gì bài nói về mối quan hệ hiện tại rất đúng với cảm xúc bên trong mình.', 'Phương Anh, TP.HCM', 'Tình yêu · Gói Tiêu chuẩn'),
  (2, 5, 'Đang phân vân giữa 2 công việc, sau buổi xem với Stella mình đã rõ hơn rất nhiều. Không phải bài nói câu trả lời mà giúp mình hiểu mình muốn gì.', 'Minh Quân, Hà Nội', 'Công việc · Gói Tiêu chuẩn'),
  (3, 5, 'Gói Healing 90 phút với Butterfly thật sự rất khác. Mình đã khóc và cảm thấy nhẹ nhõm. Rất khuyến khích cho ai đang mang nhiều cảm xúc.', 'Thuý Linh, Đà Nẵng', 'Healing · Gói Healing');

-- ── Quà tặng ──────────────────────────────────────────────────
create table public.gift_packages (
  id          uuid primary key default gen_random_uuid(),
  sort_order  smallint not null default 0,
  icon        text not null,
  name        text not null,
  description text not null,
  price_label text not null,     -- "350.000đ"
  ribbon      text,              -- dải chéo góc thẻ: "TẶNG NGAY"
  is_active   boolean not null default true
);

insert into public.gift_packages (sort_order, icon, name, description, price_label, ribbon) values
  (1, '💝', 'Gift · Healing', 'Tặng người thân buổi xem bài chữa lành 90 phút. Kèm thiệp điện tử kèm lời nhắn cá nhân gửi qua Zalo.', '350.000đ', 'TẶNG NGAY'),
  (2, '🌸', 'Gift · Tiêu Chuẩn', 'Voucher 45 phút xem bài tất cả chủ đề. Phù hợp tặng sinh nhật, khích lệ bạn bè.', '199.000đ', 'PHỔ BIẾN'),
  (3, '👑', 'Gift · VIP Bundle', 'Gói 3 buổi xem bài. Người nhận tự chọn thời gian và Reader. Quà tặng ý nghĩa cho người yêu thương.', '499.000đ', 'SANG TRỌNG');

-- ── Đối tác (dải logo chạy) ───────────────────────────────────
create table public.partners (
  id         uuid primary key default gen_random_uuid(),
  sort_order smallint not null default 0,
  label      text not null,
  url        text,
  is_active  boolean not null default true
);

insert into public.partners (sort_order, label) values
  (1, '🃏 Rider-Waite Tarot'), (2, '🌙 Thoth Tarot'), (3, '🔮 Osho Zen Tarot'),
  (4, '✨ Cộng đồng Tarot VN'), (5, '🌟 VEA Media'), (6, '💫 The Wild Unknown');

-- ── Blog: danh mục + 4 bài trên trang chủ ────────────────────
insert into public.categories (slug, name, icon) values
  ('tinh-yeu', 'Tình yêu', '❤️'),
  ('cong-viec', 'Công việc', '💼'),
  ('kien-thuc', 'Kiến thức', '🌙'),
  ('tai-chinh', 'Tài chính', '💰')
on conflict (slug) do nothing;

-- Nội dung bài hiện chỉ là đoạn tóm tắt → trang bài tự noindex cho tới khi viết đủ nội dung.
insert into public.posts (slug, title, excerpt, content, category_slug, status, published_at) values
  ('10-la-bai-tarot-bao-hieu-tinh-yeu-dang-den-gan', '10 lá bài Tarot báo hiệu tình yêu đang đến gần',
   'Những lá bài nào thường xuất hiện khi năng lượng tình cảm đang tích cực và cách đọc chúng.',
   'Những lá bài nào thường xuất hiện khi năng lượng tình cảm đang tích cực và cách đọc chúng.', 'tinh-yeu', 'published', '2025-01-15 09:00+07'),
  ('tarot-cho-nguoi-dang-can-nhac-chuyen-viec', 'Tarot cho người đang cân nhắc chuyển việc',
   'The Chariot, Eight of Wands — đâu là dấu hiệu bạn đã sẵn sàng cho bước tiếp theo?',
   'The Chariot, Eight of Wands — đâu là dấu hiệu bạn đã sẵn sàng cho bước tiếp theo?', 'cong-viec', 'published', '2025-01-12 09:00+07'),
  ('major-arcana-giai-thich-22-la-bai-lon-cho-nguoi-moi', 'Major Arcana: Giải thích 22 lá bài lớn cho người mới',
   'Hướng dẫn đầy đủ ý nghĩa 22 lá Major Arcana và cách áp dụng trong cuộc sống hàng ngày.',
   'Hướng dẫn đầy đủ ý nghĩa 22 lá Major Arcana và cách áp dụng trong cuộc sống hàng ngày.', 'kien-thuc', 'published', '2025-01-08 09:00+07'),
  ('cach-dat-cau-hoi-dung-khi-xem-tarot-ve-tien-bac', 'Cách đặt câu hỏi đúng khi xem Tarot về tiền bạc',
   'Tarot không dự báo con số cụ thể nhưng cho thấy hướng đi. Đây là cách đặt câu hỏi hiệu quả nhất.',
   'Tarot không dự báo con số cụ thể nhưng cho thấy hướng đi. Đây là cách đặt câu hỏi hiệu quả nhất.', 'tai-chinh', 'published', '2025-01-05 09:00+07')
on conflict (slug) do nothing;

update public.posts set related_card_slugs = array['the-chariot', 'eight-of-wands'] where slug = 'tarot-cho-nguoi-dang-can-nhac-chuyen-viec';

-- ── RLS: chỉ đọc công khai ────────────────────────────────────
alter table public.readers        enable row level security;
alter table public.reader_reviews enable row level security;
alter table public.testimonials   enable row level security;
alter table public.gift_packages  enable row level security;
alter table public.partners       enable row level security;

create policy "public read active" on public.readers        for select to anon, authenticated using (is_active);
create policy "public read"        on public.reader_reviews for select to anon, authenticated using (true);
create policy "public read active" on public.testimonials   for select to anon, authenticated using (is_active);
create policy "public read active" on public.gift_packages  for select to anon, authenticated using (is_active);
create policy "public read active" on public.partners       for select to anon, authenticated using (is_active);
