"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { clearSessionCookie, getSessionToken, homeFor, LOGIN_PATH, setSessionCookie, type Role } from "@/lib/auth";
import { db } from "@/lib/supabase/server";

export type LoginState = { error?: string; email?: string };

const loginSchema = z.object({
  email: z.email("Email không hợp lệ"),
  password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});

/** Chỉ quay lại `next` nếu nó nằm trong khu vực của role này (chống open redirect và vào nhầm khu vực). */
function destination(role: Role, next: FormDataEntryValue | null) {
  const home = homeFor(role);
  const s = typeof next === "string" ? next : "";
  return /^\/[\w\-/]*$/.test(s) && (s === home || s.startsWith(`${home}/`)) ? s : home;
}

const LOGIN_ERRORS: Record<string, string> = {
  // Không nói rõ sai email hay sai mật khẩu để tránh dò tài khoản.
  invalid: "Email hoặc mật khẩu không đúng.",
  locked: "Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.",
  inactive: "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.",
};

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const parsed = loginSchema.safeParse({ email, password: formData.get("password") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message, email };

  const { data, error } = await db().rpc("app_login", { p_email: parsed.data.email, p_password: parsed.data.password });
  if (error) {
    console.error("app_login:", error.message);
    return { error: "Đăng nhập không thành công, vui lòng thử lại sau.", email };
  }
  const res = data as { token?: string; user?: { role: Role }; error?: string };
  if (!res.token || !res.user) return { error: LOGIN_ERRORS[res.error ?? "invalid"] ?? LOGIN_ERRORS.invalid, email };

  await setSessionCookie(res.token, res.user.role);
  redirect(destination(res.user.role, formData.get("next")));
}

export async function logoutAction() {
  const token = await getSessionToken();
  if (token) await db().rpc("app_logout", { p_token: token });
  await clearSessionCookie();
  redirect(LOGIN_PATH);
}
