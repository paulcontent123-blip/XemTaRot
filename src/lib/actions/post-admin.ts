"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionToken, requireStaff } from "@/lib/auth";
import { isOwnPostImageUrl } from "@/lib/cloudinary";
import { isPostStatus } from "@/lib/data/admin-posts";
import { getAllCards } from "@/lib/data/cards";
import { sanitizePostHtml } from "@/lib/post-html";
import { db } from "@/lib/supabase/server";

const LIST = "/admin/blog";
const UUID = /^[0-9a-f-]{36}$/i;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function refreshPublic(slug?: string) {
  revalidatePath(LIST);
  revalidatePath("/blog");
  revalidatePath("/sitemap.xml");
  revalidatePath("/blog/[slug]", "page");
  revalidatePath("/blog/danh-muc/[slug]", "page");
  if (slug) revalidatePath(`/blog/${slug}`);
}

export async function savePostAction(formData: FormData) {
  await requireStaff(); // Server Action là endpoint công khai: luôn kiểm tra quyền ở đây.
  const idRaw = String(formData.get("id") ?? "");
  const id = UUID.test(idRaw) ? idRaw : null;
  const back = id ? `${LIST}/${id}` : `${LIST}/new`;

  const title = String(formData.get("title") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim();
  const status = String(formData.get("status") ?? "");
  const cover = String(formData.get("cover_url") ?? "").trim();
  // Trình soạn WYSIWYG gửi HTML; làm sạch ở server (không tin dữ liệu từ trình duyệt).
  const content = sanitizePostHtml(String(formData.get("content") ?? "").slice(0, 400_000), { onlyOwnImages: true });

  if (title.length < 3 || title.length > 200) redirect(`${back}?saved=title`);
  if (!SLUG.test(slug) || slug.length > 120) redirect(`${back}?saved=slug`);
  if (!isPostStatus(status)) redirect(`${back}?saved=error`);
  if (cover && !isOwnPostImageUrl(cover)) redirect(`${back}?saved=cover`);

  const cardSlugs = new Set((await getAllCards()).map((c) => c.slug));
  const related = formData
    .getAll("related")
    .map(String)
    .filter((s) => cardSlugs.has(s))
    .slice(0, 20);

  // Ô datetime-local là giờ Việt Nam (UTC+7, không có giờ mùa hè).
  const pubRaw = String(formData.get("published_at") ?? "");
  const publishedAt = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(pubRaw) ? new Date(`${pubRaw}:00+07:00`).toISOString() : null;

  const { data, error } = await db().rpc("admin_post_save", {
    p_token: (await getSessionToken()) ?? "",
    p_id: id as string,
    p_slug: slug,
    p_title: title,
    p_excerpt: String(formData.get("excerpt") ?? "").slice(0, 500),
    p_content: content,
    p_content_format: "html",
    p_cover_url: cover,
    p_category_slug: String(formData.get("category_slug") ?? ""),
    p_related: related,
    p_meta_title: String(formData.get("meta_title") ?? "").slice(0, 120),
    p_meta_description: String(formData.get("meta_description") ?? "").slice(0, 300),
    p_status: status,
    p_published_at: publishedAt as string,
  });
  if (error) {
    if (error.code === "23505") redirect(`${back}?saved=dup`);
    console.error("admin_post_save:", error.message);
    redirect(`${back}?saved=error`);
  }
  refreshPublic(slug);
  redirect(`${LIST}/${data as unknown as string}?saved=1`);
}

export async function deletePostAction(formData: FormData) {
  await requireStaff();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) redirect(`${LIST}?saved=error`);
  const { error } = await db().rpc("admin_post_delete", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) {
    console.error("admin_post_delete:", error.message);
    redirect(`${LIST}?saved=error`);
  }
  refreshPublic();
  redirect(`${LIST}?saved=deleted`);
}

export async function saveCategoryAction(formData: FormData) {
  await requireStaff();
  const slug = String(formData.get("slug") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  if (!SLUG.test(slug) || slug.length > 60 || name.length < 2 || name.length > 60) redirect(`${LIST}/danh-muc?saved=invalid`);
  const { error } = await db().rpc("admin_category_save", {
    p_token: (await getSessionToken()) ?? "",
    p_slug: slug,
    p_name: name,
    p_icon: String(formData.get("icon") ?? "").slice(0, 8),
    p_description: String(formData.get("description") ?? "").slice(0, 300),
  });
  if (error) {
    console.error("admin_category_save:", error.message);
    redirect(`${LIST}/danh-muc?saved=error`);
  }
  refreshPublic();
  redirect(`${LIST}/danh-muc?saved=1`);
}

export async function deleteCategoryAction(formData: FormData) {
  await requireStaff();
  const slug = String(formData.get("slug") ?? "");
  if (!SLUG.test(slug)) redirect(`${LIST}/danh-muc?saved=error`);
  const { error } = await db().rpc("admin_category_delete", { p_token: (await getSessionToken()) ?? "", p_slug: slug });
  if (error) redirect(`${LIST}/danh-muc?saved=error`);
  refreshPublic();
  redirect(`${LIST}/danh-muc?saved=deleted`);
}
