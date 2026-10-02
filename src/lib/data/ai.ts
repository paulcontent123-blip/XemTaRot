import "server-only";
import type { AiIdentity } from "@/lib/ai/identity";
import { db } from "@/lib/supabase/server";

export type AiStatus = {
  plan: string | null;
  unlimited: boolean;
  limit: number | null;
  used: number;
  /** null = không giới hạn (chỉ có trần chống lạm dụng) */
  remaining: number | null;
};

export type AiHistoryItem = {
  id: string;
  question: string;
  cards: { slug: string; reversed: boolean; position: string }[];
  answer: string;
  created_at: string;
};

export async function getAiStatus(id: AiIdentity): Promise<AiStatus> {
  const { data, error } = await db().rpc("app_ai_status", { p_token: id.token, p_anon: id.anon });
  if (error) throw new Error(`Không đọc được hạn mức AI: ${error.message}`);
  return data as unknown as AiStatus;
}

/** Các câu hỏi đã có trả lời của hôm nay (cũ → mới) để khôi phục khung chat khi tải lại trang. */
export async function getAiHistory(id: AiIdentity, limit = 20): Promise<AiHistoryItem[]> {
  const { data, error } = await db().rpc("app_ai_history", { p_token: id.token, p_anon: id.anon, p_limit: limit });
  if (error) throw new Error(`Không đọc được lịch sử chat: ${error.message}`);
  return data as unknown as AiHistoryItem[];
}

export type MyAiChat = { id: string; question: string; cards: { slug: string; reversed: boolean; position: string }[]; answer: string; created_at: string };

/** Mọi câu hỏi AI Tarot đã có trả lời của người đang đăng nhập (mới nhất trước), cho trang Lịch sử xem bài. */
export async function getMyAiChats(token: string, limit = 100): Promise<MyAiChat[]> {
  const { data, error } = await db().rpc("app_my_ai_chats", { p_token: token, p_limit: limit });
  if (error) throw new Error(`Không đọc được lịch sử AI Tarot: ${error.message}`);
  return data as unknown as MyAiChat[];
}
