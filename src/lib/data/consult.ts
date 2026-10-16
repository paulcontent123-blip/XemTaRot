import "server-only";
import { getAllCards } from "@/lib/data/cards";
import { cardSymbol } from "@/lib/tarot/symbol";
import type { ConsultCard, ConsultConfig, ConsultDetail, ConsultMessage, ConsultSession } from "@/lib/consult";
import { db } from "@/lib/supabase/server";

type RawCard = { slug: string; reversed: boolean; position: string };
type RawMessage = Omit<ConsultMessage, "cards"> & { cards: RawCard[] | null };

/** Phí / thời lượng / số câu hỏi hiện hành (admin chỉnh trong site_settings). */
export async function getConsultConfig(): Promise<ConsultConfig> {
  const { data, error } = await db().rpc("app_consult_config");
  if (error) throw new Error(`Không đọc được cấu hình tư vấn: ${error.message}`);
  return data as unknown as ConsultConfig;
}

/** Số lượt Reader được hỏi lại khách trước khi rút bài. */
export async function getConsultIntakeRounds(): Promise<number> {
  const { data } = await db().from("site_settings").select("value").eq("key", "consult_intake_rounds").maybeSingle();
  const n = Number(data?.value);
  return Number.isInteger(n) && n >= 0 && n <= 6 ? n : 3;
}

/** Gắn tên + biểu tượng lá bài (từ database) vào danh sách lá lưu trong tin nhắn. */
export async function hydrateCards(raw: RawCard[] | null | undefined): Promise<ConsultCard[] | null> {
  if (!raw?.length) return null;
  const bySlug = new Map((await getAllCards()).map((c) => [c.slug, c]));
  return raw.flatMap((r) => {
    const c = bySlug.get(r.slug);
    return c ? [{ slug: r.slug, position: r.position, reversed: r.reversed, nameEn: c.nameEn, nameVi: c.nameVi, symbol: cardSymbol(c) }] : [];
  });
}

export async function toDetail(raw: { session: ConsultSession; messages: RawMessage[] }): Promise<ConsultDetail> {
  const messages: ConsultMessage[] = [];
  for (const m of raw.messages) messages.push({ ...m, cards: await hydrateCards(m.cards) });
  return { session: raw.session, messages };
}

export async function getMyConsults(token: string): Promise<ConsultSession[]> {
  const { data, error } = await db().rpc("app_consult_list", { p_token: token });
  if (error) throw new Error(`Không đọc được các phiên tư vấn: ${error.message}`);
  return data as unknown as ConsultSession[];
}

export async function getMyConsult(token: string, id: string): Promise<ConsultDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().rpc("app_consult_get", { p_token: token, p_id: id });
  if (error) throw new Error(`Không đọc được phiên tư vấn: ${error.message}`);
  return data ? toDetail(data as unknown as { session: ConsultSession; messages: RawMessage[] }) : null;
}
