import "server-only";
import { cache } from "react";
import { db, unwrap } from "@/lib/supabase/server";
import type { TarotCard } from "@/lib/tarot/types";

export type Orientation = "upright" | "reversed";

export const getAllCards = cache(async (): Promise<TarotCard[]> => {
  const rows = unwrap(
    await db().from("cards").select("*, suit_info:suits(*)").order("sort_order"),
    "bảng cards",
  );
  return rows.map((r) => ({
    slug: r.slug,
    sortOrder: r.sort_order,
    arcana: r.arcana as TarotCard["arcana"],
    suit: r.suit_info
      ? {
          key: r.suit_info.key,
          nameEn: r.suit_info.name_en,
          nameVi: r.suit_info.name_vi,
          element: r.suit_info.element,
          theme: r.suit_info.theme,
        }
      : null,
    number: r.number,
    nameEn: r.name_en,
    nameVi: r.name_vi,
    keywordsUpright: r.keywords_upright,
    keywordsReversed: r.keywords_reversed,
    imageUrl: r.image_url,
    summary: r.summary,
  }));
});

export async function getCardBySlug(slug: string) {
  return (await getAllCards()).find((c) => c.slug === slug) ?? null;
}

/** Key: `${slug}:${topic}:${orientation}` → nội dung luận giải. */
export type MeaningMap = Map<string, string>;

export function meaningKey(slug: string, topic: string, orientation: Orientation) {
  return `${slug}:${topic}:${orientation}`;
}

/** Lời giải của các lá. Không truyền `topics` thì lấy mọi chủ đề. */
export async function getMeanings(slugs: string[], topics?: string[]): Promise<MeaningMap> {
  const map: MeaningMap = new Map();
  if (slugs.length === 0) return map;
  let q = db().from("card_meanings").select("card_slug, topic, orientation, content").in("card_slug", slugs);
  if (topics) q = q.in("topic", topics);
  for (const m of unwrap(await q, "bảng card_meanings")) {
    map.set(meaningKey(m.card_slug, m.topic, m.orientation as Orientation), m.content);
  }
  return map;
}

/** Toàn bộ lời giải của một lá (dedupe giữa generateMetadata và page). */
export const getCardMeanings = cache((slug: string) => getMeanings([slug]));

/** Các lá đã có ít nhất một đoạn lời giải — lá chưa có nội dung sẽ noindex và không vào sitemap. */
export const getCardSlugsWithContent = cache(async (): Promise<Set<string>> => {
  const rows = unwrap(await db().from("card_meanings").select("card_slug"), "bảng card_meanings");
  return new Set(rows.map((m) => m.card_slug));
});
