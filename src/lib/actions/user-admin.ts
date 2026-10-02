"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSessionToken, requireAdmin } from "@/lib/auth";
import { isUserRole } from "@/lib/data/admin-users";
import { db } from "@/lib/supabase/server";

const LIST = "/admin/nguoi-dung";
const UUID = /^[0-9a-f-]{36}$/i;

const str = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);

/** Tạo tài khoản (không cần OTP) — dùng để tạo admin / biên tập viên thay vì chạy SQL. Mật khẩu do admin đặt và báo cho người dùng. */
export async function createUserAction(formData: FormData) {
  await requireAdmin(); // Server Action là endpoint công khai: luôn kiểm tra quyền ở đây.
  const email = str(formData.get("email"), 254).toLowerCase();
  const role = str(formData.get("role"), 10);
  const password = String(formData.get("password") ?? "");
  const back = `${LIST}/new`;
  if (!z.email().safeParse(email).success || !isUserRole(role)) redirect(`${back}?saved=invalid`);
  if (password.length < 8 || password.length > 72) redirect(`${back}?saved=weak_password`);

  const { data, error } = await db().rpc("admin_user_create", {
    p_token: (await getSessionToken()) ?? "",
    p_email: email,
    p_password: password,
    p_name: str(formData.get("name"), 100),
    p_role: role,
  });
  const res = data as unknown as { ok?: boolean; id?: string; error?: string } | null;
  if (error) {
    console.error("admin_user_create:", error.message);
    redirect(`${back}?saved=error`);
  }
  if (!res?.ok || !res.id) redirect(`${back}?saved=${res?.error === "exists" ? "exists" : "invalid"}`);
  revalidatePath(LIST);
  redirect(`${LIST}/${res.id}?saved=created`);
}

/** Sửa tên / vai trò / khóa tài khoản. Không tự đổi vai trò hay tự khóa chính mình (database chặn). */
export async function updateUserAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData.get("id"), 40);
  const role = str(formData.get("role"), 10);
  if (!UUID.test(id) || !isUserRole(role)) redirect(`${LIST}?saved=error`);

  const { data, error } = await db().rpc("admin_user_update", {
    p_token: (await getSessionToken()) ?? "",
    p_id: id,
    p_name: str(formData.get("name"), 100),
    p_role: role,
    p_active: formData.get("is_active") === "on",
  });
  const res = data as unknown as { ok?: boolean; error?: string } | null;
  if (error) {
    console.error("admin_user_update:", error.message);
    redirect(`${LIST}/${id}?saved=error`);
  }
  if (!res?.ok) redirect(`${LIST}/${id}?saved=${res?.error === "self" ? "self" : "invalid"}`);
  revalidatePath(LIST);
  redirect(`${LIST}/${id}?saved=updated`);
}

/** Đặt mật khẩu mới cho người dùng (họ bị đăng xuất khỏi mọi thiết bị). */
export async function setUserPasswordAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData.get("id"), 40);
  const password = String(formData.get("password") ?? "");
  if (!UUID.test(id)) redirect(`${LIST}?saved=error`);
  if (password.length < 8 || password.length > 72) redirect(`${LIST}/${id}?saved=weak_password`);

  const { data, error } = await db().rpc("admin_user_set_password", { p_token: (await getSessionToken()) ?? "", p_id: id, p_password: password });
  const res = data as unknown as { ok?: boolean } | null;
  if (error) {
    console.error("admin_user_set_password:", error.message);
    redirect(`${LIST}/${id}?saved=error`);
  }
  redirect(`${LIST}/${id}?saved=${res?.ok ? "password" : "invalid"}`);
}

/** Cấp gói cho người dùng. Ngày hết hạn (tùy chọn) tính đến hết ngày đó theo giờ Việt Nam; bỏ trống = không hết hạn. */
export async function setUserPlanAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData.get("id"), 40);
  const plan = str(formData.get("plan"), 40);
  const until = str(formData.get("expires"), 10);
  if (!UUID.test(id) || !/^[a-z0-9-]+$/.test(plan) || (until && !/^\d{4}-\d{2}-\d{2}$/.test(until))) redirect(`${LIST}?saved=error`);

  const { data, error } = await db().rpc("admin_user_set_plan", {
    p_token: (await getSessionToken()) ?? "",
    p_id: id,
    p_plan: plan,
    p_expires: (until ? `${until}T23:59:59+07:00` : null) as unknown as string,
  });
  const res = data as unknown as { ok?: boolean } | null;
  if (error) {
    console.error("admin_user_set_plan:", error.message);
    redirect(`${LIST}/${id}?saved=error`);
  }
  if (res?.ok) {
    revalidatePath(LIST);
    revalidatePath("/tai-khoan", "layout");
  }
  redirect(`${LIST}/${id}?saved=${res?.ok ? "plan" : "invalid"}`);
}
