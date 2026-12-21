"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { getAllCards } from "@/lib/data/cards";
import { getSession, getSessionToken } from "@/lib/auth";
import { getMyPlan } from "@/lib/data/payments";
import { resolveReading, saveReading, saveReadingForUser } from "@/lib/data/readings";
import { GUEST_DRAW_COOKIE } from "@/lib/login-hint";
import { rateLimit } from "@/lib/rate-limit";
import { getSpreadBySlug, getTopicBySlug } from "@/lib/data/reference";
import { ENABLE_REVERSED } from "@/lib/site";
import { drawCards } from "@/lib/tarot/draw";
import type { Reading } from "@/lib/tarot/reading";

/** savedId: có khi người rút đã đăng nhập — kết quả tự lưu vào lịch sử xem bài của họ. guest: lượt rút thử miễn phí của khách chưa đăng nhập (không lưu lịch sử). */
export type DrawResult = { ok: true; reading: Reading; savedId?: string; guest?: boolean } | { ok: false; error: string; needLogin?: boolean; needVip?: boolean };

/** Chủ đề VIP chỉ dành cho nhân sự (admin/editor) và thành viên đang dùng gói VIP Reader. */
const VIP_PLAN = "vip-reader";
async function hasVipAccess(session: Awaited<ReturnType<typeof getSession>>) {
  if (!session) return false;
  if (session.role !== "user") return true;
  return (await getMyPlan())?.plan_slug === VIP_PLAN;
}

/** Quyền xem một chủ đề: trang chủ đề VIP dùng để quyết định hiện khóa hay hiện công cụ rút bài. */
export async function topicAccessAction(topicSlug: string): Promise<{ loggedIn: boolean; allowed: boolean }> {
  const session = await getSession();
  const topic = await getTopicBySlug(topicSlug);
  return { loggedIn: !!session, allowed: !topic?.isPremium || (await hasVipAccess(session)) };
}

/** Rút bài phía server để client không tự chọn lá và không cần tải toàn bộ lời giải. */
export async function drawReadingAction(input: { spread: string; topic: string }): Promise<DrawResult> {
  // Khách chưa đăng nhập được rút thử 1 lần (đánh dấu bằng cookie ở thiết bị + giới hạn 3 lượt/ngày theo IP để chống lách bằng xóa cookie).
  const session = await getSession();
  const store = await cookies();
  const topicRow = await getTopicBySlug(input.topic);
  if (topicRow?.isPremium && !(await hasVipAccess(session))) {
    return { ok: false, error: "Chủ đề này dành cho thành viên VIP.", needVip: true, needLogin: !session };
  }
  if (!session) {
    if (store.has(GUEST_DRAW_COOKIE) || !(await rateLimit("guest-draw", 3, 86400))) {
      return { ok: false, error: "Bạn đã dùng lượt rút thử miễn phí. Vui lòng đăng ký / đăng nhập để rút tiếp.", needLogin: true };
    }
  }
  const [spread, topic] = await Promise.all([getSpreadBySlug(input.spread), getTopicBySlug(input.topic)]);
  if (!spread || !topic) return { ok: false, error: "Kiểu trải bài hoặc chủ đề không hợp lệ." };

  const deck = (await getAllCards()).map((c) => c.slug);
  const picks = drawCards(deck, spread.positions.length, ENABLE_REVERSED);
  const token = await getSessionToken();
  const savedId = token ? await saveReadingForUser(token, spread.slug, topic.slug, picks) : null;
  const reading = await resolveReading(spread, topic, picks);
  if (session) return { ok: true, reading, savedId: savedId ?? undefined };

  // Dùng hết lượt rút thử: đánh dấu thiết bị (cookie đọc được ở trình duyệt để báo sớm, không cần bảo mật vì server còn giới hạn theo IP).
  store.set(GUEST_DRAW_COOKIE, "1", { maxAge: 60 * 60 * 24 * 365, path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  return { ok: true, reading, guest: true };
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
