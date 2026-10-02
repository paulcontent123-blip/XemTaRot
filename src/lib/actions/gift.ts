"use server";

import { z } from "zod";
import { getSessionToken } from "@/lib/auth";
import { rateLimit, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";
import { db } from "@/lib/supabase/server";

const phone = z
  .string()
  .transform((s) => s.replace(/[\s.\-()]/g, ""))
  .pipe(z.string().regex(/^\+?\d{9,12}$/, "Số điện thoại / Zalo không hợp lệ"));

const schema = z
  .object({
    package: z.string().min(1, "Vui lòng chọn gói quà"),
    senderName: z.string().trim().min(2, "Vui lòng nhập họ tên").max(100),
    senderPhone: phone,
    recipientName: z.string().trim().max(100).optional(),
    recipientZalo: z.union([z.literal(""), phone]).optional(),
    recipientEmail: z.union([z.literal(""), z.email("Email không hợp lệ")]).optional(),
    message: z.string().trim().max(500, "Lời nhắn tối đa 500 ký tự").optional(),
  })
  .refine((v) => v.recipientZalo || v.recipientEmail, { message: "Nhập Zalo hoặc email người nhận để gửi thiệp", path: ["recipientZalo"] });

export type GiftResult = { ok: true; id: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

const ERRORS: Record<string, string> = {
  rate: "Số điện thoại này đã gửi nhiều yêu cầu trong 24 giờ qua. Vui lòng liên hệ để được hỗ trợ.",
  invalid: "Thông tin không hợp lệ. Vui lòng kiểm tra lại.",
};

export async function createGiftAction(input: unknown): Promise<GiftResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { ok: false, error: "Vui lòng kiểm tra lại thông tin.", fieldErrors };
  }
  const v = parsed.data;
  if (!(await rateLimit("gift", 10, 3600))) return { ok: false, error: RATE_LIMITED_MESSAGE };
  const { data, error } = await db().rpc("app_create_gift", {
    p_package: v.package,
    p_sender_name: v.senderName,
    p_sender_phone: v.senderPhone,
    p_recipient_name: v.recipientName ?? "",
    p_recipient_zalo: v.recipientZalo ?? "",
    p_recipient_email: v.recipientEmail ?? "",
    p_message: v.message ?? "",
    p_token: (await getSessionToken()) ?? "",
  });
  if (error) {
    console.error("app_create_gift:", error.message);
    return { ok: false, error: "Gửi yêu cầu không thành công, vui lòng thử lại sau." };
  }
  const res = data as unknown as { id?: string; error?: string };
  if (!res.id) return { ok: false, error: ERRORS[res.error ?? "invalid"] ?? ERRORS.invalid };
  return { ok: true, id: res.id };
}
