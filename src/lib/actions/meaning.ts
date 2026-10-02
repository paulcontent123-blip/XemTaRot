"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSessionToken, requireStaff } from "@/lib/auth";
import { getAllCards } from "@/lib/data/cards";
import { getTopics } from "@/lib/data/reference";
import { db } from "@/lib/supabase/server";

export type MeaningFormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: { cardSlug: string; topic: string; orientation: string; content: string };
};

const LIST = "/admin/loi-giai";

const schema = z.object({
  cardSlug: z.string().min(1, "Chọn lá bài"),
  topic: z.string().min(1, "Chọn chủ đề"),
  orientation: z.enum(["upright", "reversed"], "Chọn chiều lá bài"),
  content: z.string().trim().min(20, "Lời giải quá ngắn (tối thiểu 20 ký tự)").max(5000, "Lời giải quá dài (tối đa 5000 ký tự)"),
});

/** Làm mới các trang công khai dùng lời giải (trang lá bài + sitemap, vì lá chưa có lời giải bị noindex). */
function revalidatePublic(cardSlug: string) {
  revalidatePath(`/y-nghia-la-bai/${cardSlug}`);
  revalidatePath("/y-nghia-la-bai");
  revalidatePath("/sitemap.xml");
}

/** mode "create" báo trùng nếu đã có; "update" giữ nguyên khóa (lá + chủ đề + chiều), chỉ đổi nội dung. */
export async function saveMeaningAction(mode: "create" | "update", _prev: MeaningFormState, formData: FormData): Promise<MeaningFormState> {
  await requireStaff(); // Server Action là endpoint công khai: luôn kiểm tra quyền lại ở đây.
  const values = {
    cardSlug: String(formData.get("cardSlug") ?? ""),
    topic: String(formData.get("topic") ?? ""),
    orientation: String(formData.get("orientation") ?? ""),
    content: String(formData.get("content") ?? ""),
  };
  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "Vui lòng kiểm tra lại thông tin.", fieldErrors, values };
  }
  const v = parsed.data;

  const [cards, topics] = await Promise.all([getAllCards(), getTopics()]);
  if (!cards.some((c) => c.slug === v.cardSlug) || !topics.some((t) => t.key === v.topic)) {
    return { error: "Lá bài hoặc chủ đề không tồn tại.", values };
  }

  const args = { p_token: (await getSessionToken()) ?? "", p_card_slug: v.cardSlug, p_topic: v.topic, p_orientation: v.orientation, p_content: v.content };
  const { error } = await db().rpc(mode === "create" ? "admin_meaning_create" : "admin_meaning_upsert", args);
  if (error) {
    if (error.code === "23505") return { error: "Lá bài này đã có lời giải cho chủ đề và chiều đó. Hãy mở mục Sửa thay vì thêm mới.", values };
    console.error("saveMeaning:", error.message);
    return { error: "Lưu không thành công, vui lòng thử lại.", values };
  }
  revalidatePublic(v.cardSlug);
  redirect(`${LIST}?saved=${mode}`);
}

export async function deleteMeaningAction(formData: FormData) {
  await requireStaff();
  const cardSlug = String(formData.get("cardSlug") ?? "");
  const { error } = await db().rpc("admin_meaning_delete", {
    p_token: (await getSessionToken()) ?? "",
    p_card_slug: cardSlug,
    p_topic: String(formData.get("topic") ?? ""),
    p_orientation: String(formData.get("orientation") ?? ""),
  });
  if (error) {
    console.error("deleteMeaning:", error.message);
    redirect(`${LIST}?saved=error`);
  }
  revalidatePublic(cardSlug);
  redirect(`${LIST}?saved=deleted`);
}
