"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { rateLimit, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";
import { emailConfigured } from "@/lib/notify/email";
import { sendPasswordResetEmail } from "@/lib/notify/transactional";
import { serverSecret } from "@/lib/server-secret";
import { db } from "@/lib/supabase/server";

export type ResetRequestResult = { ok: true } | { ok: false; error: string };
export type ResetState = { error?: string; fieldErrors?: Record<string, string> };

const emailSchema = z.email("Email không hợp lệ");

/**
 * Bước 1: xin mã đặt lại mật khẩu. Luôn trả "đã gửi" dù email có tài khoản hay không (không lộ email nào đã đăng ký);
 * chỉ khi database trả về mã (email có tài khoản, không bị giới hạn tần suất) mới thật sự gửi email.
 */
export async function requestPasswordResetAction(rawEmail: string): Promise<ResetRequestResult> {
  const parsed = emailSchema.safeParse(String(rawEmail ?? "").trim().toLowerCase());
  if (!parsed.success) return { ok: false, error: "Email không hợp lệ." };
  const email = parsed.data;
  if (!(await rateLimit("reset", 10, 3600))) return { ok: false, error: RATE_LIMITED_MESSAGE };

  if (!emailConfigured() && process.env.NODE_ENV === "production") return { ok: false, error: "Hệ thống gửi email chưa được cấu hình. Vui lòng liên hệ quản trị viên." };

  const { data, error } = await db().rpc("app_reset_start", { p_secret: serverSecret(), p_email: email });
  if (error) {
    console.error("app_reset_start:", error.message);
    return { ok: false, error: "Không gửi được mã, vui lòng thử lại sau." };
  }
  const res = data as { code?: string; name?: string | null };
  if (res.code) {
    if (!emailConfigured()) console.warn(`[DEV] Chưa cấu hình email — mã đặt lại mật khẩu của ${email}: ${res.code}`);
    else if (!(await sendPasswordResetEmail(email, res.name ?? null, res.code))) return { ok: false, error: "Không gửi được email. Vui lòng thử lại sau ít phút." };
  }
  return { ok: true };
}

const confirmSchema = z
  .object({
    email: emailSchema,
    code: z.string().regex(/^\d{6}$/, "Vui lòng nhập đủ 6 chữ số"),
    password: z.string().min(8, "Mật khẩu tối thiểu 8 ký tự").max(72, "Mật khẩu tối đa 72 ký tự"),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Mật khẩu nhập lại không khớp" });

const CONFIRM_ERRORS: Record<string, string> = {
  no_pending: "Không tìm thấy yêu cầu đặt lại mật khẩu. Vui lòng yêu cầu mã mới.",
  expired: "Mã đã hết hạn. Vui lòng yêu cầu mã mới.",
  too_many_attempts: "Bạn đã nhập sai quá nhiều lần. Vui lòng yêu cầu mã mới.",
  weak_password: "Mật khẩu phải từ 8 đến 72 ký tự.",
};

/** Bước 2: nhập mã + mật khẩu mới. Thành công → về trang đăng nhập (mọi thiết bị đã bị đăng xuất). */
export async function confirmPasswordResetAction(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const parsed = confirmSchema.safeParse({
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    code: String(formData.get("code") ?? "").replace(/\s/g, ""),
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { fieldErrors };
  }

  const { data, error } = await db().rpc("app_reset_verify", { p_secret: serverSecret(), p_email: parsed.data.email, p_code: parsed.data.code, p_password: parsed.data.password });
  if (error) {
    console.error("app_reset_verify:", error.message);
    return { error: "Không đặt lại được mật khẩu, vui lòng thử lại sau." };
  }
  const res = data as { ok?: boolean; error?: string; remaining?: number };
  if (res.error === "invalid_code") return { error: `Mã không đúng. Bạn còn ${res.remaining ?? 0} lần thử.` };
  if (!res.ok) return { error: CONFIRM_ERRORS[res.error ?? ""] ?? "Không đặt lại được mật khẩu." };
  redirect("/dang-nhap?reset=1");
}
