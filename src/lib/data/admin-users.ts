import "server-only";
import { getSessionToken, type Role } from "@/lib/auth";
import { db } from "@/lib/supabase/server";

export const isUserRole = (v: unknown): v is Role => v === "admin" || v === "editor" || v === "user";

export type AdminUserRow = {
  id: string;
  email: string;
  display_name: string | null;
  role: Role;
  is_active: boolean;
  plan_slug: string;
  plan_expires_at: string | null;
  email_verified_at: string | null;
  last_login_at: string | null;
  created_at: string;
};

export type AdminUser = AdminUserRow & {
  bookings: number;
  paid_orders: number;
  paid_total: number;
  /** Số phiên đăng nhập còn hiệu lực (số thiết bị đang đăng nhập). */
  sessions: number;
};

export type AdminUserList = { total: number; counts: Record<"all" | Role, number>; rows: AdminUserRow[] };

export async function listUsers(opts: { q: string; role: string; page: number; pageSize: number }): Promise<AdminUserList> {
  const { data, error } = await db().rpc("admin_user_list", {
    p_token: (await getSessionToken()) ?? "",
    p_q: opts.q || (null as unknown as string),
    p_role: isUserRole(opts.role) ? opts.role : (null as unknown as string),
    p_limit: opts.pageSize,
    p_offset: (opts.page - 1) * opts.pageSize,
  });
  if (error) throw new Error(`Không đọc được danh sách người dùng: ${error.message}`);
  return data as unknown as AdminUserList;
}

export async function getUser(id: string): Promise<AdminUser | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().rpc("admin_user_get", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) throw new Error(`Không đọc được người dùng: ${error.message}`);
  return (data as unknown as AdminUser | null) ?? null;
}
