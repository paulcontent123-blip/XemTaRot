"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runConsultTurn, summarizeConsult } from "@/lib/ai/consult-engine";
import { getSession, getSessionToken } from "@/lib/auth";
import { CONSULT_GREETING, type ConsultDetail, type ConsultSession } from "@/lib/consult";
import { getMyConsult, getMyConsults } from "@/lib/data/consult";
import type { PaymentOrder } from "@/lib/actions/payment";
import { db } from "@/lib/supabase/server";

export type ConsultResult<T = object> = ({ ok: true } & T) | { ok: false; error: string; needLogin?: boolean };

const LOGIN = "Vui lòng đăng nhập để sử dụng dịch vụ này.";
const NOT_FOUND = "Không tìm thấy phiên tư vấn này.";
const uuid = z.string().regex(/^[0-9a-f-]{36}$/i);

async function token() {
  return (await getSession()) ? ((await getSessionToken()) ?? "") : "";
}

/** Các phiên của khách (mới → cũ). */
export async function listConsultsAction(): Promise<ConsultResult<{ sessions: ConsultSession[] }>> {
  const t = await token();
  if (!t) return { ok: false, error: LOGIN, needLogin: true };
  return { ok: true, sessions: await getMyConsults(t) };
}

export async function getConsultAction(id: string): Promise<ConsultResult<{ detail: ConsultDetail }>> {
  const t = await token();
  if (!t) return { ok: false, error: LOGIN, needLogin: true };
  const detail = uuid.safeParse(id).success ? await getMyConsult(t, id) : null;
  return detail ? { ok: true, detail } : { ok: false, error: NOT_FOUND };
}

const ORDER_ERRORS: Record<string, string> = {
  no_account: "Hệ thống thanh toán đang được cập nhật. Vui lòng nhắn Zalo để được hướng dẫn thanh toán.",
  method: "Phương thức thanh toán này chưa được hỗ trợ.",
};

/** Tạo (hoặc lấy lại) đơn mua một phiên tư vấn; trả về thông tin thanh toán như các đơn khác. */
export async function createConsultOrderAction(method: "vietqr" | "momo"): Promise<ConsultResult<{ order: PaymentOrder } | { detail: ConsultDetail }>> {
  const t = await token();
  if (!t) return { ok: false, error: LOGIN, needLogin: true };
  const { data, error } = await db().rpc("app_consult_create_order", { p_token: t, p_method: method === "momo" ? "momo" : "vietqr" });
  if (error) {
    console.error("app_consult_create_order:", error.message);
    return { ok: false, error: "Không tạo được đơn thanh toán, vui lòng thử lại sau." };
  }
  const res = data as unknown as PaymentOrder | { error: string } | { free: true; id: string };
  // Thanh toán đang tắt (consult_require_payment = 0): phiên sẵn sàng ngay, không có đơn.
  if ("free" in res) {
    const detail = await getMyConsult(t, res.id);
    return detail ? { ok: true, detail } : { ok: false, error: NOT_FOUND };
  }
  if ("error" in res) return { ok: false, error: res.error === "login" ? LOGIN : (ORDER_ERRORS[res.error] ?? "Không tạo được đơn thanh toán."), needLogin: res.error === "login" };
  return { ok: true, order: res };
}

/** Bắt đầu tính giờ phiên (đã thanh toán). */
export async function startConsultAction(id: string): Promise<ConsultResult<{ detail: ConsultDetail }>> {
  const t = await token();
  if (!t) return { ok: false, error: LOGIN, needLogin: true };
  if (!uuid.safeParse(id).success) return { ok: false, error: NOT_FOUND };
  const { data, error } = await db().rpc("app_consult_start", { p_token: t, p_id: id, p_greeting: CONSULT_GREETING });
  if (error) {
    console.error("app_consult_start:", error.message);
    return { ok: false, error: "Chưa bắt đầu được phiên, vui lòng thử lại." };
  }
  const res = data as unknown as { ok?: boolean; error?: string };
  // 'state': đã bắt đầu từ trước (bấm lại / mở ở tab khác) → vẫn trả về phiên hiện tại.
  if (!res.ok && res.error !== "state") return { ok: false, error: NOT_FOUND };
  const detail = await getMyConsult(t, id);
  if (!detail) return { ok: false, error: NOT_FOUND };
  if (!res.ok && detail.session.state !== "active") return { ok: false, error: "Phiên này chưa thể bắt đầu (cần thanh toán trước)." };
  return { ok: true, detail };
}

const messageSchema = z.string().trim().min(1, "Hãy nhập nội dung trước khi gửi.").max(800, "Tin nhắn tối đa 800 ký tự.");

/** Gửi một tin nhắn trong phiên đang chạy. Trả về toàn bộ cuộc trò chuyện sau khi Reader phản hồi. */
export async function sendConsultMessageAction(id: string, text: string): Promise<ConsultResult<{ detail: ConsultDetail }>> {
  const t = await token();
  if (!t) return { ok: false, error: LOGIN, needLogin: true };
  const parsed = messageSchema.safeParse(text);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  if (!uuid.safeParse(id).success) return { ok: false, error: NOT_FOUND };
  const res = await runConsultTurn(t, id, parsed.data);
  return res.ok ? { ok: true, detail: res.detail } : { ok: false, error: res.error };
}

/** Khách kết thúc phiên sớm; tóm tắt luôn để hiển thị. */
export async function closeConsultAction(id: string): Promise<ConsultResult<{ detail: ConsultDetail }>> {
  const t = await token();
  if (!t) return { ok: false, error: LOGIN, needLogin: true };
  if (!uuid.safeParse(id).success) return { ok: false, error: NOT_FOUND };
  const { data } = await db().rpc("app_consult_close", { p_token: t, p_id: id });
  const res = data as unknown as { ok?: boolean; error?: string } | null;
  if (!res?.ok && res?.error === "not_found") return { ok: false, error: NOT_FOUND };
  return finalizeConsultAction(id);
}

/** Phiên đã kết thúc (hết giờ / hết câu hỏi / khách đóng): tạo bản tóm tắt nếu chưa có. */
export async function finalizeConsultAction(id: string): Promise<ConsultResult<{ detail: ConsultDetail }>> {
  const t = await token();
  if (!t) return { ok: false, error: LOGIN, needLogin: true };
  let detail = uuid.safeParse(id).success ? await getMyConsult(t, id) : null;
  if (!detail) return { ok: false, error: NOT_FOUND };
  if (detail.session.state === "closed" && !detail.session.summary && (await summarizeConsult(id))) {
    detail = (await getMyConsult(t, id)) ?? detail;
    revalidatePath("/tai-khoan/tu-van");
  }
  return { ok: true, detail };
}
