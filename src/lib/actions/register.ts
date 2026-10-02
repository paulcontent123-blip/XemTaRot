"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { homeFor, setSessionCookie, type Role } from "@/lib/auth";
import { emailConfigured } from "@/lib/notify/email";
import { rateLimit, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";
import { sendRegisterOtpEmail } from "@/lib/notify/otp-email";
import { serverSecret } from "@/lib/server-secret";
import { db } from "@/lib/supabase/server";

export type RegisterState = {
  /** idle: form đăng ký · error: lỗi ở form đăng ký · otp: đã gửi mã, chờ nhập mã */
  status: "idle" | "error" | "otp";
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Giá trị đã nhập (không gồm mật khẩu) để điền lại khi lỗi. */
  values?: { fullName: string; email: string };
  /** Email nhận mã (bước OTP). */
  email?: string;
};

export type VerifyState = { error?: string };
export type ResendResult = { ok: true } | { ok: false; error: string; seconds?: number };

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Vui lòng nhập họ tên").max(100, "Họ tên quá dài"),
    email: z.email("Email không hợp lệ"),
    password: z.string().min(8, "Mật khẩu tối thiểu 8 ký tự").max(72, "Mật khẩu tối đa 72 ký tự"),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Mật khẩu nhập lại không khớp" });

const START_ERRORS: Record<string, string> = {
  invalid_email: "Email không hợp lệ.",
  weak_password: "Mật khẩu phải từ 8 đến 72 ký tự.",
  too_many: "Bạn đã yêu cầu quá nhiều mã trong 1 giờ qua. Vui lòng thử lại sau.",
};

/** Gửi mã OTP tới email. Trả về thông báo lỗi (nếu có); gửi lỗi thì huỷ đăng ký đang chờ để người dùng thử lại ngay. */
async function deliverOtp(email: string, name: string | null, code: string, cancelOnFail: boolean): Promise<string | null> {
  if (!emailConfigured()) {
    // Môi trường phát triển chưa có Resend: in mã ra console máy chủ để vẫn thử được luồng đăng ký.
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[DEV] Chưa cấu hình email — mã OTP đăng ký của ${email}: ${code}`);
      return null;
    }
    return "Hệ thống gửi email chưa được cấu hình. Vui lòng liên hệ quản trị viên.";
  }
  const sent = await sendRegisterOtpEmail(email, name, code);
  if (sent.ok) return null;
  console.error("sendRegisterOtpEmail:", sent.error);
  if (cancelOnFail) await db().rpc("app_register_cancel", { p_secret: serverSecret(), p_email: email });
  return "Không gửi được email xác thực. Vui lòng kiểm tra địa chỉ email và thử lại sau ít phút.";
}

/**
 * Bước 1 đăng ký: kiểm tra thông tin, tạo đăng ký chờ trong database và gửi mã OTP 6 số qua email.
 * Tài khoản CHƯA được tạo cho tới khi nhập đúng mã (verifyRegisterAction).
 */
export async function registerAction(_prev: RegisterState, formData: FormData): Promise<RegisterState> {
  // Honeypot: người thật không thấy ô này nên sẽ để trống.
  if (formData.get("website")) return { status: "idle" };

  const values = {
    fullName: String(formData.get("fullName") ?? "").trim(),
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
  };
  const parsed = registerSchema.safeParse({
    ...values,
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { status: "error", message: "Vui lòng kiểm tra lại thông tin.", fieldErrors, values };
  }

  if (!(await rateLimit("register", 10, 3600))) return { status: "error", message: RATE_LIMITED_MESSAGE, values };
  const { data, error } = await db().rpc("app_register_start", {
    p_secret: serverSecret(),
    p_email: parsed.data.email,
    p_password: parsed.data.password,
    p_display_name: parsed.data.fullName,
  });
  if (error) {
    console.error("app_register_start:", error.message);
    return { status: "error", message: "Đăng ký không thành công, vui lòng thử lại sau.", values };
  }

  const res = data as { code?: string; error?: string; seconds?: number };
  if (res.error === "exists") {
    return { status: "error", message: "Email này đã được đăng ký.", fieldErrors: { email: "Email đã được đăng ký" }, values };
  }
  if (res.error === "wait") {
    // Vừa yêu cầu mã cho email này: cho nhập mã đã gửi (mật khẩu mới nhập lần này chưa được áp dụng cho tới khi gửi mã mới).
    return { status: "error", message: `Mã xác thực vừa được gửi cho email này. Vui lòng đợi ${res.seconds ?? 60} giây rồi thử lại.`, values };
  }
  if (!res.code) return { status: "error", message: START_ERRORS[res.error ?? ""] ?? "Thông tin không hợp lệ, vui lòng kiểm tra lại.", values };

  const failure = await deliverOtp(parsed.data.email, parsed.data.fullName, res.code, true);
  if (failure) return { status: "error", message: failure, values };
  return { status: "otp", email: parsed.data.email, values };
}

const VERIFY_ERRORS: Record<string, string> = {
  no_pending: "Không tìm thấy yêu cầu đăng ký. Vui lòng đăng ký lại.",
  expired: "Mã đã hết hạn. Hãy bấm «Gửi lại mã».",
  too_many_attempts: "Bạn đã nhập sai quá nhiều lần. Hãy bấm «Gửi lại mã» để nhận mã mới.",
  exists: "Email này đã được đăng ký. Bạn có thể đăng nhập.",
};

/** Bước 2: nhập mã OTP. Đúng → tạo tài khoản (role 'user', đã xác thực email), đăng nhập và chuyển vào tài khoản. */
export async function verifyRegisterAction(_prev: VerifyState, formData: FormData): Promise<VerifyState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: "Vui lòng nhập đủ 6 chữ số." };

  const { data, error } = await db().rpc("app_register_verify", { p_secret: serverSecret(), p_email: email, p_code: code });
  if (error) {
    console.error("app_register_verify:", error.message);
    return { error: "Không xác thực được, vui lòng thử lại sau." };
  }
  const res = data as { token?: string; user?: { role: Role }; error?: string; remaining?: number };
  if (res.error === "invalid_code") return { error: `Mã không đúng. Bạn còn ${res.remaining ?? 0} lần thử.` };
  if (!res.token || !res.user) return { error: VERIFY_ERRORS[res.error ?? ""] ?? "Không xác thực được, vui lòng thử lại." };

  await setSessionCookie(res.token, res.user.role);
  redirect(homeFor(res.user.role));
}

/** Gửi lại mã OTP (cách nhau ≥ 60 giây, tối đa 5 mã mỗi giờ). */
export async function resendRegisterOtpAction(email: string): Promise<ResendResult> {
  if (!(await rateLimit("register", 10, 3600))) return { ok: false, error: RATE_LIMITED_MESSAGE };
  const e = String(email ?? "").trim().toLowerCase();
  const { data, error } = await db().rpc("app_register_resend", { p_secret: serverSecret(), p_email: e });
  if (error) {
    console.error("app_register_resend:", error.message);
    return { ok: false, error: "Không gửi lại được mã, vui lòng thử lại sau." };
  }
  const res = data as { code?: string; error?: string; seconds?: number };
  if (res.error === "wait") return { ok: false, error: `Vui lòng đợi ${res.seconds ?? 60} giây để gửi lại mã.`, seconds: res.seconds };
  if (res.error === "too_many") return { ok: false, error: START_ERRORS.too_many };
  if (!res.code) return { ok: false, error: VERIFY_ERRORS[res.error ?? ""] ?? "Không gửi lại được mã." };

  // Tên hiển thị không cần thiết cho email mã.
  const failure = await deliverOtp(e, null, res.code, false);
  return failure ? { ok: false, error: failure } : { ok: true };
}
