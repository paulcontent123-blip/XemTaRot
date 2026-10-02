"use server";

import { revalidatePath } from "next/cache";
import { getSessionToken, requireStaff } from "@/lib/auth";
import { getAllCards } from "@/lib/data/cards";
import { destroyImage, isOwnImageUrl, signUpload } from "@/lib/cloudinary";
import { db } from "@/lib/supabase/server";

const publicIdOf = (slug: string) => `xemtarot/cards/${slug}`;

async function assertCard(slug: string) {
  if (!(await getAllCards()).some((c) => c.slug === slug)) throw new Error("Lá bài không tồn tại.");
}

/** Bước 1: cấp chữ ký để trình duyệt tải ảnh lên Cloudinary. */
export async function signCardImageUploadAction(slug: string) {
  await requireStaff();
  await assertCard(slug);
  return signUpload(publicIdOf(slug));
}

/** Bước 2: lưu URL ảnh (đã tải lên xong) vào cards.image_url. */
export async function saveCardImageAction(slug: string, url: string): Promise<{ ok: boolean; error?: string }> {
  await requireStaff();
  await assertCard(slug);
  if (!isOwnImageUrl(url, publicIdOf(slug))) return { ok: false, error: "Đường dẫn ảnh không hợp lệ." };
  const { error } = await db().rpc("admin_card_set_image", { p_token: (await getSessionToken()) ?? "", p_slug: slug, p_url: url });
  if (error) {
    console.error("admin_card_set_image:", error.message);
    return { ok: false, error: "Lưu không thành công, vui lòng thử lại." };
  }
  revalidateCard(slug);
  return { ok: true };
}

export async function removeCardImageAction(slug: string): Promise<{ ok: boolean; error?: string }> {
  await requireStaff();
  await assertCard(slug);
  try {
    await destroyImage(publicIdOf(slug));
  } catch (e) {
    console.error(e);
    return { ok: false, error: "Không xóa được ảnh trên Cloudinary, vui lòng thử lại." };
  }
  const { error } = await db().rpc("admin_card_set_image", { p_token: (await getSessionToken()) ?? "", p_slug: slug, p_url: "" });
  if (error) return { ok: false, error: "Không cập nhật được database." };
  revalidateCard(slug);
  return { ok: true };
}

function revalidateCard(slug: string) {
  revalidatePath("/admin/anh-la-bai");
  revalidatePath(`/y-nghia-la-bai/${slug}`);
  revalidatePath("/y-nghia-la-bai");
}
