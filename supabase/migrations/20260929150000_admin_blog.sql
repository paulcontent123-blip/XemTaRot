-- Blog CMS (TechSpec 3.4): admin + editor quản lý bài viết và danh mục. Bài nháp không đọc được công khai nên đọc/ghi qua hàm staff-only.

/** Danh sách bài (kể cả nháp) + tổng + đếm theo trạng thái (đếm theo bộ lọc tìm kiếm/danh mục, không theo status). */
create function public.admin_post_list(p_token text, p_q text, p_status text, p_category text, p_limit int, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q    text := nullif(btrim(coalesce(p_q, '')), '');
  v_like text;
  v_res  jsonb;
begin
  perform public._require_staff(p_token);
  v_like := '%' || replace(replace(replace(coalesce(v_q, ''), '\', '\'), '%', '\%'), '_', '\_') || '%';
  with base as (
    select id, slug, title, status, category_slug, published_at, updated_at, length(content) as chars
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

create function public.admin_post_get(p_token text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_staff(p_token);
  return (select to_jsonb(p) from public.posts p where p.id = p_id);
end;
$$;

/** Thêm mới (p_id null) hoặc sửa bài. Trả về id; trùng slug → lỗi 23505. Đăng bài mà chưa có ngày đăng → lấy giờ hiện tại. */
create function public.admin_post_save(
  p_token text, p_id uuid, p_slug text, p_title text, p_excerpt text, p_content text, p_cover_url text, p_category_slug text,
  p_related text[], p_meta_title text, p_meta_description text, p_status text, p_published_at timestamptz
) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id  uuid := p_id;
  v_pub timestamptz := case when p_status = 'published' then coalesce(p_published_at, now()) else p_published_at end;
begin
  perform public._require_staff(p_token);
  if v_id is null then
    insert into public.posts (slug, title, excerpt, content, cover_url, category_slug, related_card_slugs, meta_title, meta_description, status, published_at)
    values (p_slug, btrim(p_title), nullif(btrim(p_excerpt), ''), coalesce(p_content, ''), nullif(btrim(p_cover_url), ''), nullif(p_category_slug, ''), coalesce(p_related, '{}'),
            nullif(btrim(p_meta_title), ''), nullif(btrim(p_meta_description), ''), p_status, v_pub)
    returning id into v_id;
  else
    update public.posts set slug = p_slug, title = btrim(p_title), excerpt = nullif(btrim(p_excerpt), ''), content = coalesce(p_content, ''),
      cover_url = nullif(btrim(p_cover_url), ''), category_slug = nullif(p_category_slug, ''), related_card_slugs = coalesce(p_related, '{}'),
      meta_title = nullif(btrim(p_meta_title), ''), meta_description = nullif(btrim(p_meta_description), ''), status = p_status, published_at = v_pub
    where id = v_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  return v_id;
end;
$$;

create function public.admin_post_delete(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_staff(p_token);
  delete from public.posts where id = p_id;
end;
$$;

/** Danh mục: thêm/sửa (khóa: slug) và xóa (bài thuộc danh mục sẽ mất danh mục — on delete set null). */
create function public.admin_category_save(p_token text, p_slug text, p_name text, p_icon text, p_description text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_staff(p_token);
  insert into public.categories (slug, name, icon, description) values (p_slug, btrim(p_name), coalesce(nullif(btrim(p_icon), ''), '✨'), nullif(btrim(p_description), ''))
  on conflict (slug) do update set name = excluded.name, icon = excluded.icon, description = excluded.description;
end;
$$;

create function public.admin_category_delete(p_token text, p_slug text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_staff(p_token);
  delete from public.categories where slug = p_slug;
end;
$$;

revoke execute on function
  public.admin_post_list(text, text, text, text, int, int), public.admin_post_get(text, uuid),
  public.admin_post_save(text, uuid, text, text, text, text, text, text, text[], text, text, text, timestamptz), public.admin_post_delete(text, uuid),
  public.admin_category_save(text, text, text, text, text), public.admin_category_delete(text, text) from public;
grant execute on function
  public.admin_post_list(text, text, text, text, int, int), public.admin_post_get(text, uuid),
  public.admin_post_save(text, uuid, text, text, text, text, text, text, text[], text, text, text, timestamptz), public.admin_post_delete(text, uuid),
  public.admin_category_save(text, text, text, text, text), public.admin_category_delete(text, text) to anon, authenticated;
