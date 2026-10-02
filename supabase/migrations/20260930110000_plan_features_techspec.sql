-- Quyền lợi hiển thị của gói theo TechSpec: chỉ ghi những gì hệ thống thật sự làm được.
-- Bỏ "Lộ trình cơ bản", "Phân tích chuyên sâu", "Gợi ý chủ đề thông minh" (chưa có tính năng); PDF nhật ký có ở mọi gói (TechSpec 3.3).
update public.plans set features = array['1 câu hỏi AI mỗi ngày', 'Rút bài Tarot miễn phí (cần tài khoản)', 'Xuất Nhật ký Năng lượng PDF', 'Lưu lịch sử xem bài']
  where slug = 'free';
update public.plans set features = array['AI Tarot không giới hạn câu hỏi', 'Toàn bộ quyền lợi gói Free']
  where slug = 'ai-premium';
