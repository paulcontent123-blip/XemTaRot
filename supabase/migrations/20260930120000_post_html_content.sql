-- Trình soạn bài dạng WYSIWYG (HTML). Bài cũ viết bằng Markdown vẫn hiển thị bình thường: mỗi bài ghi rõ định dạng nội dung.
alter table public.posts add column content_format text not null default 'markdown' check (content_format in ('markdown', 'html'));

-- Số ký tự chữ (bỏ thẻ HTML) để cảnh báo "nội dung mỏng" đúng với cả hai định dạng.
create or replace function public.admin_post_list(p_token text, p_q text, p_status text, p_category text, p_limit int, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q    text := nullif(btrim(coalesce(p_q, '')), '');
  v_like text;
  v_res  jsonb;
begin
  perform public._require_staff(p_token);
  v_like := '%' || replace(replace(replace(coalesce(v_q, ''), '\', '\'), '%', '\%'), '_', '\_') || '%';
  with base as (
    select id, slug, title, status, category_slug, published_at, updated_at,
           length(btrim(case when content_format = 'html' then regexp_replace(content, '<[^>]*>', '', 'g') else content end)) as chars
    from public.posts
    where (v_q is null or title ilike v_like or slug ilike v_like)
      and (p_category is null or category_slug = p_category)
  ), page as (
    select * from base where p_status is null or status = p_status
    order by coalesce(published_at, updated_at) desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select jsonb_build_object(
    'total',  (select count(*) from base where p_status is null or status = p_status),
    'counts', jsonb_build_object('all', (select count(*) from base), 'draft', (select count(*) from base where status = 'draft'), 'published', (select count(*) from base where status = 'published')),
    'rows',   coalesce((select jsonb_agg(to_jsonb(p) order by coalesce(p.published_at, p.updated_at) desc) from page p), '[]'::jsonb)
  ) into v_res;
  return v_res;
end;
$$;

-- admin_post_save: thêm tham số định dạng nội dung (p_content_format).
drop function public.admin_post_save(text, uuid, text, text, text, text, text, text, text[], text, text, text, timestamptz);

create function public.admin_post_save(
  p_token text, p_id uuid, p_slug text, p_title text, p_excerpt text, p_content text, p_content_format text, p_cover_url text, p_category_slug text,
  p_related text[], p_meta_title text, p_meta_description text, p_status text, p_published_at timestamptz
) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id  uuid := p_id;
  v_pub timestamptz := case when p_status = 'published' then coalesce(p_published_at, now()) else p_published_at end;
begin
  perform public._require_staff(p_token);
  if p_content_format not in ('markdown', 'html') then raise exception 'invalid content format' using errcode = '22023'; end if;
  if v_id is null then
    insert into public.posts (slug, title, excerpt, content, content_format, cover_url, category_slug, related_card_slugs, meta_title, meta_description, status, published_at)
    values (p_slug, btrim(p_title), nullif(btrim(p_excerpt), ''), coalesce(p_content, ''), p_content_format, nullif(btrim(p_cover_url), ''), nullif(p_category_slug, ''), coalesce(p_related, '{}'),
            nullif(btrim(p_meta_title), ''), nullif(btrim(p_meta_description), ''), p_status, v_pub)
    returning id into v_id;
  else
    update public.posts set slug = p_slug, title = btrim(p_title), excerpt = nullif(btrim(p_excerpt), ''), content = coalesce(p_content, ''), content_format = p_content_format,
      cover_url = nullif(btrim(p_cover_url), ''), category_slug = nullif(p_category_slug, ''), related_card_slugs = coalesce(p_related, '{}'),
      meta_title = nullif(btrim(p_meta_title), ''), meta_description = nullif(btrim(p_meta_description), ''), status = p_status, published_at = v_pub
    where id = v_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  return v_id;
end;
$$;

revoke execute on function public.admin_post_save(text, uuid, text, text, text, text, text, text, text, text[], text, text, text, timestamptz) from public;
grant execute on function public.admin_post_save(text, uuid, text, text, text, text, text, text, text, text[], text, text, text, timestamptz) to anon, authenticated;
