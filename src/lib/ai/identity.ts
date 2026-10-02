import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { getSessionToken } from "@/lib/auth";

/** Cookie ẩn danh của khách (không đăng nhập) để đếm hạn mức AI theo thiết bị. Người đã đăng nhập đếm theo tài khoản. */
export const ANON_COOKIE = "xt_anon";
const ANON_MAX_AGE = 60 * 60 * 24 * 365;

export type AiIdentity = { token: string; anon: string; ip: string };

/** Băm địa chỉ IP (không lưu IP gốc) để chặn lách hạn mức bằng cách xóa cookie. */
async function ipHash() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim();
  return ip ? createHash("sha256").update(`xt-ai:${ip}`).digest("hex").slice(0, 32) : "";
}

/** Đọc danh tính hiện tại (dùng ở trang Server Component: không ghi cookie). */
export async function readAiIdentity(): Promise<AiIdentity> {
  return { token: (await getSessionToken()) ?? "", anon: (await cookies()).get(ANON_COOKIE)?.value ?? "", ip: await ipHash() };
}

/** Như readAiIdentity nhưng tạo cookie ẩn danh nếu chưa có — chỉ gọi trong Server Action. */
export async function ensureAiIdentity(): Promise<AiIdentity> {
  const id = await readAiIdentity();
  if (!id.token && !/^[a-f0-9]{24,64}$/.test(id.anon)) {
    id.anon = randomBytes(16).toString("hex");
    (await cookies()).set(ANON_COOKIE, id.anon, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: ANON_MAX_AGE });
  }
  return id;
}
