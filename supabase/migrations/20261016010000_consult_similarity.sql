-- Tìm câu hỏi tương tự chính xác hơn: bỏ các từ đệm tiếng Việt phổ biến (không/có/nên/người…) khi chuẩn hóa văn bản,
-- và dùng word_similarity (câu hỏi ngắn so với bản tóm tắt dài) thay cho similarity.

create or replace function public._consult_norm(p_text text) returns text
language sql stable security definer set search_path = '' as $$
  select btrim(regexp_replace(
    regexp_replace(regexp_replace(lower(extensions.unaccent(coalesce(p_text, ''))), '[^a-z0-9]+', ' ', 'g'),
      '\m(co|khong|la|va|cua|nen|the|nao|de|cho|minh|ban|toi|nguoi|hoi|nhu|thi|se|duoc|mot|nhung|hay|voi|khi|o|tu|den|cung|nay|do|rat|dang|bi|vi|nhieu|it|hon|nua|roi|ma|lai|ra|vao|di|xem|giup)\M', ' ', 'g'),
    '\s+', ' ', 'g'));
$$;

-- Chuẩn hóa lại các bản đã lưu theo cách mới.
update public.consult_knowledge set norm = public._consult_norm(coalesce(topic, '') || ' ' || question_summary || ' ' || coalesce(situation, ''));

create or replace function public.system_consult_similar(p_secret text, p_query text, p_cards text[], p_limit int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := public._consult_norm(p_query);
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  if length(v_q) < 3 then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(r) - 'score' order by r.score desc) from (
      select k.topic, k.question_summary, k.situation, k.advice, k.card_slugs,
             extensions.word_similarity(v_q, k.norm) + 0.05 * coalesce(cardinality(array(select unnest(k.card_slugs) intersect select unnest(coalesce(p_cards, '{}')))), 0) as score
      from public.consult_knowledge k
      order by score desc limit least(greatest(p_limit, 1), 5)
    ) r where r.score >= 0.5), '[]'::jsonb);
end;
$$;
