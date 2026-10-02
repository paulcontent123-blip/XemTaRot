-- Quản trị lời giải lá bài: ghi vào card_meanings qua hàm security definer.
-- Bảng card_meanings chỉ cho đọc công khai (RLS); ghi phải kèm token phiên của admin/editor.

create function public._require_staff(p_token text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(public.app_session(p_token) ->> 'role', '') not in ('admin', 'editor') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

/** Thêm mới hoặc cập nhật một đoạn lời giải (khóa: lá bài + chủ đề + chiều). */
create function public.admin_meaning_upsert(
  p_token text, p_card_slug text, p_topic text, p_orientation text, p_content text
) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_staff(p_token);
  insert into public.card_meanings (card_slug, topic, orientation, content)
  values (p_card_slug, p_topic, p_orientation, btrim(p_content))
  on conflict (card_slug, topic, orientation) do update set content = excluded.content;
end;
$$;

/** Thêm mới: báo lỗi 23505 nếu đoạn lời giải đã tồn tại (để form báo trùng thay vì ghi đè). */
create function public.admin_meaning_create(
  p_token text, p_card_slug text, p_topic text, p_orientation text, p_content text
) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_staff(p_token);
  insert into public.card_meanings (card_slug, topic, orientation, content)
  values (p_card_slug, p_topic, p_orientation, btrim(p_content));
end;
$$;

create function public.admin_meaning_delete(
  p_token text, p_card_slug text, p_topic text, p_orientation text
) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_staff(p_token);
  delete from public.card_meanings
  where card_slug = p_card_slug and topic = p_topic and orientation = p_orientation;
end;
$$;

revoke execute on function public._require_staff(text) from public, anon, authenticated;
revoke execute on function public.admin_meaning_upsert(text, text, text, text, text),
  public.admin_meaning_create(text, text, text, text, text),
  public.admin_meaning_delete(text, text, text, text) from public;
grant execute on function public.admin_meaning_upsert(text, text, text, text, text),
  public.admin_meaning_create(text, text, text, text, text),
  public.admin_meaning_delete(text, text, text, text) to anon, authenticated;
