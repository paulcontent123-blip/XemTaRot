-- Quản lý "Đơn hợp tác" (ứng tuyển Reader, B2B, CTV affiliate, đặt banner, đăng ký khóa học):
-- mỗi loại có quy trình trạng thái riêng, tách khỏi danh sách Lead thường (liên hệ, đặt lịch).

-- ══ Trạng thái theo quy trình từng loại ═══════════════════════════════════
alter table public.leads drop constraint leads_status_check;
alter table public.leads add constraint leads_status_check check (status in
  ('new', 'contacted', 'done', 'spam', 'interview', 'passed', 'failed', 'quoted', 'won', 'lost', 'approved', 'rejected', 'enrolled', 'cancelled'));

-- Đơn cũ đang dùng trạng thái chung → đổi sang trạng thái tương ứng của từng loại.
update public.leads set status = case status when 'contacted' then 'new' else
  case type when 'reader' then 'passed' when 'affiliate' then 'approved' else 'won' end end
where type in ('reader', 'b2b', 'banner', 'affiliate') and status in ('contacted', 'done');

/** Các trạng thái hợp lệ của từng loại đơn hợp tác. */
create function public._partner_statuses(p_type text) returns text[]
language sql immutable set search_path = '' as $$
  select case p_type
    when 'reader'    then array['new', 'interview', 'passed', 'failed', 'spam']
    when 'b2b'       then array['new', 'quoted', 'won', 'lost', 'spam']
    when 'banner'    then array['new', 'quoted', 'won', 'lost', 'spam']
    when 'affiliate' then array['new', 'approved', 'rejected', 'spam']
    when 'academy'   then array['new', 'contacted', 'enrolled', 'cancelled', 'spam']
  end;
$$;

-- ══ Danh sách Lead thường không còn lẫn đơn hợp tác ═════════════════════════
create or replace function public.admin_lead_list(
  p_token text, p_q text, p_type text, p_status text, p_limit int, p_offset int
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q      text := nullif(btrim(coalesce(p_q, '')), '');
  v_like   text;
  v_result jsonb;
begin
  perform public._require_admin(p_token);
  v_like := '%' || replace(replace(replace(coalesce(v_q, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  with base as (
    select l.* from public.leads l
    where l.type in ('contact', 'booking') and (p_type is null or l.type = p_type)
      and (v_q is null or l.payload::text ilike v_like or coalesce(l.note, '') ilike v_like)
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

create or replace function public.admin_lead_new_count(p_token text) returns bigint
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return (select count(*) from public.leads where status = 'new' and type in ('contact', 'booking'));
end;
$$;

create or replace function public.admin_lead_count(p_token text) returns bigint
language sql stable security definer set search_path = '' as $$
  select case
    when (public.app_session(p_token) ->> 'role') = 'admin' then (select count(*) from public.leads where type in ('contact', 'booking'))
    else null
  end;
$$;

-- ══ Đơn hợp tác ═════════════════════════════════════════════════════════════

/**
 * Danh sách đơn của một loại (reader | b2b | banner | affiliate | academy): tổng, đếm theo từng trạng thái (theo bộ lọc tìm kiếm),
 * số đơn mới của cả 5 loại (huy hiệu trên tab) và các dòng của trang hiện tại.
 */
create function public.admin_partner_list(p_token text, p_type text, p_q text, p_status text, p_limit int, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q    text := nullif(btrim(coalesce(p_q, '')), '');
  v_like text;
  v_res  jsonb;
begin
  perform public._require_admin(p_token);
  if public._partner_statuses(p_type) is null then return jsonb_build_object('error', 'invalid'); end if;
  v_like := '%' || replace(replace(replace(coalesce(v_q, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  with base as (
    select l.* from public.leads l
    where l.type = p_type and (v_q is null or l.payload::text ilike v_like or coalesce(l.note, '') ilike v_like)
  ), page as (
    select * from base where p_status is null or status = p_status
    order by created_at desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select jsonb_build_object(
    'total',       (select count(*) from base where p_status is null or status = p_status),
    'all',         (select count(*) from base),
    'counts',      (select coalesce(jsonb_object_agg(s.status, s.n), '{}'::jsonb) from (select status, count(*) as n from base group by status) s),
    'new_by_type', (select coalesce(jsonb_object_agg(t.type, t.n), '{}'::jsonb)
                    from (select type, count(*) as n from public.leads where status = 'new' and type in ('reader', 'b2b', 'banner', 'affiliate', 'academy') group by type) t),
    'rows',        coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc) from page p), '[]'::jsonb)
  ) into v_res;
  return v_res;
end;
$$;

/** Đổi trạng thái / ghi chú một đơn hợp tác. Trạng thái phải thuộc quy trình của loại đơn đó. Trả về { ok } hoặc { error: 'invalid' }. */
create function public.admin_partner_update(p_token text, p_id uuid, p_status text, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_type text;
begin
  perform public._require_admin(p_token);
  select type into v_type from public.leads where id = p_id;
  if v_type is null or public._partner_statuses(v_type) is null or not (p_status = any (public._partner_statuses(v_type))) then
    return jsonb_build_object('error', 'invalid');
  end if;
  update public.leads set status = p_status, note = nullif(btrim(coalesce(p_note, '')), '') where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public._partner_statuses(text) from public, anon, authenticated;
revoke execute on function public.admin_partner_list(text, text, text, text, int, int), public.admin_partner_update(text, uuid, text, text) from public;
grant execute on function public.admin_partner_list(text, text, text, text, int, int), public.admin_partner_update(text, uuid, text, text) to anon, authenticated;
