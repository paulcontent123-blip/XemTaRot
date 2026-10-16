import "server-only";
import { buildConsultUserPrompt, CONSULT_SUMMARY_PROMPT, CONSULT_SYSTEM_PROMPT, type ConsultPromptCard } from "@/lib/ai/consult-prompt";
import type { ConsultDetail, ConsultSession } from "@/lib/consult";
import { getAllCards, getMeanings, meaningKey } from "@/lib/data/cards";
import { getConsultIntakeRounds, getMyConsult } from "@/lib/data/consult";
import { getSpreadBySlug, getSpreads, getTopics } from "@/lib/data/reference";
import { GeminiError, geminiGenerate } from "@/lib/gemini";
import { serverSecret } from "@/lib/server-secret";
import { ENABLE_REVERSED } from "@/lib/site";
import { db } from "@/lib/supabase/server";
import { drawCards } from "@/lib/tarot/draw";

/** Tối đa bao nhiêu lần rút bài trong một phiên (lần đầu + các lá làm rõ). */
const MAX_DRAWS = 3;
const FALLBACK_SPREAD = "3-la";

type StoredCard = { slug: string; reversed: boolean; position: string; draw: number };
type TurnMessage = { id: number; role: "user" | "reader"; kind: string; content: string };
type BeginResult = { ok?: true; error?: string; msg_id?: number; session?: ConsultSession & { cards: StoredCard[]; intake_used: number }; messages?: TurnMessage[] };
type Action = "ask" | "draw" | "answer" | "clarify" | "decline";
type Directive = { action: Action; message: string; spread?: string; topic?: string; title?: string };

export type TurnResult = { ok: true; detail: ConsultDetail } | { ok: false; error: string };

const ERRORS: Record<string, string> = {
  not_found: "Không tìm thấy phiên tư vấn này.",
  state: "Phiên tư vấn đã kết thúc hoặc chưa bắt đầu.",
  invalid: "Tin nhắn chưa hợp lệ (tối đa 800 ký tự).",
  busy: "Reader đang trả lời bạn, vui lòng đợi một chút nhé.",
  limit: "Cuộc trò chuyện đã đạt giới hạn số tin nhắn của một phiên.",
};

const TURN_FAILED = "Reader đang bận, chưa trả lời được. Câu hỏi của bạn chưa bị trừ — hãy gửi lại sau ít phút nhé.";
const TURN_BLOCKED = "Mình chưa thể tư vấn nội dung này. Bạn thử diễn đạt lại theo hướng khác nhé (câu hỏi chưa bị trừ).";

const ACTIONS: Action[] = ["ask", "draw", "answer", "clarify", "decline"];

/** Đọc JSON từ phản hồi (bỏ hàng rào ``` nếu có). null nếu không đọc được. */
function parseJson<T>(raw: string): T | null {
  const text = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  try {
    return JSON.parse(text) as T;
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]) as T;
    } catch {
      return null;
    }
  }
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function toDirective(raw: string, fallback: Action): Directive | null {
  const j = parseJson<Record<string, unknown>>(raw);
  if (!j || typeof j !== "object") {
    const text = raw.trim();
    return text ? { action: fallback, message: text.slice(0, 6000) } : null;
  }
  const message = str(j.message, 6000);
  if (!message) return null;
  const action = ACTIONS.includes(j.action as Action) ? (j.action as Action) : fallback;
  return { action, message, spread: str(j.spread, 60) || undefined, topic: str(j.topic, 40) || undefined, title: str(j.title, 120) || undefined };
}

const cardLine = (c: { position: string; nameEn: string; reversed: boolean }) => `${c.position}: ${c.nameEn}${c.reversed ? " (ngược)" : ""}`;

/** Lá + ý nghĩa tham khảo (chung + chủ đề của phiên) từ database. */
async function promptCards(stored: StoredCard[], topic: string | null): Promise<ConsultPromptCard[]> {
  if (!stored.length) return [];
  const [all, topics] = await Promise.all([getAllCards(), getTopics()]);
  const bySlug = new Map(all.map((c) => [c.slug, c]));
  const meanings = await getMeanings(stored.map((c) => c.slug), ["general", ...(topic ? [topic] : [])]);
  const topicName = new Map(topics.map((t) => [t.key, t.name]));
  return stored.flatMap((s) => {
    const card = bySlug.get(s.slug);
    if (!card) return [];
    const byTopic: Record<string, string> = {};
    for (const key of ["general", ...(topic ? [topic] : [])]) {
      const text = meanings.get(meaningKey(s.slug, key, s.reversed ? "reversed" : "upright"));
      if (text) byTopic[key === "general" ? "Ý nghĩa chung" : (topicName.get(key) ?? key)] = text;
    }
    return [{ position: s.position, nameEn: card.nameEn, nameVi: card.nameVi, reversed: s.reversed, keywords: s.reversed ? card.keywordsReversed : card.keywordsUpright, meanings: byTopic }];
  });
}

async function similarNotes(query: string, slugs: string[]) {
  const { data, error } = await db().rpc("system_consult_similar", { p_secret: serverSecret(), p_query: query.slice(0, 700), p_cards: slugs, p_limit: 3 });
  if (error) {
    console.error("system_consult_similar:", error.message);
    return [];
  }
  return (data ?? []) as unknown as { topic: string | null; question_summary: string; situation: string | null; advice: string | null }[];
}

/** Bước làm rõ của reader thật: hỏi lại → rút bài (code rút ngẫu nhiên) → luận giải bằng ý nghĩa trong database → trả lời hỏi tiếp. */
export async function runConsultTurn(token: string, sessionId: string, text: string): Promise<TurnResult> {
  const { data, error } = await db().rpc("app_consult_begin_turn", { p_token: token, p_id: sessionId, p_text: text });
  if (error) {
    console.error("app_consult_begin_turn:", error.message);
    return { ok: false, error: "Chưa gửi được tin nhắn, vui lòng thử lại." };
  }
  const begin = data as unknown as BeginResult;
  if (!begin.ok || !begin.session || !begin.messages || !begin.msg_id) return { ok: false, error: ERRORS[begin.error ?? ""] ?? ERRORS.state };
  const msgId = begin.msg_id;

  try {
    const session = begin.session;
    const stored = session.cards ?? [];
    const message = begin.messages.at(-1)?.content ?? text;
    const history = begin.messages.slice(0, -1).map((m) => ({ role: m.role, text: m.content }));

    const [spreads, topics, intakeCap, allCards] = await Promise.all([getSpreads(), getTopics(), getConsultIntakeRounds(), getAllCards()]);
    const draws = new Set(stored.map((c) => c.draw)).size;
    const hasCards = stored.length > 0;
    const intakeLeft = Math.max(intakeCap - session.intake_used, 0);
    const drawsLeft = Math.max(MAX_DRAWS - draws, 0);
    const allowed: Action[] = ["decline", ...(intakeLeft > 0 ? (["ask"] as Action[]) : []), ...(hasCards ? (["answer"] as Action[]) : (["draw"] as Action[])), ...(hasCards && drawsLeft > 0 ? (["clarify"] as Action[]) : [])];

    const userText = history.filter((h) => h.role === "user").slice(-3).map((h) => h.text).concat(message).join(" ");
    const similar = await similarNotes(userText, stored.map((c) => c.slug));
    const baseInput = {
      topics: topics.map((t) => ({ key: t.key, name: t.name })),
      spreads: spreads.filter((s) => s.positions.length >= 1 && s.positions.length <= 7).map((s) => ({ slug: s.slug, name: s.name, positions: s.positions.map((p) => p.name) })),
      limits: { intakeLeft, hasCards, drawsLeft, questionsLeft: session.max_questions - session.questions_used, allowed },
      history,
      message,
      similar,
    };

    const ask = async (cards: ConsultPromptCard[], forced?: "answer", maxTokens = 1800) => {
      const raw = await geminiGenerate({ system: CONSULT_SYSTEM_PROMPT, user: buildConsultUserPrompt({ ...baseInput, cards, forced }), maxTokens, temperature: 0.8, json: true });
      return toDirective(raw, forced ? "answer" : hasCards ? "answer" : "ask");
    };

    let d = await ask(await promptCards(stored, session.topic));
    if (!d) throw new GeminiError("Phản hồi rỗng");

    // Chặn lựa chọn không được phép (hết lượt hỏi lại, chưa có lá…) bằng cách chuyển sang bước hợp lệ gần nhất.
    if (!allowed.includes(d.action)) {
      if (!hasCards) d = { ...d, action: "draw", message: "Mình đã có đủ thông tin để bắt đầu rút bài cho bạn nhé.", spread: d.spread };
      else if (d.action === "ask") d = { ...d, action: "answer", message: "" };
      else d = { ...d, action: "answer", message: "" };
    }

    const topicKey = d.topic && topics.some((t) => t.key === d!.topic) ? d.topic : undefined;
    const msgs: { kind: string; content: string; cards?: StoredCard[] }[] = [];
    let counted = false;
    let intake = false;
    let newCards: StoredCard[] = [];

    if (d.action === "decline") {
      msgs.push({ kind: "text", content: d.message });
    } else if (d.action === "ask") {
      msgs.push({ kind: "intake", content: d.message });
      intake = true;
    } else if (d.action === "answer") {
      let answer = d.message;
      if (!answer) {
        const forced = await ask(await promptCards(stored, topicKey ?? session.topic), "answer");
        if (!forced?.message) throw new GeminiError("Phản hồi rỗng");
        answer = forced.message;
      }
      msgs.push({ kind: "answer", content: answer });
      counted = true;
    } else {
      // draw | clarify: rút bài bằng code (không để AI tự chọn lá), rồi luận giải ngay.
      const drawNo = draws + 1;
      const used = new Set(stored.map((c) => c.slug));
      const deck = allCards.map((c) => c.slug).filter((s) => !used.has(s));
      let positions: string[];
      if (d.action === "clarify") positions = ["Lá làm rõ"];
      else {
        const spread = (d.spread && (await getSpreadBySlug(d.spread))) || (await getSpreadBySlug(FALLBACK_SPREAD)) || spreads[0];
        positions = spread.positions.map((p) => p.name);
      }
      newCards = drawCards(deck, positions.length, ENABLE_REVERSED).map((p, i) => ({ slug: p.slug, reversed: p.reversed, position: positions[i], draw: drawNo }));
      const all = [...stored, ...newCards];
      const names = new Map(allCards.map((c) => [c.slug, c.nameEn]));
      msgs.push({ kind: "text", content: d.message });
      msgs.push({ kind: "cards", content: `Các lá vừa rút: ${newCards.map((c) => cardLine({ position: c.position, nameEn: names.get(c.slug) ?? c.slug, reversed: c.reversed })).join("; ")}`, cards: newCards });

      const reading = await ask(await promptCards(all, topicKey ?? session.topic), "answer");
      if (!reading?.message) throw new GeminiError("Phản hồi rỗng");
      msgs.push({ kind: d.action === "draw" ? "reading" : "answer", content: reading.message });
      counted = true;
    }

    const { error: endErr } = await db().rpc("app_consult_end_turn", {
      p_token: token,
      p_id: sessionId,
      p_msgs: msgs,
      p_counted: counted,
      p_intake: intake,
      p_cards: newCards,
      p_topic: topicKey ?? "",
      p_title: d.title ?? "",
    });
    if (endErr) throw new Error(endErr.message);

    const detail = await getMyConsult(token, sessionId);
    if (!detail) throw new Error("Không đọc lại được phiên");
    return { ok: true, detail };
  } catch (e) {
    console.error("consultTurn:", e instanceof Error ? e.message : e);
    await db().rpc("app_consult_abort_turn", { p_token: token, p_id: sessionId, p_msg_id: msgId });
    return { ok: false, error: e instanceof GeminiError && e.blocked ? TURN_BLOCKED : TURN_FAILED };
  }
}

type SummaryJson = { title?: string; topic?: string; question?: string; situation?: string; advice?: string; summary?: string };

/**
 * Tổng hợp một phiên đã kết thúc: bản tóm tắt cho khách + bản ẩn danh vào kho tri thức. Idempotent; thất bại thì để lại cho lần sau (tối đa 5 lần).
 * Trả về bản tóm tắt (hoặc null nếu chưa làm được / đã có).
 */
export async function summarizeConsult(sessionId: string): Promise<string | null> {
  const secret = serverSecret();
  const { data, error } = await db().rpc("system_consult_transcript", { p_secret: secret, p_id: sessionId });
  if (error || !data) return null;
  const t = data as unknown as { cards: StoredCard[]; topic: string | null; messages: { role: string; kind: string; content: string }[] };

  try {
    const [topics, allCards] = await Promise.all([getTopics(), getAllCards()]);
    const names = new Map(allCards.map((c) => [c.slug, c.nameEn]));
    const talk = t.messages.map((m) => `[${m.role === "user" ? "Khách" : "Reader"}]: ${m.content}`).join("\n").slice(-14000);
    const cardsText = t.cards.map((c) => cardLine({ position: c.position, nameEn: names.get(c.slug) ?? c.slug, reversed: c.reversed })).join("; ") || "(chưa rút lá nào)";
    const raw = await geminiGenerate({
      system: CONSULT_SUMMARY_PROMPT,
      user: `<chu_de>\n${topics.map((x) => `- ${x.key}: ${x.name}`).join("\n")}\n</chu_de>\n\n<la_bai>\n${cardsText}\n</la_bai>\n\n<hoi_thoai>\n${talk}\n</hoi_thoai>`,
      maxTokens: 1400,
      temperature: 0.3,
      json: true,
    });
    const j = parseJson<SummaryJson>(raw);
    const summary = str(j?.summary, 3000);
    if (!j || !summary) throw new Error("Tóm tắt rỗng");
    const topic = topics.some((x) => x.key === j.topic) ? (j.topic as string) : (t.topic ?? "");
    const stored = await db().rpc("system_consult_store", {
      p_secret: secret,
      p_id: sessionId,
      p_topic: topic,
      p_title: str(j.title, 120),
      p_question: str(j.question, 600),
      p_situation: str(j.situation, 800),
      p_advice: str(j.advice, 1200),
      p_summary: summary,
      p_cards: t.cards.map((c) => c.slug),
    });
    if (stored.error) throw new Error(stored.error.message);
    return summary;
  } catch (e) {
    console.error("summarizeConsult:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Tóm tắt các phiên đã kết thúc mà chưa tóm tắt (việc định kỳ). Trả về số phiên đã tóm tắt. */
export async function summarizeDueConsults(limit = 5): Promise<number> {
  const { data, error } = await db().rpc("system_consult_due", { p_secret: serverSecret(), p_limit: limit });
  if (error) {
    console.error("system_consult_due:", error.message);
    return 0;
  }
  let n = 0;
  for (const row of (data ?? []) as unknown as { id: string }[]) if (await summarizeConsult(row.id)) n++;
  return n;
}
