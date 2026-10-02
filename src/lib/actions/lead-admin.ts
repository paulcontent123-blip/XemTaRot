"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionToken, requireAdmin } from "@/lib/auth";
import { isLeadStatus } from "@/lib/data/admin-leads";
import { db } from "@/lib/supabase/server";

const LIST = "/admin/leads";
const UUID = /^[0-9a-f-]{36}$/i;

export async function updateLeadAction(formData: FormData) {
  await requireAdmin(); // Server Action là endpoint công khai: luôn kiểm tra quyền ở đây.
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const note = String(formData.get("note") ?? "").slice(0, 2000);
  if (!UUID.test(id) || !isLeadStatus(status)) redirect(`${LIST}?saved=error`);

  const { error } = await db().rpc("admin_lead_update", { p_token: (await getSessionToken()) ?? "", p_id: id, p_status: status, p_note: note });
  if (error) {
    console.error("admin_lead_update:", error.message);
    redirect(`${LIST}/${id}?saved=error`);
  }
  revalidatePath(LIST);
  redirect(`${LIST}/${id}?saved=1`);
}

export async function deleteLeadAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) redirect(`${LIST}?saved=error`);
  const { error } = await db().rpc("admin_lead_delete", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) {
    console.error("admin_lead_delete:", error.message);
    redirect(`${LIST}?saved=error`);
  }
  revalidatePath(LIST);
  redirect(`${LIST}?saved=deleted`);
}
