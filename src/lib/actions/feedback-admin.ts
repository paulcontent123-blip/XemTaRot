"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionToken, requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase/server";

const LIST = "/admin/phan-hoi";

/** Admin đổi trạng thái và/hoặc trả lời một phản hồi của khách (khách thấy câu trả lời trong tài khoản). */
export async function updateFeedbackAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const reply = String(formData.get("reply") ?? "").trim().slice(0, 1000);
  const rawBack = String(formData.get("back") ?? "");
  const back = rawBack === LIST || rawBack.startsWith(`${LIST}?`) ? rawBack.replace(/[?&]saved=[^&]*/g, "") : LIST;
  const sep = back.includes("?") ? "&" : "?";
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["new", "processing", "resolved"].includes(status)) redirect(`${back}${sep}saved=error`);

  const { data, error } = await db().rpc("admin_feedback_update", { p_token: (await getSessionToken()) ?? "", p_id: id, p_status: status, p_reply: reply });
  const res = data as unknown as { ok?: boolean } | null;
  if (error || !res?.ok) {
    if (error) console.error("admin_feedback_update:", error.message);
    redirect(`${back}${sep}saved=error`);
  }
  revalidatePath(LIST);
  revalidatePath("/tai-khoan/lich-hen");
  redirect(`${back}${sep}saved=updated`);
}
