-- Dòng chữ chạy dưới menu: dùng đúng nội dung thiết kế gốc (document/xemtarot_final.html).
delete from public.announcements;
insert into public.announcements (text, href, sort_order) values
  ('AI Tarot 24/7 — Hỏi không giới hạn với gói 49k/tháng', '/ai-tarot', 1),
  ('Rút bài trải nghiệm 78 lá xòe vòng cung — Chạm & Lật ngay', '/boi-bai-tarot', 2),
  ('Tặng E-Voucher Healing 350k cho người thân — Giao qua Zalo tức thì', '/qua-tang', 3),
  ('Affiliate Reader: Lan toả link cá nhân, nhận 70% phí mỗi buổi xem', '/hop-tac', 4);
