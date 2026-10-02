-- Nhãn kiểu trải bài trên trang "Xem Bài Free" theo thiết kế gốc + tên vị trí lá + tên chủ đề "Ngày hôm nay".
alter table public.spreads
  add column menu_label text,
  add column is_premium boolean not null default false;

update public.spreads set menu_label = '1 lá — Định hướng ngày' where slug = '1-la';
update public.spreads set menu_label = '3 lá — Quá khứ / Hiện tại / Tương lai' where slug = '3-la';
update public.spreads set menu_label = '5 lá — Tổng quan tình huống' where slug = '5-la';
update public.spreads set menu_label = 'Celtic Cross — 10 lá', is_premium = true where slug = 'celtic-cross';
alter table public.spreads alter column menu_label set not null;

update public.spread_positions set name = 'Thông điệp hôm nay' where spread_slug = '1-la' and position_no = 1;
update public.spread_positions set name = 'Tình huống'      where spread_slug = 'celtic-cross' and position_no = 1;
update public.spread_positions set name = 'Quá khứ'         where spread_slug = 'celtic-cross' and position_no = 4;
update public.spread_positions set name = 'Có thể xảy ra'    where spread_slug = 'celtic-cross' and position_no = 5;
update public.spread_positions set name = 'Hy vọng/Lo sợ'    where spread_slug = 'celtic-cross' and position_no = 9;

update public.topics set name = 'Ngày hôm nay' where key = 'general';
