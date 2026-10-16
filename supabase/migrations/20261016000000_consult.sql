-- Tư vấn câu hỏi tổng hợp: khách mua một phiên (mặc định 149.000đ · 30 phút · 10 câu hỏi), hỏi đáp với Reader trong hộp thoại.
-- Phiên chỉ dùng được khi đơn thanh toán (payments.kind = 'consult') đã được admin xác nhận "paid". Thời gian bắt đầu tính từ lúc khách bấm "Bắt đầu phiên".
-- Sau khi phiên kết thúc, nội dung được tóm tắt (ẩn danh) vào consult_knowledge để dùng làm ngữ cảnh tham khảo cho các câu hỏi tương tự.
-- Mọi bảng bật RLS và KHÔNG có policy: chỉ truy cập qua các hàm security definer (app_* theo phiên đăng nhập, system_* theo bí mật máy chủ).

create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ── Cho phép đơn thanh toán loại 'consult' ───────────────────
alter table public.payments drop constraint payments_kind_check;
alter table public.payments add constraint payments_kind_check check (kind in ('plan', 'booking', 'gift', 'consult'));

-- ── Cấu hình (admin sửa trong site_settings) ─────────────────
insert into public.site_settings (key, value, description) values
  ('consult_price',        '149000', 'Tư vấn tổng hợp: phí một phiên (VNĐ).'),
  ('consult_minutes',      '30',     'Tư vấn tổng hợp: thời lượng một phiên (phút), tính từ lúc khách bấm bắt đầu.'),
  ('consult_max_questions','10',     'Tư vấn tổng hợp: số câu hỏi tối đa trong một phiên (các câu Reader hỏi lại để làm rõ không tính).'),
  ('consult_intake_rounds','3',      'Tư vấn tổng hợp: số lượt Reader được hỏi lại khách để làm rõ trước khi rút bài.')
on conflict (key) do nothing;

-- ── Bảng ─────────────────────────────────────────────────────
create table public.consult_sessions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.users (id) on delete cascade,
  payment_id     uuid not null references public.payments (id),
  max_questions  int not null check (max_questions > 0),     -- chốt tại thời điểm mua
  max_minutes    int not null check (max_minutes > 0),
  questions_used int not null default 0,
  intake_used    int not null default 0,
  title          text check (length(title) <= 120),
  topic          text,
  cards          jsonb not null default '[]'::jsonb,         -- mọi lá đã rút: [{slug, reversed, position, draw}]
  started_at     timestamptz,
  ends_at        timestamptz,
  closed_at      timestamptz,                                -- khách chủ động kết thúc sớm
  busy_at        timestamptz,                                -- đang xử lý một tin nhắn (chống gửi chồng)
  summary        text,
  summary_at     timestamptz,
  summary_tries  int not null default 0,
  created_at     timestamptz not null default now()
);
create unique index consult_sessions_payment_idx on public.consult_sessions (payment_id);
create index consult_sessions_user_idx on public.consult_sessions (user_id, created_at desc);
alter table public.consult_sessions enable row level security;

create table public.consult_messages (
  id         bigint generated always as identity primary key,
  session_id uuid not null references public.consult_sessions (id) on delete cascade,
  role       text not null check (role in ('user', 'reader')),
  kind       text not null check (kind in ('text', 'intake', 'cards', 'reading', 'answer', 'notice')),
  content    text not null check (length(content) <= 8000),
  cards      jsonb,
  created_at timestamptz not null default now()
);
create index consult_messages_session_idx on public.consult_messages (session_id, id);
alter table public.consult_messages enable row level security;

-- Kho tri thức: bản tóm tắt đã ẩn danh của các phiên đã kết thúc.
create table public.consult_knowledge (
  id               uuid primary key default gen_random_uuid(),
  session_id       uuid not null unique references public.consult_sessions (id) on delete cascade,
  topic            text,
  question_summary text not null,
  situation        text,
  advice           text,
  card_slugs       text[] not null default '{}',
  norm             text not null,                            -- chữ thường, bỏ dấu: dùng so khớp độ giống (pg_trgm)
  created_at       timestamptz not null default now()
);
alter table public.consult_knowledge enable row level security;

-- ── Hàm nội bộ ───────────────────────────────────────────────

create function public._consult_norm(p_text text) returns text
language sql stable security definer set search_path = '' as $$
  select btrim(regexp_replace(lower(extensions.unaccent(coalesce(p_text, ''))), '[^a-z0-9]+', ' ', 'g'));
$$;

/** Trạng thái của phiên: awaiting_payment | cancelled | ready (đã trả, chưa bắt đầu) | active | closed. */
create function public._consult_state(s public.consult_sessions) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p.status = 'pending' then 'awaiting_payment'
    when p.status <> 'paid' then 'cancelled'
    when s.started_at is null then 'ready'
    when s.closed_at is not null or now() >= s.ends_at or s.questions_used >= s.max_questions then 'closed'
    else 'active'
  end
  from public.payments p where p.id = s.payment_id;
$$;

create function public._consult_json(s public.consult_sessions) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'state', public._consult_state(s), 'title', s.title, 'topic', s.topic, 'created_at', s.created_at,
    'started_at', s.started_at, 'ends_at', s.ends_at, 'questions_used', s.questions_used, 'max_questions', s.max_questions,
    'max_minutes', s.max_minutes, 'summary', s.summary, 'cards', s.cards, 'intake_used', s.intake_used,
    'payment_code', (select p.code from public.payments p where p.id = s.payment_id),
    'now', now());
$$;

/** Phiên của chính người đang đăng nhập (null nếu không phải của họ). */
create function public._consult_owned(p_token text, p_id uuid) returns public.consult_sessions
language sql stable security definer set search_path = '' as $$
  select s.* from public.consult_sessions s where s.id = p_id and s.user_id = (public.app_session(p_token) ->> 'id')::uuid;
$$;

-- ── Hàm công khai (theo phiên đăng nhập) ─────────────────────

/** Cấu hình hiển thị cho khách: { price, minutes, max_questions }. */
create function public.app_consult_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'price', public._setting_int('consult_price', 149000),
    'minutes', public._setting_int('consult_minutes', 30),
    'max_questions', public._setting_int('consult_max_questions', 10));
$$;

/**
 * Tạo đơn mua một phiên (hoặc lấy lại đơn đang chờ thanh toán). Trả về như app_payment_view ({ code, amount, account / wallet… })
 * hoặc { error: 'login' | 'method' | 'no_account' }.
 */
create function public.app_consult_create_order(p_token text, p_method text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user   uuid := (public.app_session(p_token) ->> 'id')::uuid;
  v_acc    public.payment_accounts;
  v_wal    public.momo_wallets;
  v_pay    public.payments;
  v_sid    uuid := gen_random_uuid();
  v_amount int  := public._setting_int('consult_price', 149000);
  v_payer  text;
  v_code   text;
  v_chars  constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if v_user is null then return jsonb_build_object('error', 'login'); end if;
  if p_method not in ('vietqr', 'momo') then return jsonb_build_object('error', 'method'); end if;
  if p_method = 'vietqr' then
    select * into v_acc from public.payment_accounts where is_active;
    if v_acc.id is null then return jsonb_build_object('error', 'no_account'); end if;
  else
    select * into v_wal from public.momo_wallets where is_active;
    if v_wal.id is null then return jsonb_build_object('error', 'no_account'); end if;
  end if;

  select p.* into v_pay from public.payments p
    join public.consult_sessions s on s.payment_id = p.id
    where s.user_id = v_user and p.status = 'pending' order by p.created_at desc limit 1;

  if v_pay.id is null then
    select coalesce(display_name, email) into v_payer from public.users where id = v_user;
    loop
      v_code := 'XT' || (select string_agg(substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1), '') from generate_series(1, 6));
      exit when not exists (select 1 from public.payments where code = v_code);
    end loop;
    insert into public.payments (code, user_id, kind, target_id, title, payer_name, amount, method, account_id, wallet_id)
    values (v_code, v_user, 'consult', v_sid, 'Tư vấn câu hỏi tổng hợp', v_payer, v_amount, p_method, v_acc.id, v_wal.id)
    returning * into v_pay;
    insert into public.consult_sessions (id, user_id, payment_id, max_questions, max_minutes)
    values (v_sid, v_user, v_pay.id, public._setting_int('consult_max_questions', 10), public._setting_int('consult_minutes', 30));
  else
    update public.payments set account_id = v_acc.id, wallet_id = v_wal.id, amount = v_amount, method = p_method where id = v_pay.id;
  end if;
  return public.app_payment_view(v_pay.code);
end;
$$;

/** Các phiên của khách (mới nhất trước), bỏ phiên đã hủy. */
create function public.app_consult_list(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public._consult_json(s) order by s.created_at desc), '[]'::jsonb)
  from public.consult_sessions s
  where s.user_id = (public.app_session(p_token) ->> 'id')::uuid
    and public._consult_state(s) <> 'cancelled'
    and s.id in (select id from public.consult_sessions where user_id = s.user_id order by created_at desc limit 50);
$$;

/** Một phiên + toàn bộ tin nhắn. null nếu không phải của khách. */
create function public.app_consult_get(p_token text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.consult_sessions := public._consult_owned(p_token, p_id);
begin
  if s.id is null then return null; end if;
  return jsonb_build_object('session', public._consult_json(s), 'messages', coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'role', m.role, 'kind', m.kind, 'content', m.content, 'cards', m.cards, 'created_at', m.created_at) order by m.id)
    from public.consult_messages m where m.session_id = s.id), '[]'::jsonb));
end;
$$;

/** Bắt đầu phiên (đã thanh toán, chưa bắt đầu): đặt giờ bắt đầu/kết thúc và ghi lời chào. Gọi lại khi đã bắt đầu thì không đổi gì. */
create function public.app_consult_start(p_token text, p_id uuid, p_greeting text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.consult_sessions := public._consult_owned(p_token, p_id);
begin
  if s.id is null then return jsonb_build_object('error', 'not_found'); end if;
  if public._consult_state(s) <> 'ready' then return jsonb_build_object('error', 'state'); end if;
  update public.consult_sessions set started_at = now(), ends_at = now() + make_interval(mins => max_minutes) where id = s.id;
  insert into public.consult_messages (session_id, role, kind, content) values (s.id, 'reader', 'text', left(p_greeting, 2000));
  return jsonb_build_object('ok', true);
end;
$$;

/**
 * Bắt đầu xử lý một tin nhắn của khách: kiểm tra phiên đang chạy, chống gửi chồng, ghi tin nhắn.
 * Trả về { ok, msg_id, session, messages (24 tin gần nhất, cũ → mới, gồm cả tin vừa gửi) } hoặc { error: 'not_found' | 'state' | 'invalid' | 'busy' | 'limit' }.
 */
create function public.app_consult_begin_turn(p_token text, p_id uuid, p_text text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  s     public.consult_sessions := public._consult_owned(p_token, p_id);
  v_txt text := btrim(coalesce(p_text, ''));
  v_mid bigint;
begin
  if s.id is null then return jsonb_build_object('error', 'not_found'); end if;
  if public._consult_state(s) <> 'active' then return jsonb_build_object('error', 'state'); end if;
  if length(v_txt) < 1 or length(v_txt) > 800 then return jsonb_build_object('error', 'invalid'); end if;
  if s.busy_at is not null and s.busy_at > now() - interval '90 seconds' then return jsonb_build_object('error', 'busy'); end if;
  if (select count(*) from public.consult_messages where session_id = s.id) >= 80 then return jsonb_build_object('error', 'limit'); end if;

  insert into public.consult_messages (session_id, role, kind, content) values (s.id, 'user', 'text', v_txt) returning id into v_mid;
  update public.consult_sessions set busy_at = now() where id = s.id returning * into s;
  return jsonb_build_object('ok', true, 'msg_id', v_mid, 'session', public._consult_json(s), 'messages', coalesce((
    select jsonb_agg(x order by x.id) from (
      select m.id, m.role, m.kind, m.content, m.cards from public.consult_messages m where m.session_id = s.id order by m.id desc limit 24
    ) x), '[]'::jsonb));
end;
$$;

/**
 * Kết thúc xử lý: ghi các tin của Reader (p_msgs = [{kind, content, cards}]) và cập nhật bộ đếm.
 * p_counted = lượt này là một câu hỏi đã được trả lời (tính vào 10 câu); p_intake = lượt Reader hỏi lại để làm rõ; p_cards = lá mới rút.
 */
create function public.app_consult_end_turn(p_token text, p_id uuid, p_msgs jsonb, p_counted boolean, p_intake boolean, p_cards jsonb, p_topic text, p_title text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.consult_sessions := public._consult_owned(p_token, p_id);
  m jsonb;
begin
  if s.id is null then return jsonb_build_object('error', 'not_found'); end if;
  for m in select * from jsonb_array_elements(coalesce(p_msgs, '[]'::jsonb)) loop
    insert into public.consult_messages (session_id, role, kind, content, cards)
    values (s.id, 'reader', m ->> 'kind', left(m ->> 'content', 8000), nullif(m -> 'cards', 'null'::jsonb));
  end loop;
  update public.consult_sessions set
    questions_used = questions_used + case when p_counted then 1 else 0 end,
    intake_used = intake_used + case when p_intake then 1 else 0 end,
    cards = cards || coalesce(p_cards, '[]'::jsonb),
    topic = coalesce(nullif(btrim(p_topic), ''), topic),
    title = coalesce(title, nullif(left(btrim(coalesce(p_title, '')), 120), '')),
    busy_at = null
  where id = s.id returning * into s;
  return jsonb_build_object('ok', true, 'session', public._consult_json(s));
end;
$$;

/** Hủy một lượt lỗi: xóa tin khách vừa gửi và nhả trạng thái bận (không trừ câu hỏi). */
create function public.app_consult_abort_turn(p_token text, p_id uuid, p_msg_id bigint) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.consult_sessions := public._consult_owned(p_token, p_id);
begin
  if s.id is null then return; end if;
  delete from public.consult_messages where id = p_msg_id and session_id = s.id and role = 'user';
  update public.consult_sessions set busy_at = null where id = s.id;
end;
$$;

/** Khách kết thúc phiên sớm (câu hỏi chưa dùng hết không được hoàn lại). */
create function public.app_consult_close(p_token text, p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.consult_sessions := public._consult_owned(p_token, p_id);
begin
  if s.id is null then return jsonb_build_object('error', 'not_found'); end if;
  if public._consult_state(s) <> 'active' then return jsonb_build_object('error', 'state'); end if;
  update public.consult_sessions set closed_at = now(), busy_at = null where id = s.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- ── Hàm máy chủ (cần bí mật máy chủ) ─────────────────────────

/** Các phiên đã kết thúc (hết giờ / hết câu hỏi / khách đóng) mà chưa tóm tắt. */
create function public.system_consult_due(p_secret text, p_limit int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  -- Phiên không có tin nhắn nào của khách: không cần tóm tắt.
  update public.consult_sessions s set summary_at = now()
  where s.summary_at is null and s.started_at is not null and public._consult_state(s) = 'closed'
    and not exists (select 1 from public.consult_messages m where m.session_id = s.id and m.role = 'user');
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id)) from (
      select id from public.consult_sessions s
      where s.summary_at is null and s.summary_tries < 5 and s.started_at is not null and public._consult_state(s) = 'closed'
      order by s.created_at limit least(greatest(p_limit, 1), 50)
    ) s), '[]'::jsonb);
end;
$$;

create function public.system_consult_transcript(p_secret text, p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.consult_sessions;
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into s from public.consult_sessions where id = p_id for update;
  if s.id is null or s.summary_at is not null then return null; end if;
  update public.consult_sessions set summary_tries = summary_tries + 1 where id = s.id;
  return jsonb_build_object('cards', s.cards, 'topic', s.topic, 'messages', coalesce((
    select jsonb_agg(jsonb_build_object('role', m.role, 'kind', m.kind, 'content', m.content) order by m.id)
    from public.consult_messages m where m.session_id = s.id), '[]'::jsonb));
end;
$$;

/** Lưu bản tóm tắt: hiện cho khách (summary) và nạp vào kho tri thức (đã ẩn danh). */
create function public.system_consult_store(p_secret text, p_id uuid, p_topic text, p_title text, p_question text, p_situation text, p_advice text, p_summary text, p_cards text[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.consult_sessions;
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into s from public.consult_sessions where id = p_id for update;
  if s.id is null or s.summary_at is not null then return jsonb_build_object('error', 'state'); end if;
  update public.consult_sessions set
    summary = left(btrim(p_summary), 3000), summary_at = now(),
    topic = coalesce(nullif(btrim(p_topic), ''), topic),
    title = coalesce(nullif(left(btrim(coalesce(p_title, '')), 120), ''), title),
    closed_at = coalesce(closed_at, now())
  where id = s.id;
  if length(btrim(coalesce(p_question, ''))) >= 5 then
    insert into public.consult_knowledge (session_id, topic, question_summary, situation, advice, card_slugs, norm)
    values (s.id, nullif(btrim(p_topic), ''), left(btrim(p_question), 600), left(btrim(coalesce(p_situation, '')), 800), left(btrim(coalesce(p_advice, '')), 1200),
            coalesce(p_cards, '{}'), public._consult_norm(coalesce(p_topic, '') || ' ' || p_question || ' ' || coalesce(p_situation, '')))
    on conflict (session_id) do nothing;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

/** Các buổi tư vấn tương tự (độ giống chữ + số lá trùng) để làm ngữ cảnh tham khảo. */
create function public.system_consult_similar(p_secret text, p_query text, p_cards text[], p_limit int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := public._consult_norm(p_query);
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  if length(v_q) < 3 then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(r) - 'score' order by r.score desc) from (
      select k.topic, k.question_summary, k.situation, k.advice, k.card_slugs,
             extensions.similarity(k.norm, v_q) + 0.08 * coalesce(cardinality(array(select unnest(k.card_slugs) intersect select unnest(coalesce(p_cards, '{}')))), 0) as score
      from public.consult_knowledge k
      order by score desc limit least(greatest(p_limit, 1), 5)
    ) r where r.score >= 0.22), '[]'::jsonb);
end;
$$;

-- ── Quyền gọi hàm ────────────────────────────────────────────
revoke execute on function
  public._consult_norm(text), public._consult_state(public.consult_sessions), public._consult_json(public.consult_sessions), public._consult_owned(text, uuid)
  from public, anon, authenticated;
revoke execute on function
  public.app_consult_config(), public.app_consult_create_order(text, text), public.app_consult_list(text), public.app_consult_get(text, uuid),
  public.app_consult_start(text, uuid, text), public.app_consult_begin_turn(text, uuid, text),
  public.app_consult_end_turn(text, uuid, jsonb, boolean, boolean, jsonb, text, text), public.app_consult_abort_turn(text, uuid, bigint),
  public.app_consult_close(text, uuid), public.system_consult_due(text, int), public.system_consult_transcript(text, uuid),
  public.system_consult_store(text, uuid, text, text, text, text, text, text, text[]), public.system_consult_similar(text, text, text[], int)
  from public;
grant execute on function
  public.app_consult_config(), public.app_consult_create_order(text, text), public.app_consult_list(text), public.app_consult_get(text, uuid),
  public.app_consult_start(text, uuid, text), public.app_consult_begin_turn(text, uuid, text),
  public.app_consult_end_turn(text, uuid, jsonb, boolean, boolean, jsonb, text, text), public.app_consult_abort_turn(text, uuid, bigint),
  public.app_consult_close(text, uuid), public.system_consult_due(text, int), public.system_consult_transcript(text, uuid),
  public.system_consult_store(text, uuid, text, text, text, text, text, text, text[]), public.system_consult_similar(text, text, text[], int)
  to anon, authenticated;
