import { signPostImageUploadAction } from "@/lib/actions/post-image";

export const POST_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const POST_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** Kiểm tra ảnh trước khi tải lên; trả về thông báo lỗi hoặc null nếu hợp lệ. */
export function checkPostImage(file: File) {
  if (!POST_IMAGE_TYPES.includes(file.type)) return "Chỉ nhận ảnh JPG, PNG hoặc WebP.";
  if (file.size > POST_IMAGE_MAX_BYTES) return "Ảnh quá lớn (tối đa 5MB).";
  return null;
}

/** Tải ảnh thẳng từ trình duyệt lên Cloudinary bằng chữ ký do server cấp (public_id ngẫu nhiên). Trả về URL https của ảnh. */
export async function uploadPostImage(file: File): Promise<string> {
  return uploadSignedImage(file, await signPostImageUploadAction());
}

type Signed = Awaited<ReturnType<typeof signPostImageUploadAction>>;

/** Tải ảnh lên Cloudinary bằng thông số đã được server ký (dùng chung cho ảnh bài viết, ảnh đối tác…). */
export async function uploadSignedImage(file: File, s: Signed): Promise<string> {
  const form = new FormData();
  form.set("file", file);
  form.set("api_key", s.apiKey);
  form.set("timestamp", String(s.timestamp));
  form.set("signature", s.signature);
  form.set("public_id", s.public_id);
  form.set("overwrite", String(s.overwrite));
  form.set("invalidate", String(s.invalidate));
  form.set("allowed_formats", s.allowed_formats);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${s.cloudName}/image/upload`, { method: "POST", body: form });
  const data = (await res.json()) as { secure_url?: string; error?: { message: string } };
  if (!res.ok || !data.secure_url) throw new Error(data.error?.message ?? "Tải ảnh lên không thành công.");
  return data.secure_url;
}
