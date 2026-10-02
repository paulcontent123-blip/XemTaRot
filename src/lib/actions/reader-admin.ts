"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionToken, requireAdmin } from "@/lib/auth";
import { listAdminReaders, slugify } from "@/lib/data/admin-readers";
import { db } from "@/lib/supabase/server";

const LIST = "/admin/readers";
const lines = (v: FormDataEntryValue | null, max: number) =>
  String(v ?? "")
    .split(/\r?\n|,/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, max);
const num = (v: FormDataEntryValue | null, fallback: number) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
};

function refresh() {
  revalidatePath(LIST);
  revalidatePath("/");
  revalidatePath("/dat-lich");
}

export async function saveReaderAction(formData: FormData) {
  await requireAdmin(); // Server Action là endpoint công khai: luôn kiểm tra quyền ở đây.
  const isNew = formData.get("mode") === "create";
  const name = String(formData.get("name") ?? "").trim();
  const experience = String(formData.get("experience_label") ?? "").trim();
  const icon = String(formData.get("icon") ?? "").trim() || "🔮";
  const rating = num(formData.get("rating"), 5);
  const stars = Math.round(num(formData.get("stars"), 5));
  const reviewCount = Math.round(num(formData.get("review_count"), 0));
  const sortOrder = Math.round(num(formData.get("sort_order"), 0));
  const back = isNew ? `${LIST}/new` : `${LIST}/${String(formData.get("slug") ?? "")}`;

  if (name.length < 2 || name.length > 60 || experience.length < 1 || experience.length > 30 || icon.length > 8 || rating < 0 || rating > 5 || stars < 0 || stars > 5 || reviewCount < 0 || reviewCount > 1_000_000) {
    redirect(`${back}?saved=invalid`);
  }

  let slug = String(formData.get("slug") ?? "");
  if (isNew) {
    const base = slugify(name) || "reader";
    const taken = new Set((await listAdminReaders()).map((r) => r.slug));
    slug = base;
    for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  } else if (!/^[a-z0-9-]+$/.test(slug)) {
    redirect(`${LIST}?saved=error`);
  }

  const { error } = await db().rpc("admin_reader_save", {
    p_token: (await getSessionToken()) ?? "",
    p_slug: slug,
    p_sort_order: sortOrder,
    p_icon: icon,
    p_name: name,
    p_experience_label: experience,
    p_specialties: lines(formData.get("specialties"), 8),
    p_energy: String(formData.get("energy") ?? "").slice(0, 120),
    p_tagline: String(formData.get("tagline") ?? "").slice(0, 200),
    p_rating: rating,
    p_stars: stars,
    p_review_count: reviewCount,
    p_is_active: formData.get("is_active") === "on",
    p_reviews: lines(formData.get("reviews"), 10).map((r) => r.slice(0, 500)),
  });
  if (error) {
    console.error("admin_reader_save:", error.message);
    redirect(`${back}?saved=error`);
  }
  refresh();
  redirect(`${LIST}?saved=${isNew ? "created" : "updated"}`);
}

export async function deleteReaderAction(formData: FormData) {
  await requireAdmin();
  const slug = String(formData.get("slug") ?? "");
  if (!/^[a-z0-9-]+$/.test(slug)) redirect(`${LIST}?saved=error`);
  const { error } = await db().rpc("admin_reader_delete", { p_token: (await getSessionToken()) ?? "", p_slug: slug });
  if (error) {
    // 23503: Reader đã có lịch đặt → giữ lại lịch sử, chỉ cho ẩn.
    redirect(`${LIST}?saved=${error.code === "23503" ? "in_use" : "error"}`);
  }
  refresh();
  redirect(`${LIST}?saved=deleted`);
}
