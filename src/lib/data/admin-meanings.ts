import "server-only";
import { db, unwrap } from "@/lib/supabase/server";
import type { Orientation } from "@/lib/data/cards";

export type AdminMeaning = {
  cardSlug: string;
  topic: string;
  orientation: Orientation;
  content: string;
  updatedAt: string;
};

export const ORIENTATION_LABEL: Record<Orientation, string> = { upright: "Xuôi", reversed: "Ngược" };

export const isOrientation = (v: unknown): v is Orientation => v === "upright" || v === "reversed";

/** Toàn bộ lời giải (tối đa 78 × 5 × 2 = 780 dòng) — lọc/tìm kiếm/phân trang làm trong bộ nhớ. */
export async function getAllMeanings(): Promise<AdminMeaning[]> {
  const rows = unwrap(
    await db().from("card_meanings").select("card_slug, topic, orientation, content, updated_at").order("updated_at", { ascending: false }),
    "bảng card_meanings",
  );
  return rows.map((r) => ({
    cardSlug: r.card_slug,
    topic: r.topic,
    orientation: r.orientation as Orientation,
    content: r.content,
    updatedAt: r.updated_at,
  }));
}

export async function getMeaning(cardSlug: string, topic: string, orientation: Orientation): Promise<AdminMeaning | null> {
  const { data, error } = await db()
    .from("card_meanings")
    .select("card_slug, topic, orientation, content, updated_at")
    .eq("card_slug", cardSlug)
    .eq("topic", topic)
    .eq("orientation", orientation)
    .maybeSingle();
  if (error) throw new Error(`Không đọc được lời giải: ${error.message}`);
  return data
    ? { cardSlug: data.card_slug, topic: data.topic, orientation: data.orientation as Orientation, content: data.content, updatedAt: data.updated_at }
    : null;
}
