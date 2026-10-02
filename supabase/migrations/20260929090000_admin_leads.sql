-- Quản lý lead (form liên hệ...) trong trang admin. Lead chứa thông tin cá nhân → chỉ admin đọc/sửa/xóa,
-- qua hàm security definer kiểm tra token phiên (bảng leads vẫn không có policy SELECT).

alter table public.leads
  add column status     text not null default 'new' check (status in ('new', 'contacted', 'done', 'spam')),
  add column note       text check (length(note) <= 2000),
  add column updated_at timestamptz not null default now();

create trigger leads_updated_at before update on public.leads for each row execute function public.set_updated_at();
create index leads_status_created_idx on public.leads (status, created_at desc);

-- Khách chỉ được điền type + payload khi gửi form, không tự đặt status/note.
revoke insert on public.leads from anon, authenticated;
grant insert (type, payload) on public.leads to anon, authenticated;

create function public._require_admin(p_token text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(public.app_session(p_token) ->> 'role', '') <> 'admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

/** Danh sách lead + tổng số + đếm theo trạng thái (đếm theo bộ lọc type/tìm kiếm, không theo status). */
create function public.admin_lead_list(
  p_token text, p_q text, p_type text, p_status text, p_limit int, p_offset int
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q      text := nullif(btrim(coalesce(p_q, '')), '');
  v_result jsonb;
begin
  perform public._require_admin(p_token);
  with base as (
    select l.* from public.leads l
    where (p_type is null or l.type = p_type)
      and (v_q is null or l.payload::text ilike '%' || replace(replace(replace(v_q, '\', '\'), '%', '\%'), '_', '\_') || '%'
           or coalesce(l.note, '') ilike '%' || replace(replace(replace(v_q, '\', '\'), '%', '\%'), '_', '\_') || '%')
  ), page as (
    select * from base where p_status is null or status = p_status
    order by created_at desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select jsonb_build_object(
    'total',  (select count(*) from base where p_status is null or status = p_status),
    'counts', jsonb_build_object(
                'all',       (select count(*) from base),
                'new',       (select count(*) from base where status = 'new'),
                'contacted', (select count(*) from base where status = 'contacted'),
                'done',      (select count(*) from base where status = 'done'),
                'spam',      (select count(*) from base where status = 'spam')),
    'rows',   coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc) from page p), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

create function public.admin_lead_get(p_token text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return (select to_jsonb(l) from public.leads l where l.id = p_id);
end;
$$;

create function public.admin_lead_update(p_token text, p_id uuid, p_status text, p_note text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  update public.leads set status = p_status, note = nullif(btrim(coalesce(p_note, '')), '') where id = p_id;
end;
$$;

create function public.admin_lead_delete(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  delete from public.leads where id = p_id;
end;
$$;

/** Số lead mới chưa xử lý (huy hiệu trên menu). */
create function public.admin_lead_new_count(p_token text) returns bigint
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return (select count(*) from public.leads where status = 'new');
end;
$$;

revoke execute on function public._require_admin(text) from public, anon, authenticated;
revoke execute on function
  public.admin_lead_list(text, text, text, text, int, int), public.admin_lead_get(text, uuid),
  public.admin_lead_update(text, uuid, text, text), public.admin_lead_delete(text, uuid),
  public.admin_lead_new_count(text) from public;
grant execute on function
  public.admin_lead_list(text, text, text, text, int, int), public.admin_lead_get(text, uuid),
  public.admin_lead_update(text, uuid, text, text), public.admin_lead_delete(text, uuid),
  public.admin_lead_new_count(text) to anon, authenticated;
