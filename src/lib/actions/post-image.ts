"use server";

import { randomBytes } from "node:crypto";
import { requireStaff } from "@/lib/auth";
import { signUpload } from "@/lib/cloudinary";

/** Cấp chữ ký tải ảnh bìa blog lên Cloudinary (public_id ngẫu nhiên: đổi/xóa ảnh bìa không đụng ảnh của bài khác). */
export async function signPostImageUploadAction() {
  await requireStaff();
  return signUpload(`xemtarot/posts/${randomBytes(8).toString("hex")}`);
}
