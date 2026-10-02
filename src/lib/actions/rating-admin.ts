"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionToken, requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase/server";

/** Ẩn / hiện một đánh giá của khách (điểm của Reader tính lại ngay). */
export async function setRatingVisibleAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/danh-gia?saved=error");
  const visible = formData.get("visible") === "1";
  const { error } = await db().rpc("admin_rating_set_visible", { p_token: (await getSessionToken()) ?? "", p_id: id, p_visible: visible });
  if (error) {
    console.error("admin_rating_set_visible:", error.message);
    redirect("/admin/danh-gia?saved=error");
  }
  revalidatePath("/admin/danh-gia");
  revalidatePath("/");
  revalidatePath("/dat-lich");
  redirect(`/admin/danh-gia?saved=${visible ? "shown" : "hidden"}`);
}
