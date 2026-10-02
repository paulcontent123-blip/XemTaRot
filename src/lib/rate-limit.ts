import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { serverSecret } from "@/lib/server-secret";
import { db } from "@/lib/supabase/server";

export const RATE_LIMITED_MESSAGE = "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.";

/** IP của người gọi: sau reverse proxy / Vercel là phần tử đầu của x-forwarded-for. */
async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "unknown";
}

/**
 * Giới hạn tần suất theo IP cho một loại thao tác: tối đa `max` lượt trong `windowSeconds` giây.
 * Trả về true = được phép. IP được băm (không lưu IP gốc). Lỗi database thì cho qua (không để lỗi hạ tầng chặn khách thật).
 * Lưu ý khi chạy sau reverse proxy riêng (VPS): proxy phải đặt x-forwarded-for, nếu không mọi người dùng chung một bộ đếm.
 */
export async function rateLimit(scope: string, max: number, windowSeconds: number): Promise<boolean> {
  try {
    const key = `${scope}:${createHash("sha256").update(await clientIp()).digest("hex").slice(0, 32)}`;
    const { data, error } = await db().rpc("app_rate_limit", { p_secret: serverSecret(), p_key: key, p_max: max, p_window: windowSeconds });
    if (error) {
      console.error("app_rate_limit:", error.message);
      return true;
    }
    return data !== false;
  } catch (e) {
    console.error("rateLimit:", e instanceof Error ? e.message : e);
    return true;
  }
}
