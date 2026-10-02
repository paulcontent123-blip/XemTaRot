"use server";

import { randomBytes } from "node:crypto";
import { requireAdmin } from "@/lib/auth";
import { signUpload } from "@/lib/cloudinary";

/** Cấp chữ ký tải ảnh đối tác (ảnh Hội đồng Cố vấn, ảnh khóa học) lên Cloudinary; public_id ngẫu nhiên nên đổi ảnh không đụng ảnh khác. */
export async function signPartnerImageUploadAction() {
  await requireAdmin();
  return signUpload(`xemtarot/partners/${randomBytes(8).toString("hex")}`);
}
