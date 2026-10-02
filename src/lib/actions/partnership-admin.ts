"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionToken, requireAdmin } from "@/lib/auth";
import { isOwnPartnerImageUrl } from "@/lib/cloudinary";
import { db } from "@/lib/supabase/server";

const COUNCIL = "/admin/hoi-dong";
const COURSES = "/admin/khoa-hoc";
const UUID = /^[0-9a-f-]{36}$/i;
const HEX = /^#[0-9a-fA-F]{6}$/;

const int = (v: FormDataEntryValue | null, fallback = 0) => {
  const n = Number.parseInt(String(v ?? "").replace(/[^\d-]/g, ""), 10);
  return Number.isFinite(n) ? n : fallback;
};
const str = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);

function refresh() {
  revalidatePath("/hop-tac");
  revalidatePath(COUNCIL);
  revalidatePath(COURSES);
}

/** Thêm / sửa thành viên Hội đồng Cố vấn. Ảnh phải là ảnh Cloudinary của site (thư mục xemtarot/partners). */
export async function saveAdvisorAction(formData: FormData) {
  await requireAdmin(); // Server Action là endpoint công khai: luôn kiểm tra quyền ở đây.
  const id = str(formData.get("id"), 40);
  const photo = str(formData.get("photo_url"), 400);
  if ((id && !UUID.test(id)) || (photo && !isOwnPartnerImageUrl(photo))) redirect(`${COUNCIL}?saved=invalid`);

  const from = str(formData.get("color_from"), 7);
  const to = str(formData.get("color_to"), 7);
  const { data, error } = await db().rpc("admin_advisor_save", {
    p_token: (await getSessionToken()) ?? "",
    p_id: (id || null) as unknown as string,
    p_sort: int(formData.get("sort_order")),
    p_icon: str(formData.get("icon"), 8),
    p_name: str(formData.get("name"), 60),
    p_role: str(formData.get("role_title"), 80),
    p_years: int(formData.get("years")),
    p_specialties: str(formData.get("specialties"), 200),
    p_cert: str(formData.get("cert"), 80),
    p_photo: photo,
    p_from: HEX.test(from) ? from : "#6B4F8E",
    p_to: HEX.test(to) ? to : "#9B6FBE",
    p_active: formData.get("is_active") === "on",
  });
  const res = data as unknown as { ok?: boolean } | null;
  if (error) {
    console.error("admin_advisor_save:", error.message);
    redirect(`${COUNCIL}?saved=error`);
  }
  if (!res?.ok) redirect(`${COUNCIL}?saved=invalid`);
  refresh();
  redirect(`${COUNCIL}?saved=${id ? "updated" : "added"}`);
}

export async function deleteAdvisorAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData.get("id"), 40);
  if (!UUID.test(id)) redirect(`${COUNCIL}?saved=error`);
  const { error } = await db().rpc("admin_advisor_delete", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) {
    console.error("admin_advisor_delete:", error.message);
    redirect(`${COUNCIL}?saved=error`);
  }
  refresh();
  redirect(`${COUNCIL}?saved=deleted`);
}

/** Lưu 3 chỉ số của Hội đồng (mỗi chỉ số một cặp id + giá trị + nhãn). */
export async function saveCouncilStatsAction(formData: FormData) {
  await requireAdmin();
  const ids = formData.getAll("stat_id").map(String);
  const values = formData.getAll("stat_value").map(String);
  const labels = formData.getAll("stat_label").map(String);
  const token = (await getSessionToken()) ?? "";
  for (let i = 0; i < ids.length; i++) {
    if (!UUID.test(ids[i])) continue;
    const { data, error } = await db().rpc("admin_council_stat_save", { p_token: token, p_id: ids[i], p_value: values[i] ?? "", p_label: labels[i] ?? "" });
    const res = data as unknown as { ok?: boolean } | null;
    if (error) {
      console.error("admin_council_stat_save:", error.message);
      redirect(`${COUNCIL}?saved=error`);
    }
    if (!res?.ok) redirect(`${COUNCIL}?saved=invalid_stat`);
  }
  refresh();
  redirect(`${COUNCIL}?saved=stats`);
}

export async function saveCourseAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData.get("id"), 40);
  const cover = str(formData.get("cover_url"), 400);
  if ((id && !UUID.test(id)) || (cover && !isOwnPartnerImageUrl(cover))) redirect(`${COURSES}?saved=invalid`);

  const { data, error } = await db().rpc("admin_course_save", {
    p_token: (await getSessionToken()) ?? "",
    p_id: (id || null) as unknown as string,
    p_sort: int(formData.get("sort_order")),
    p_icon: str(formData.get("icon"), 8),
    p_name: str(formData.get("name"), 80),
    p_desc: str(formData.get("description"), 400),
    p_price: int(formData.get("price")),
    p_teacher: str(formData.get("teacher"), 60),
    p_cover: cover,
    p_active: formData.get("is_active") === "on",
  });
  const res = data as unknown as { ok?: boolean } | null;
  if (error) {
    console.error("admin_course_save:", error.message);
    redirect(`${COURSES}?saved=error`);
  }
  if (!res?.ok) redirect(`${COURSES}?saved=invalid`);
  refresh();
  redirect(`${COURSES}?saved=${id ? "updated" : "added"}`);
}

export async function deleteCourseAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData.get("id"), 40);
  if (!UUID.test(id)) redirect(`${COURSES}?saved=error`);
  const { error } = await db().rpc("admin_course_delete", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) {
    console.error("admin_course_delete:", error.message);
    redirect(`${COURSES}?saved=error`);
  }
  refresh();
  redirect(`${COURSES}?saved=deleted`);
}
