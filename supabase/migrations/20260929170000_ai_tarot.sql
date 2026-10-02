-- AI Tarot 24/7 (TechSpec 3.1, phase 3 "AI Real"): giới hạn số câu hỏi mỗi ngày theo gói, lưu lịch sử chat trong database.
-- Chủ thể (subject): 'u:<user id>' cho người đã đăng nhập, 'a:<anon id>' cho khách (cookie ẩn danh). Mọi truy cập đi qua hàm security definer.
-- Ngày tính theo giờ Việt Nam.

alter table public.users add column plan_slug text not null default 'free' references public.plans (slug) on update cascade;

insert into public.site_settings (key, value, description) values
  ('ai_rate_per_minute', '5', 'AI Tarot: số câu hỏi tối đa mỗi phút cho một người dùng (chống spam).'),
  ('ai_ip_daily_limit', '10', 'AI Tarot: số câu hỏi tối đa mỗi ngày cho khách (chưa đăng nhập) trên cùng một địa chỉ IP.'),
  ('ai_premium_daily_cap', '50', 'AI Tarot: trần số câu hỏi mỗi ngày cho gói không giới hạn (admin/editor và gói AI Premium) để tránh lạm dụng.');

create table public.ai_usage (
  subject    text not null,             -- 'u:<uuid>' | 'a:<anon id>' | 'ip:<hash>'
  usage_date date not null,
  count      int not null default 0 check (count >= 0),
  primary key (subject, usage_date)
);

create table public.ai_chats (
  id         uuid primary key default gen_random_uuid(),
  subject    text not null,
  user_id    uuid references public.users (id) on delete set null,
  ip_hash    text,
  question   text not null check (length(question) between 3 and 500),
  cards      jsonb not null check (jsonb_typeof(cards) = 'array'),   -- [{slug, reversed, position}]
  answer     text,
  model      text,
  created_at timestamptz not null default now()
);
create index ai_chats_subject_idx on public.ai_chats (subject, created_at desc);
create index ai_chats_user_idx on public.ai_chats (user_id, created_at desc) where user_id is not null;

alter table public.ai_usage enable row level security;
alter table public.ai_chats enable row level security;

-- ── Hàm nội bộ ────────────────────────────────────────────────

/** Xác định chủ thể + hạn mức ngày. limit = null nghĩa là dùng trần chung (không giới hạn theo gói). */
create function public._ai_subject(p_token text, p_anon text, out o_subject text, out o_user uuid, out o_limit int, out o_plan text, out o_unlimited boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_sess jsonb := public.app_session(p_token);
begin
  if v_sess is not null then
    o_user := (v_sess ->> 'id')::uuid;
    o_subject := 'u:' || (v_sess ->> 'id');
    select u.plan_slug into o_plan from public.users u where u.id = o_user;
    if (v_sess ->> 'role') in ('admin', 'editor') then
      o_limit := null;
    else
      select pl.ai_daily_limit into o_limit from public.plans pl where pl.slug = o_plan;
    end if;
  elsif p_anon ~ '^[a-f0-9]{24,64}$' then
    o_subject := 'a:' || p_anon;
    select pl.slug, pl.ai_daily_limit into o_plan, o_limit from public.plans pl where pl.is_default limit 1;
  end if;
  o_unlimited := o_limit is null;
end;
$$;

create function public._setting_int(p_key text, p_default int) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select nullif(value, '')::int from public.site_settings where key = p_key), p_default);
$$;

-- ── Hàm công khai ─────────────────────────────────────────────

/** Trạng thái hạn mức hôm nay: { plan, unlimited, limit, used, remaining }. remaining = null khi không giới hạn. */
create function public.app_ai_status(p_token text, p_anon text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s     record;
  v_day date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_cap int  := public._setting_int('ai_premium_daily_cap', 50);
  v_used int := 0;
begin
  select * into s from public._ai_subject(p_token, p_anon);
  if s.o_subject is not null then
    select coalesce(count, 0) into v_used from public.ai_usage where subject = s.o_subject and usage_date = v_day;
  end if;
  return jsonb_build_object(
    'plan', s.o_plan, 'unlimited', coalesce(s.o_unlimited, false),
    'limit', case when s.o_unlimited then v_cap else s.o_limit end,
    'used', coalesce(v_used, 0),
    'remaining', case when coalesce(s.o_unlimited, false) then null else greatest(coalesce(s.o_limit, 0) - coalesce(v_used, 0), 0) end
  );
end;
$$;

/** Bắt đầu một câu hỏi: kiểm tra hạn mức/tần suất, trừ một lượt, ghi câu hỏi + 3 lá đã rút. Trả về { id, remaining } hoặc { error }. */
create function public.app_ai_begin(p_token text, p_anon text, p_ip text, p_question text, p_cards jsonb, p_model text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  s        record;
  v_day    date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_q      text := btrim(coalesce(p_question, ''));
  v_cap    int  := public._setting_int('ai_premium_daily_cap', 50);
  v_allow  int;
  v_ip_lim int  := public._setting_int('ai_ip_daily_limit', 10);
  v_rate   int  := public._setting_int('ai_rate_per_minute', 5);
  v_ip     text := nullif(p_ip, '');
  v_count  int;
  v_id     uuid;
begin
  select * into s from public._ai_subject(p_token, p_anon);
  if s.o_subject is null or length(v_q) < 3 or length(v_q) > 500 or jsonb_typeof(p_cards) <> 'array' then
    return jsonb_build_object('error', 'invalid');
  end if;

  if (select count(*) from public.ai_chats where subject = s.o_subject and created_at > now() - interval '1 minute') >= v_rate then
    return jsonb_build_object('error', 'rate');
  end if;

  -- Khách: thêm trần theo IP để không lách bằng cách xóa cookie.
  if s.o_user is null and v_ip is not null then
    insert into public.ai_usage (subject, usage_date, count) values ('ip:' || v_ip, v_day, 1)
    on conflict (subject, usage_date) do update set count = public.ai_usage.count + 1 where public.ai_usage.count < v_ip_lim
    returning count into v_count;
    if v_count is null then return jsonb_build_object('error', 'ip'); end if;
  end if;

  v_allow := case when s.o_unlimited then v_cap else s.o_limit end;
  v_count := null;
  insert into public.ai_usage (subject, usage_date, count) select s.o_subject, v_day, 1 where v_allow > 0
  on conflict (subject, usage_date) do update set count = public.ai_usage.count + 1 where public.ai_usage.count < v_allow
  returning count into v_count;
  if v_count is null then
    if s.o_user is null and v_ip is not null then
      update public.ai_usage set count = greatest(count - 1, 0) where subject = 'ip:' || v_ip and usage_date = v_day;
    end if;
    return jsonb_build_object('error', 'limit');
  end if;

  insert into public.ai_chats (subject, user_id, ip_hash, question, cards, model)
  values (s.o_subject, s.o_user, v_ip, v_q, p_cards, p_model) returning id into v_id;

  return jsonb_build_object('id', v_id, 'remaining', case when s.o_unlimited then null else greatest(v_allow - v_count, 0) end);
end;
$$;

/** Đọc một câu hỏi của chính chủ thể (để luận giải). */
create function public.app_ai_get(p_id uuid, p_token text, p_anon text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s record;
begin
  select * into s from public._ai_subject(p_token, p_anon);
  if s.o_subject is null then return null; end if;
  return (select jsonb_build_object('id', c.id, 'question', c.question, 'cards', c.cards, 'answer', c.answer)
          from public.ai_chats c where c.id = p_id and c.subject = s.o_subject);
end;
$$;

create function public.app_ai_finish(p_id uuid, p_token text, p_anon text, p_answer text, p_model text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  s record;
begin
  select * into s from public._ai_subject(p_token, p_anon);
  if s.o_subject is null then return false; end if;
  update public.ai_chats set answer = left(p_answer, 8000), model = coalesce(p_model, model)
  where id = p_id and subject = s.o_subject and answer is null;
  return found;
end;
$$;

/** AI lỗi: hủy câu hỏi chưa có câu trả lời và hoàn lại lượt đã trừ. */
create function public.app_ai_fail(p_id uuid, p_token text, p_anon text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  s     record;
  v_day date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_c   public.ai_chats;
begin
  select * into s from public._ai_subject(p_token, p_anon);
  if s.o_subject is null then return; end if;
  delete from public.ai_chats where id = p_id and subject = s.o_subject and answer is null returning * into v_c;
  if v_c.id is null then return; end if;
  update public.ai_usage set count = greatest(count - 1, 0) where subject = s.o_subject and usage_date = v_day;
  if v_c.ip_hash is not null then
    update public.ai_usage set count = greatest(count - 1, 0) where subject = 'ip:' || v_c.ip_hash and usage_date = v_day;
  end if;
end;
$$;

/** Lịch sử chat hôm nay của chủ thể (cũ → mới), chỉ các câu đã có trả lời. */
create function public.app_ai_history(p_token text, p_anon text, p_limit int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s record;
begin
  select * into s from public._ai_subject(p_token, p_anon);
  if s.o_subject is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(t) order by t.created_at)
    from (
      select id, question, cards, answer, created_at from public.ai_chats
      where subject = s.o_subject and answer is not null
        and (created_at at time zone 'Asia/Ho_Chi_Minh')::date = (now() at time zone 'Asia/Ho_Chi_Minh')::date
      order by created_at desc limit least(greatest(p_limit, 1), 50)
    ) t
  ), '[]'::jsonb);
end;
$$;

/** Thống kê cho admin: số câu hỏi AI hôm nay / tổng. */
create function public.admin_ai_stats(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return jsonb_build_object(
    'today', (select count(*) from public.ai_chats where (created_at at time zone 'Asia/Ho_Chi_Minh')::date = (now() at time zone 'Asia/Ho_Chi_Minh')::date),
    'total', (select count(*) from public.ai_chats where answer is not null)
  );
end;
$$;

revoke execute on function public._ai_subject(text, text), public._setting_int(text, int) from public, anon, authenticated;
revoke execute on function
  public.app_ai_status(text, text), public.app_ai_begin(text, text, text, text, jsonb, text), public.app_ai_get(uuid, text, text),
  public.app_ai_finish(uuid, text, text, text, text), public.app_ai_fail(uuid, text, text), public.app_ai_history(text, text, int),
  public.admin_ai_stats(text) from public;
grant execute on function
  public.app_ai_status(text, text), public.app_ai_begin(text, text, text, text, jsonb, text), public.app_ai_get(uuid, text, text),
  public.app_ai_finish(uuid, text, text, text, text), public.app_ai_fail(uuid, text, text), public.app_ai_history(text, text, int),
  public.admin_ai_stats(text) to anon, authenticated;
