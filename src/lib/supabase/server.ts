import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export function supabaseEnv() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Thiếu SUPABASE_URL hoặc SUPABASE_PUBLISHABLE_KEY trong .env");
  return { url, key };
}

let client: SupabaseClient<Database> | undefined;

/**
 * Client "khách" (publishable key, không có phiên đăng nhập) cho các trang công khai.
 * Không đọc cookie nên các trang vẫn được dựng tĩnh. Quyền truy cập do RLS quyết định.
 * Đăng nhập dùng bảng public.users qua các hàm RPC (xem src/lib/auth.ts), không dùng Supabase Auth.
 * Type sinh bằng `npm run db:types` — chạy lại mỗi khi thêm migration.
 */
export function db(): SupabaseClient<Database> {
  if (client) return client;
  const { url, key } = supabaseEnv();
  client = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

/** Trả về data hoặc ném lỗi có ngữ cảnh. */
export function unwrap<T>(res: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (res.error) throw new Error(`Không đọc được ${what}: ${res.error.message}`);
  return res.data as NonNullable<T>;
}
