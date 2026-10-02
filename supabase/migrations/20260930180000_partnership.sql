-- Trang "Hợp tác" (TechSpec 3.1 + 3.2 + admin Affiliate): 4 thẻ hợp tác, Hội đồng Cố vấn, khóa học Academy, banner quảng cáo,
-- form ứng tuyển Reader / báo giá B2B / đăng ký CTV / đặt banner / đăng ký khóa học (lưu vào bảng leads), link affiliate riêng cho Reader.
-- Nội dung hiển thị nằm hết trong database (ảnh đại diện + ảnh khóa học lưu trên Cloudinary, thư mục xemtarot/partners).

-- ══ Lead: thêm loại form mới ═══════════════════════════════════════════════
alter table public.leads drop constraint leads_type_check;
alter table public.leads add constraint leads_type_check check (type in ('contact', 'b2b', 'reader', 'booking', 'affiliate', 'banner', 'academy'));

-- ══ Nội dung trang ═════════════════════════════════════════════════════════
create table public.partnership_hubs (
  key          text primary key check (key in ('reader', 'academy', 'b2b', 'affiliate')),   -- quyết định nút bấm làm gì
  sort_order   smallint not null default 0,
  icon         text not null,
  title        text not null,
  description  text not null,
  features     text[] not null default '{}',
  button_label text not null,
  is_active    boolean not null default true
);

create table public.advisors (
  id          uuid primary key default gen_random_uuid(),
  sort_order  smallint not null default 0,
  icon        text not null default '🔮',                       -- hiện khi chưa có ảnh
  name        text not null check (length(name) between 2 and 60),
  role_title  text not null check (length(role_title) <= 80),   -- "Trưởng ban Sát hạch"
  years       int  not null default 0 check (years between 0 and 80),
  specialties text not null default '' check (length(specialties) <= 200),
  cert        text not null default '' check (length(cert) <= 80),
  photo_url   text,                                             -- Cloudinary (xemtarot/partners/…)
  color_from  text not null default '#6B4F8E' check (color_from ~ '^#[0-9a-fA-F]{6}$'),
  color_to    text not null default '#9B6FBE' check (color_to ~ '^#[0-9a-fA-F]{6}$'),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.council_stats (
  id         uuid primary key default gen_random_uuid(),
  sort_order smallint not null default 0,
  value      text not null check (length(value) between 1 and 20),
  label      text not null check (length(label) between 1 and 60)
);

create table public.academy_courses (
  id          uuid primary key default gen_random_uuid(),
  sort_order  smallint not null default 0,
  icon        text not null default '🌱',
  name        text not null check (length(name) between 2 and 80),
  description text not null check (length(description) <= 400),
  price       int  not null default 0 check (price >= 0),        -- 0 = miễn phí
  teacher     text not null check (length(teacher) between 2 and 60),
  cover_url   text,                                              -- Cloudinary (xemtarot/partners/…)
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

alter table public.partnership_hubs enable row level security;
alter table public.advisors         enable row level security;
alter table public.council_stats    enable row level security;
alter table public.academy_courses  enable row level security;
create policy "public read active" on public.partnership_hubs for select to anon, authenticated using (is_active);
create policy "public read active" on public.advisors         for select to anon, authenticated using (is_active);
create policy "public read"        on public.council_stats    for select to anon, authenticated using (true);
create policy "public read active" on public.academy_courses  for select to anon, authenticated using (is_active);

insert into public.site_settings (key, value, description) values
  ('banner_slot_headline', 'Quảng cáo banner — 120.000 lượt xem/tháng', 'Trang Hợp tác: dòng tiêu đề của khung quảng cáo banner.'),
  ('banner_slot_text', 'Slot quảng cáo có sẵn · Liên hệ để biết bảng giá và các vị trí còn trống', 'Trang Hợp tác: dòng mô tả của khung quảng cáo banner.'),
  ('reader_revenue_percent', '70', 'Phần trăm phí buổi xem bài Reader nhận được (hoa hồng affiliate, chia 70/30).');

-- ── Dữ liệu mẫu (theo thiết kế gốc xemtarot_final.html) ───────────────────
insert into public.partnership_hubs (key, sort_order, icon, title, description, features, button_label) values
  ('reader', 1, '🧑‍🎤', 'Tuyển Dụng Reader',
   'Bạn là Reader Tarot tự do? Gia nhập đội ngũ 48+ Reader của chúng tôi. Nộp hồ sơ, tham gia "Phỏng vấn năng lượng" và nhận 70% phí mỗi buổi xem bài qua nền tảng.',
   array['Nhận 70% phí mỗi buổi xem', 'Link affiliate cá nhân xemtarot.com.vn/ten-reader', 'Hỗ trợ kỹ thuật và marketing', 'Cộng đồng Reader hỗ trợ nhau'], 'Nộp đơn ứng tuyển →'),
  ('academy', 2, '🎓', 'XemTarot Academy',
   'Tận dụng 120K lượt truy cập/tháng để bán khóa học Tarot. Reader hàng đầu của nền tảng đứng lớp. Doanh thu khóa học là nguồn dòng tiền ổn định.',
   array['Khóa học từ cơ bản đến chuyên sâu', 'Ebook & Workshop tâm linh', 'Reader dạy và chia sẻ doanh thu', 'Cộng đồng học viên'], 'Xem các khóa học →'),
  ('b2b', 3, '🏢', 'Dịch Vụ Sự Kiện B2B',
   'Thuê Reader Tarot về sự kiện doanh nghiệp: Valentine, Halloween, khai trương, team building. 3-5 Reader phục vụ khách check-in, tạo điểm nhấn viral cho nhãn hàng.',
   array['Combo 3-5 Reader theo giờ', 'Setup bàn xem bài phong cách', 'Phù hợp: Cafe, Local Brand, Vincom...', 'Báo giá trong 2 giờ làm việc'], 'Yêu cầu báo giá →'),
  ('affiliate', 4, '📢', 'Affiliate & Referral',
   'Biến Reader và TikToker phong cách Mystic thành cộng tác viên. Mỗi Reader có link định danh riêng — làm clip TikTok gắn link, khách đặt lịch, nhận 70% phí.',
   array['Link riêng: xemtarot.com.vn/luna', 'Dashboard doanh thu real-time', 'Thanh toán hàng tuần', 'Training marketing content'], 'Đăng ký CTV →');

insert into public.advisors (sort_order, icon, name, role_title, years, specialties, cert, color_from, color_to) values
  (1, '🌙', 'Luna Nguyễn', 'Trưởng ban Sát hạch', 8, 'Tình cảm · Thần số học · Rider-Waite', 'Certified Master Reader', '#6B4F8E', '#9B6FBE'),
  (2, '⭐', 'Stella Trần', 'Phó ban Chuyên môn', 6, 'Định hướng nghề · Healing · Thoth Tarot', 'Certified Healing Reader', '#2D5A8E', '#4A8FBE'),
  (3, '🔮', 'Mystara', 'Giám khảo Năng lượng', 5, 'Chiêm tinh · Cung hoàng đạo · Celtic', 'Certified Astro Reader', '#8E2D5A', '#BE4A7A');

insert into public.council_stats (sort_order, value, label) values
  (1, '3 Vòng', 'Sát hạch năng lượng'), (2, '48+', 'Reader được chứng nhận'), (3, '100%', 'Có chứng chỉ nội bộ');

insert into public.academy_courses (sort_order, icon, name, description, price, teacher) values
  (1, '🌱', 'Tarot Nhập Môn', '78 lá bài, ý nghĩa cơ bản, trải bài Celtic Cross. Dành cho người mới bắt đầu hoàn toàn.', 0, 'Stella Lê'),
  (2, '🌿', 'Tarot Trung Cấp', 'Đọc bài chuyên sâu, kết hợp chiêm tinh, đọc bài cho người khác một cách đạo đức.', 499000, 'Luna Nguyễn'),
  (3, '🌳', 'Tarot Chuyên Sâu & Reader', 'Xây dựng phong cách đọc riêng, kỹ năng tư vấn, đạo đức nghề và cách mở dịch vụ cá nhân.', 1200000, 'Sakura Trần');

-- ══ Quản trị nội dung (chỉ admin) ══════════════════════════════════════════

create function public.admin_advisor_list(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return coalesce((select jsonb_agg(to_jsonb(a) order by a.sort_order, a.created_at) from public.advisors a), '[]'::jsonb);
end;
$$;

/** Thêm (p_id null) hoặc sửa thành viên Hội đồng. Trả về { ok } hoặc { error: 'invalid' }. */
create function public.admin_advisor_save(
  p_token text, p_id uuid, p_sort int, p_icon text, p_name text, p_role text, p_years int, p_specialties text, p_cert text,
  p_photo text, p_from text, p_to text, p_active boolean
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  if length(btrim(coalesce(p_name, ''))) not between 2 and 60 or coalesce(p_from, '') !~ '^#[0-9a-fA-F]{6}$' or coalesce(p_to, '') !~ '^#[0-9a-fA-F]{6}$'
     or p_years not between 0 and 80 then
    return jsonb_build_object('error', 'invalid');
  end if;
  if p_id is null then
    insert into public.advisors (sort_order, icon, name, role_title, years, specialties, cert, photo_url, color_from, color_to, is_active)
    values (p_sort, coalesce(nullif(btrim(p_icon), ''), '🔮'), btrim(p_name), btrim(coalesce(p_role, '')), p_years, btrim(coalesce(p_specialties, '')), btrim(coalesce(p_cert, '')),
            nullif(btrim(coalesce(p_photo, '')), ''), p_from, p_to, p_active);
  else
    update public.advisors set sort_order = p_sort, icon = coalesce(nullif(btrim(p_icon), ''), '🔮'), name = btrim(p_name), role_title = btrim(coalesce(p_role, '')), years = p_years,
      specialties = btrim(coalesce(p_specialties, '')), cert = btrim(coalesce(p_cert, '')), photo_url = nullif(btrim(coalesce(p_photo, '')), ''),
      color_from = p_from, color_to = p_to, is_active = p_active where id = p_id;
    if not found then return jsonb_build_object('error', 'invalid'); end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.admin_advisor_delete(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  delete from public.advisors where id = p_id;
end;
$$;

create function public.admin_council_stat_save(p_token text, p_id uuid, p_value text, p_label text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  if length(btrim(coalesce(p_value, ''))) not between 1 and 20 or length(btrim(coalesce(p_label, ''))) not between 1 and 60 then return jsonb_build_object('error', 'invalid'); end if;
  update public.council_stats set value = btrim(p_value), label = btrim(p_label) where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.admin_course_list(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return coalesce((select jsonb_agg(to_jsonb(c) order by c.sort_order, c.created_at) from public.academy_courses c), '[]'::jsonb);
end;
$$;

create function public.admin_course_save(
  p_token text, p_id uuid, p_sort int, p_icon text, p_name text, p_desc text, p_price int, p_teacher text, p_cover text, p_active boolean
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  if length(btrim(coalesce(p_name, ''))) not between 2 and 80 or length(btrim(coalesce(p_teacher, ''))) not between 2 and 60
     or length(coalesce(p_desc, '')) > 400 or p_price < 0 or p_price > 100000000 then
    return jsonb_build_object('error', 'invalid');
  end if;
  if p_id is null then
    insert into public.academy_courses (sort_order, icon, name, description, price, teacher, cover_url, is_active)
    values (p_sort, coalesce(nullif(btrim(p_icon), ''), '🌱'), btrim(p_name), btrim(coalesce(p_desc, '')), p_price, btrim(p_teacher), nullif(btrim(coalesce(p_cover, '')), ''), p_active);
  else
    update public.academy_courses set sort_order = p_sort, icon = coalesce(nullif(btrim(p_icon), ''), '🌱'), name = btrim(p_name), description = btrim(coalesce(p_desc, '')),
      price = p_price, teacher = btrim(p_teacher), cover_url = nullif(btrim(coalesce(p_cover, '')), ''), is_active = p_active where id = p_id;
    if not found then return jsonb_build_object('error', 'invalid'); end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.admin_course_delete(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  delete from public.academy_courses where id = p_id;
end;
$$;

-- ══ Affiliate: link riêng của Reader ═══════════════════════════════════════
-- Link xemtarot.com.vn/<slug-reader> → ghi 1 lượt click rồi chuyển tới trang đặt lịch với Reader đó (kèm ?ref=<slug> để gắn lịch đặt với link).
create table public.affiliate_clicks (
  id          uuid primary key default gen_random_uuid(),
  reader_slug text not null references public.readers (slug) on update cascade on delete cascade,
  created_at  timestamptz not null default now()
);
create index affiliate_clicks_reader_idx on public.affiliate_clicks (reader_slug, created_at desc);
alter table public.affiliate_clicks enable row level security;

alter table public.bookings add column ref_slug text references public.readers (slug) on update cascade on delete set null;  -- lịch đặt đến từ link affiliate của Reader này
create index bookings_ref_idx on public.bookings (ref_slug) where ref_slug is not null;

/** Ghi một click vào link affiliate. Trả về true nếu có Reader đang hoạt động với slug này. */
create function public.app_affiliate_click(p_slug text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if coalesce(p_slug, '') !~ '^[a-z0-9-]{2,60}$' or not exists (select 1 from public.readers where slug = p_slug and is_active) then return false; end if;
  insert into public.affiliate_clicks (reader_slug) values (p_slug);
  return true;
end;
$$;

/** Gắn lịch đặt vừa tạo (trong 10 phút, chưa có ref) với link affiliate. Bỏ qua nếu Reader không tồn tại. */
create function public.app_booking_set_ref(p_booking uuid, p_ref text) returns void
language sql volatile security definer set search_path = '' as $$
  update public.bookings set ref_slug = p_ref
  where id = p_booking and ref_slug is null and created_at > now() - interval '10 minutes'
    and exists (select 1 from public.readers where slug = p_ref);
$$;

/**
 * Thống kê Affiliate 30 ngày gần nhất (admin): click, lịch đặt qua link, tỷ lệ chuyển đổi, hoa hồng tạm tính
 * (phần trăm × giá gói của lịch đã xác nhận/hoàn tất), lịch đang chờ và top link theo hoa hồng.
 */
create function public.admin_affiliate_stats(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_pct    numeric := coalesce((select nullif(value, '')::numeric from public.site_settings where key = 'reader_revenue_percent'), 70);
  v_since  timestamptz := now() - interval '30 days';
  v_clicks bigint;
  v_book   bigint;
begin
  perform public._require_admin(p_token);
  select count(*) into v_clicks from public.affiliate_clicks where created_at >= v_since;
  select count(*) into v_book from public.bookings where ref_slug is not null and created_at >= v_since and status <> 'cancelled';
  return jsonb_build_object(
    'percent', v_pct, 'clicks', v_clicks, 'bookings', v_book,
    'conversion', case when v_clicks > 0 then round(v_book::numeric * 100 / v_clicks, 1) else 0 end,
    'commission', (select coalesce(sum(amount), 0) * v_pct / 100 from public.bookings where ref_slug is not null and created_at >= v_since and status in ('confirmed', 'done')),
    'pending', (select count(*) from public.bookings where ref_slug is not null and status = 'pending'),
    'top', coalesce((
      select jsonb_agg(t order by t.commission desc, t.clicks desc) from (
        select r.slug, r.name,
               (select count(*) from public.affiliate_clicks c where c.reader_slug = r.slug and c.created_at >= v_since) as clicks,
               (select count(*) from public.bookings b where b.ref_slug = r.slug and b.created_at >= v_since and b.status <> 'cancelled') as bookings,
               (select coalesce(sum(b.amount), 0) * v_pct / 100 from public.bookings b where b.ref_slug = r.slug and b.created_at >= v_since and b.status in ('confirmed', 'done')) as commission
        from public.readers r where r.is_active order by 5 desc, 3 desc limit 10
      ) t), '[]'::jsonb)
  );
end;
$$;

-- ── Quyền gọi hàm ─────────────────────────────────────────────────────────
revoke execute on function
  public.admin_advisor_list(text), public.admin_advisor_save(text, uuid, int, text, text, text, int, text, text, text, text, text, boolean),
  public.admin_advisor_delete(text, uuid), public.admin_council_stat_save(text, uuid, text, text),
  public.admin_course_list(text), public.admin_course_save(text, uuid, int, text, text, text, int, text, text, boolean), public.admin_course_delete(text, uuid),
  public.app_affiliate_click(text), public.app_booking_set_ref(uuid, text), public.admin_affiliate_stats(text) from public;
grant execute on function
  public.admin_advisor_list(text), public.admin_advisor_save(text, uuid, int, text, text, text, int, text, text, text, text, text, boolean),
  public.admin_advisor_delete(text, uuid), public.admin_council_stat_save(text, uuid, text, text),
  public.admin_course_list(text), public.admin_course_save(text, uuid, int, text, text, text, int, text, text, boolean), public.admin_course_delete(text, uuid),
  public.app_affiliate_click(text), public.app_booking_set_ref(uuid, text), public.admin_affiliate_stats(text) to anon, authenticated;
