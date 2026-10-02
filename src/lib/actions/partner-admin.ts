"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getSessionToken, requireAdmin } from "@/lib/auth";
import { getLead } from "@/lib/data/admin-leads";
import { isPartnerType } from "@/lib/data/admin-partner";
import { notifyPartnerStatus } from "@/lib/notify/transactional";
import { db } from "@/lib/supabase/server";

const LIST = "/admin/hop-tac";
const UUID = /^[0-9a-f-]{36}$/i;

/** Đổi trạng thái / ghi chú đơn hợp tác. Trạng thái phải thuộc quy trình của loại đơn (database kiểm tra lại). */
export async function updatePartnerAction(formData: FormData) {
  await requireAdmin(); // Server Action là endpoint công khai: luôn kiểm tra quyền ở đây.
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) redirect(`${LIST}?saved=error`);

  const status = String(formData.get("status") ?? "");
  const before = await getLead(id); // để biết trạng thái cũ + email người nộp đơn
  const { data, error } = await db().rpc("admin_partner_update", {
    p_token: (await getSessionToken()) ?? "",
    p_id: id,
    p_status: status,
    p_note: String(formData.get("note") ?? "").slice(0, 2000),
  });
  const res = data as unknown as { ok?: boolean } | null;
  if (error || !res?.ok) {
    if (error) console.error("admin_partner_update:", error.message);
    redirect(`${LIST}/${id}?saved=error`);
  }
  revalidatePath(LIST);
  revalidatePath("/admin");
  // Đổi sang trạng thái mới → phản hồi cho người nộp đơn qua email (nếu họ để lại email và admin không bỏ chọn).
  const to = typeof before?.payload.Email === "string" ? before.payload.Email : "";
  if (formData.get("notify") === "on" && before && to && before.status !== status) {
    const { type, payload } = before;
    after(() => notifyPartnerStatus(to, type, status, typeof payload.name === "string" ? payload.name : ""));
  }
  redirect(`${LIST}/${id}?saved=1`);
}

export async function deletePartnerAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const type = String(formData.get("type") ?? "");
  const back = isPartnerType(type) ? `${LIST}?loai=${type}` : LIST;
  const sep = back.includes("?") ? "&" : "?";
  if (!UUID.test(id)) redirect(`${back}${sep}saved=error`);
  const { error } = await db().rpc("admin_lead_delete", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) {
    console.error("admin_lead_delete:", error.message);
    redirect(`${back}${sep}saved=error`);
  }
  revalidatePath(LIST);
  revalidatePath("/admin");
  redirect(`${back}${sep}saved=deleted`);
}
