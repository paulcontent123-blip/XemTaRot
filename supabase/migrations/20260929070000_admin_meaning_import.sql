-- Nhập hàng loạt lời giải (Excel/CSV): nhận mảng JSON đã được kiểm tra ở phía ứng dụng.

/** p_rows: [{card_slug, topic, orientation, content}]. p_overwrite=false: bỏ qua đoạn đã có. Trả về {inserted, updated, skipped}. */
create function public.admin_meaning_import(p_token text, p_rows jsonb, p_overwrite boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_inserted int := 0;
  v_updated  int := 0;
  v_skipped  int := 0;
  r          record;
  v_existed  boolean;
begin
  perform public._require_staff(p_token);
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception 'invalid rows' using errcode = '22023';
  end if;

  for r in
    select x ->> 'card_slug' as card_slug, x ->> 'topic' as topic, x ->> 'orientation' as orientation, btrim(x ->> 'content') as content
    from jsonb_array_elements(p_rows) x
  loop
    select exists (
      select 1 from public.card_meanings m
      where m.card_slug = r.card_slug and m.topic = r.topic and m.orientation = r.orientation
    ) into v_existed;

    if v_existed and not p_overwrite then
      v_skipped := v_skipped + 1;
    else
      insert into public.card_meanings (card_slug, topic, orientation, content)
      values (r.card_slug, r.topic, r.orientation, r.content)
      on conflict (card_slug, topic, orientation) do update set content = excluded.content;
      if v_existed then v_updated := v_updated + 1; else v_inserted := v_inserted + 1; end if;
    end if;
  end loop;

  return jsonb_build_object('inserted', v_inserted, 'updated', v_updated, 'skipped', v_skipped);
end;
$$;

revoke execute on function public.admin_meaning_import(text, jsonb, boolean) from public;
grant execute on function public.admin_meaning_import(text, jsonb, boolean) to anon, authenticated;
