"use server";

import { z } from "zod";
import { getAllCards } from "@/lib/data/cards";
import { getSession, getSessionToken } from "@/lib/auth";
import { resolveReading, saveReading, saveReadingForUser } from "@/lib/data/readings";
import { getSpreadBySlug, getTopicBySlug } from "@/lib/data/reference";
import { ENABLE_REVERSED } from "@/lib/site";
import { drawCards } from "@/lib/tarot/draw";
import type { Reading } from "@/lib/tarot/reading";

/** savedId: có khi người rút đã đăng nhập — kết quả tự lưu vào lịch sử xem bài của họ. */
export type DrawResult = { ok: true; reading: Reading; savedId?: string } | { ok: false; error: string; needLogin?: boolean };

/** Rút bài phía server để client không tự chọn lá và không cần tải toàn bộ lời giải. */
export async function drawReadingAction(input: { spread: string; topic: string }): Promise<DrawResult> {
  // Khách xem được các trang nhưng phải có tài khoản mới rút bài.
  if (!(await getSession())) return { ok: false, error: "Bạn cần đăng ký / đăng nhập để rút bài.", needLogin: true };
  const [spread, topic] = await Promise.all([getSpreadBySlug(input.spread), getTopicBySlug(input.topic)]);
  if (!spread || !topic) return { ok: false, error: "Kiểu trải bài hoặc chủ đề không hợp lệ." };

  const deck = (await getAllCards()).map((c) => c.slug);
  const picks = drawCards(deck, spread.positions.length, ENABLE_REVERSED);
  const token = await getSessionToken();
  const savedId = token ? await saveReadingForUser(token, spread.slug, topic.slug, picks) : null;
  return { ok: true, reading: await resolveReading(spread, topic, picks), savedId: savedId ?? undefined };
}

const shareSchema = z.object({
  spread: z.string(),
  topic: z.string(),
  cards: z.array(z.object({ slug: z.string(), reversed: z.boolean() })).min(1).max(10),
});

export type ShareResult = { ok: true; path: string } | { ok: false; error: string };

export async function shareReadingAction(input: unknown): Promise<ShareResult> {
  const parsed = shareSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Dữ liệu không hợp lệ." };
  const { spread: spreadSlug, topic: topicSlug, cards } = parsed.data;

  const [spread, topic, allCards] = await Promise.all([getSpreadBySlug(spreadSlug), getTopicBySlug(topicSlug), getAllCards()]);
  const known = new Set(allCards.map((c) => c.slug));
  const slugs = cards.map((c) => c.slug);
  if (
    !spread ||
    !topic ||
    cards.length !== spread.positions.length ||
    slugs.some((s) => !known.has(s)) ||
    new Set(slugs).size !== slugs.length
  ) {
    return { ok: false, error: "Dữ liệu không hợp lệ." };
  }

  try {
    const id = await saveReading(spreadSlug, topicSlug, cards);
    return { ok: true, path: `/ket-qua/${id}` };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "Chưa lưu được kết quả, vui lòng thử lại sau." };
  }
}
