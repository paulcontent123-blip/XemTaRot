-- Ảnh lá bài lưu trên Cloudinary; cards.image_url chỉ giữ đường dẫn. Ghi qua hàm staff-only (bảng cards chỉ cho đọc công khai).
create function public.admin_card_set_image(p_token text, p_slug text, p_url text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_staff(p_token);
  update public.cards set image_url = nullif(btrim(coalesce(p_url, '')), '') where slug = p_slug;
end;
$$;

revoke execute on function public.admin_card_set_image(text, text, text) from public;
grant execute on function public.admin_card_set_image(text, text, text) to anon, authenticated;
