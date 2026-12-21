-- Đổi tên chủ đề "Tarot năm" sang năm 2027 (theo yêu cầu chỉnh sửa UI/UX).
update public.topics set full_name = 'Bài Tarot Năm 2027' where key = 'year';
