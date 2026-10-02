"use server";

import { z } from "zod";
import { getSession } from "@/lib/auth";
import { ensureAiIdentity } from "@/lib/ai/identity";
import { buildTarotUserPrompt, TAROT_SYSTEM_PROMPT, type PromptCard } from "@/lib/ai/tarot-prompt";
import { getAllCards, getMeanings, meaningKey } from "@/lib/data/cards";
import { getSpreadBySlug, getTopics } from "@/lib/data/reference";
import { GeminiError, geminiGenerate, geminiModel } from "@/lib/gemini";
import { db } from "@/lib/supabase/server";
import { ENABLE_REVERSED } from "@/lib/site";
import { drawCards } from "@/lib/tarot/draw";
import { cardSymbol } from "@/lib/tarot/symbol";

export type AiCard = { slug: string; nameEn: string; nameVi: string; symbol: string; reversed: boolean; position: string };

export type AskResult =
  | { ok: true; id: string; remaining: number | null; cards: AiCard[] }
  | { ok: false; code: "login" | "limit" | "rate" | "ip" | "invalid" | "error"; error: string };

export type InterpretResult = { ok: true; answer: string } | { ok: false; error: string };

const questionSchema = z.string().trim().min(3, "Hãy nhập câu hỏi dài hơn một chút nhé").max(500, "Câu hỏi tối đa 500 ký tự");

const ASK_ERRORS: Record<string, string> = {
  rate: "Bạn hỏi hơi nhanh rồi 🌙 Hãy đợi khoảng một phút rồi hỏi tiếp nhé.",
  ip: "Thiết bị/mạng của bạn đã dùng hết lượt hỏi miễn phí hôm nay. Hãy đăng nhập hoặc nâng cấp để hỏi tiếp.",
  invalid: "Câu hỏi chưa hợp lệ. Vui lòng thử lại.",
};

/** Bước 1: kiểm tra hạn mức, rút 3 lá (code rút ngẫu nhiên — AI không được tự chọn lá) và ghi câu hỏi. */
export async function askAiAction(question: string): Promise<AskResult> {
  const parsed = questionSchema.safeParse(question);
  if (!parsed.success) return { ok: false, code: "invalid", error: parsed.error.issues[0].message };

  // Khách xem được trang nhưng phải có tài khoản mới hỏi AI (tránh tốn lượt Gemini cho người chưa đăng ký).
  if (!(await getSession())) return { ok: false, code: "login", error: "Bạn cần đăng ký / đăng nhập để hỏi AI Tarot." };

  const id = await ensureAiIdentity();
  const [spread, allCards] = await Promise.all([getSpreadBySlug("3-la"), getAllCards()]);
  if (!spread) return { ok: false, code: "error", error: "Chưa cấu hình kiểu trải 3 lá." };

  const picks = drawCards(
    allCards.map((c) => c.slug),
    spread.positions.length,
    ENABLE_REVERSED,
  );
  const drawn = picks.map((p, i) => ({ slug: p.slug, reversed: p.reversed, position: spread.positions[i].name }));

  const { data, error } = await db().rpc("app_ai_begin", {
    p_token: id.token,
    p_anon: id.anon,
    p_ip: id.token ? "" : id.ip,
    p_question: parsed.data,
    p_cards: drawn,
    p_model: geminiModel(),
  });
  if (error) {
    console.error("app_ai_begin:", error.message);
    return { ok: false, code: "error", error: "Chưa gửi được câu hỏi, vui lòng thử lại." };
  }
  const res = data as unknown as { id?: string; remaining?: number | null; error?: string };
  if (!res.id) {
    const code = (res.error === "limit" || res.error === "rate" || res.error === "ip" ? res.error : "invalid") as "limit" | "rate" | "ip" | "invalid";
    return { ok: false, code, error: code === "limit" ? "Bạn đã dùng hết lượt hỏi hôm nay." : ASK_ERRORS[code] };
  }

  const bySlug = new Map(allCards.map((c) => [c.slug, c]));
  const cards: AiCard[] = drawn.map((d) => {
    const c = bySlug.get(d.slug)!;
    return { slug: c.slug, nameEn: c.nameEn, nameVi: c.nameVi, symbol: cardSymbol(c), reversed: d.reversed, position: d.position };
  });
  return { ok: true, id: res.id, remaining: res.remaining ?? null, cards };
}

/** Bước 2 (sau khi người dùng lật đủ 3 lá): nhờ Gemini luận giải, lưu vào lịch sử. Lỗi AI thì hoàn lại lượt hỏi. */
export async function interpretAiAction(chatId: string): Promise<InterpretResult> {
  if (!/^[0-9a-f-]{36}$/i.test(chatId)) return { ok: false, error: "Yêu cầu không hợp lệ." };
  if (!(await getSession())) return { ok: false, error: "Bạn cần đăng nhập để tiếp tục." };
  const id = await ensureAiIdentity();

  const { data: chatData } = await db().rpc("app_ai_get", { p_id: chatId, p_token: id.token, p_anon: id.anon });
  const chat = chatData as unknown as { question: string; cards: { slug: string; reversed: boolean; position: string }[]; answer: string | null } | null;
  if (!chat) return { ok: false, error: "Không tìm thấy câu hỏi này." };
  if (chat.answer) return { ok: true, answer: chat.answer }; // đã luận giải rồi (bấm lại / tải lại)

  const [allCards, topics] = await Promise.all([getAllCards(), getTopics()]);
  const bySlug = new Map(allCards.map((c) => [c.slug, c]));
  const meanings = await getMeanings(chat.cards.map((c) => c.slug));
  const promptCards: PromptCard[] = chat.cards.map((d) => {
    const card = bySlug.get(d.slug)!;
    const byTopic: Record<string, string> = {};
    for (const t of topics) {
      const text = meanings.get(meaningKey(d.slug, t.key, d.reversed ? "reversed" : "upright"));
      if (text) byTopic[t.key === "general" ? "Ý nghĩa chung" : t.name] = text;
    }
    return { position: d.position, nameEn: card.nameEn, nameVi: card.nameVi, reversed: d.reversed, keywords: d.reversed ? card.keywordsReversed : card.keywordsUpright, meanings: byTopic };
  });

  try {
    const answer = await geminiGenerate({
      system: TAROT_SYSTEM_PROMPT,
      user: buildTarotUserPrompt(chat.question, promptCards),
      maxTokens: Number(process.env.GEMINI_MAX_TOKENS) || 900,
    });
    await db().rpc("app_ai_finish", { p_id: chatId, p_token: id.token, p_anon: id.anon, p_answer: answer, p_model: geminiModel() });
    return { ok: true, answer };
  } catch (e) {
    console.error("interpretAi:", e instanceof Error ? e.message : e);
    await db().rpc("app_ai_fail", { p_id: chatId, p_token: id.token, p_anon: id.anon }); // hoàn lại lượt hỏi
    const blocked = e instanceof GeminiError && e.blocked;
    return {
      ok: false,
      error: blocked
        ? "Mình chưa thể luận giải câu hỏi này. Bạn thử diễn đạt lại theo hướng khác nhé (lượt hỏi chưa bị trừ)."
        : "AI đang bận, chưa luận giải được. Lượt hỏi của bạn chưa bị trừ — hãy gửi lại câu hỏi sau ít phút nhé.",
    };
  }
}
