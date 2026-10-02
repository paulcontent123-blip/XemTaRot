import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/supabase/server";

/**
 * Đăng nhập bằng bảng public.users (KHÔNG dùng Supabase Auth).
 * Cookie httpOnly giữ token phiên; database chỉ lưu SHA-256 của token (xem migration custom_users_auth).
 */

export type Role = "admin" | "editor" | "user";
export type StaffRole = Extract<Role, "admin" | "editor">;

export const ROLE_LABEL: Record<Role, string> = { admin: "Quản trị viên", editor: "Biên tập viên", user: "Thành viên" };

export const LOGIN_PATH = "/dang-nhap";
export const SESSION_COOKIE = "xt_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 ngày, khớp với user_sessions.expires_at

/** Trang chính của từng role sau khi đăng nhập. */
export function homeFor(role: Role) {
  return role === "user" ? "/tai-khoan" : "/admin";
}

export type Session = {
  userId: string;
  email: string;
  role: Role;
  displayName: string | null;
};

type SessionRow = { id: string; email: string; role: Role; display_name: string | null };

function toSession(u: SessionRow): Session {
  return { userId: u.id, email: u.email, role: u.role, displayName: u.display_name };
}

/** Token phiên trong cookie (chỉ dùng phía server). */
export async function getSessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

/** Phiên hiện tại — kiểm tra token với database mỗi request. Dedupe trong một lần render. */
export const getSession = cache(async (): Promise<Session | null> => {
  const token = await getSessionToken();
  if (!token) return null;
  const { data, error } = await db().rpc("app_session", { p_token: token });
  if (error) throw new Error(`Không kiểm tra được phiên đăng nhập: ${error.message}`);
  return data ? toSession(data as unknown as SessionRow) : null;
});

/**
 * Cookie phụ chỉ chứa role, JavaScript đọc được — để nút trên menu (trang tĩnh) hiện "Quản trị"/"Tài khoản".
 * Không phải bằng chứng đăng nhập: sửa cookie này chỉ đổi chữ trên nút, quyền thật do requireRole() kiểm tra.
 */
export const ROLE_HINT_COOKIE = "xt_role";

/** Ghi cookie phiên sau khi đăng nhập / đăng ký (chỉ gọi trong Server Action). */
export async function setSessionCookie(token: string, role: Role) {
  const store = await cookies();
  const base = { secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: SESSION_MAX_AGE };
  store.set(SESSION_COOKIE, token, { ...base, httpOnly: true });
  store.set(ROLE_HINT_COOKIE, role, { ...base, httpOnly: false });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(ROLE_HINT_COOKIE);
}

/**
 * Bắt buộc đăng nhập với một trong các role cho phép. Gọi ở đầu MỌI trang và MỌI Server Action
 * cần đăng nhập — proxy.ts chỉ kiểm tra có cookie hay không, không thay thế được bước này.
 */
export async function requireRole<R extends Role>(roles: readonly R[]) {
  const session = await getSession();
  if (!session) redirect(LOGIN_PATH);
  // Đăng nhập rồi nhưng vào khu vực của role khác → về trang chính của mình.
  if (!(roles as readonly Role[]).includes(session.role)) redirect(homeFor(session.role));
  return session as Session & { role: R };
}

export const requireStaff = () => requireRole(["admin", "editor"] as const);
export const requireAdmin = () => requireRole(["admin"] as const);
export const requireUser = () => requireRole(["user"] as const);
