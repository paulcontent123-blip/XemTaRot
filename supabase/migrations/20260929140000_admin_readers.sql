-- Quản lý Reader trong admin (TechSpec 3.4 "Quản lý Reader"). Chỉ admin ghi; đọc kể cả Reader đang ẩn.

create function public.admin_reader_list(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return coalesce((
    select jsonb_agg(to_jsonb(r) || jsonb_build_object(
      'reviews', coalesce((select jsonb_agg(v.content order by v.sort_order) from public.reader_reviews v where v.reader_slug = r.slug), '[]'::jsonb),
      'booking_count', (select count(*) from public.bookings b where b.reader_slug = r.slug and b.status <> 'cancelled')
    ) order by r.sort_order, r.created_at)
    from public.readers r
  ), '[]'::jsonb);
end;
$$;

/** Thêm mới / sửa Reader (khóa: slug) kèm lời đánh giá (thay thế toàn bộ danh sách cũ). */
create function public.admin_reader_save(
  p_token text, p_slug text, p_sort_order int, p_icon text, p_name text, p_experience_label text, p_specialties text[],
  p_energy text, p_tagline text, p_rating numeric, p_stars int, p_review_count int, p_is_active boolean, p_reviews text[]
) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  insert into public.readers (slug, sort_order, icon, name, experience_label, specialties, energy, tagline, rating, stars, review_count, is_active)
  values (p_slug, p_sort_order, p_icon, btrim(p_name), btrim(p_experience_label), p_specialties, nullif(btrim(p_energy), ''), nullif(btrim(p_tagline), ''), p_rating, p_stars, p_review_count, p_is_active)
  on conflict (slug) do update set
    sort_order = excluded.sort_order, icon = excluded.icon, name = excluded.name, experience_label = excluded.experience_label,
    specialties = excluded.specialties, energy = excluded.energy, tagline = excluded.tagline, rating = excluded.rating,
    stars = excluded.stars, review_count = excluded.review_count, is_active = excluded.is_active;

  delete from public.reader_reviews where reader_slug = p_slug;
  insert into public.reader_reviews (reader_slug, sort_order, content)
  select p_slug, i, r from unnest(p_reviews) with ordinality as t(r, i);
end;
$$;

/** Xóa Reader; báo lỗi 23503 nếu Reader đã có lịch đặt (khi đó nên chuyển sang Ẩn). */
create function public.admin_reader_delete(p_token text, p_slug text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  delete from public.readers where slug = p_slug;
end;
$$;

revoke execute on function
  public.admin_reader_list(text),
  public.admin_reader_save(text, text, int, text, text, text, text[], text, text, numeric, int, int, boolean, text[]),
  public.admin_reader_delete(text, text) from public;
grant execute on function
  public.admin_reader_list(text),
  public.admin_reader_save(text, text, int, text, text, text, text[], text, text, numeric, int, int, boolean, text[]),
  public.admin_reader_delete(text, text) to anon, authenticated;
