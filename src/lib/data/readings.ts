import "server-only";
import { db, unwrap } from "@/lib/supabase/server";
import { secureRandomInt, type Pick } from "@/lib/tarot/draw";
import { buildReading } from "@/lib/tarot/reading";
import type { Spread, Topic } from "@/lib/tarot/types";
import { getAllCards, getMeanings, meaningKey } from "./cards";

export async function resolveReading(spread: Spread, topic: Topic, picks: Pick[]) {
  const cards = await getAllCards();
  const bySlug = new Map(cards.map((c) => [c.slug, c]));
  const meanings = await getMeanings(
    picks.map((p) => p.slug),
    [topic.key],
  );
  return buildReading(spread, topic, picks, bySlug, (slug, reversed) =>
    meanings.get(meaningKey(slug, topic.key, reversed ? "reversed" : "upright")),
  );
}

const ID_ALPHABET = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newReadingId() {
  return Array.from({ length: 10 }, () => ID_ALPHABET[secureRandomInt(ID_ALPHABET.length)]).join("");
}

export type SavedReading = { id: string; spread: string; topic: string; cards: Pick[]; createdAt: string };

export async function saveReading(spread: string, topic: string, cards: Pick[]): Promise<string> {
  const id = newReadingId();
  const { error } = await db().from("readings").insert({ id, spread, topic, cards });
  if (error) throw new Error(`Không lưu được kết quả: ${error.message}`);
  return id;
}

export async function getSavedReading(id: string): Promise<SavedReading | null> {
  if (!/^[A-Za-z0-9]{10}$/.test(id)) return null;
  const row = unwrap(
    await db().from("readings").select("id, spread, topic, cards, created_at").eq("id", id).maybeSingle(),
    "kết quả rút bài",
  );
  if (!row) return null;
  return { id: row.id, spread: row.spread, topic: row.topic, cards: row.cards as Pick[], createdAt: row.created_at };
}

export type HistoryReading = { id: string; spread: string; topic: string; cards: Pick[]; created_at: string };

/** Lưu lần rút bài cho người đang đăng nhập (trang "Lịch sử xem bài"). Trả về id, hoặc null nếu chưa đăng nhập / lỗi. */
export async function saveReadingForUser(token: string, spread: string, topic: string, cards: Pick[]): Promise<string | null> {
  const id = newReadingId();
  const { data, error } = await db().rpc("app_save_reading", { p_token: token, p_id: id, p_spread: spread, p_topic: topic, p_cards: cards });
  if (error) {
    console.error("app_save_reading:", error.message);
    return null;
  }
  return data ? id : null;
}

export async function getMyReadings(token: string, limit = 50): Promise<HistoryReading[]> {
  const { data, error } = await db().rpc("app_my_readings", { p_token: token, p_limit: limit });
  if (error) throw new Error(`Không đọc được lịch sử xem bài: ${error.message}`);
  return data as unknown as HistoryReading[];
}
