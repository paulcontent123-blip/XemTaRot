import "server-only";
import { createHash } from "node:crypto";

/**
 * Cloudinary không dùng SDK: trình duyệt tải ảnh thẳng lên Cloudinary bằng chữ ký do server cấp
 * (ảnh không đi qua server nên không vướng giới hạn kích thước Server Action), server chỉ ký và lưu URL.
 * Ảnh đặt public_id cố định theo đối tượng (vd. xemtarot/cards/the-fool) + overwrite → thay ảnh không để lại ảnh mồ côi.
 */
export function cloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) throw new Error("Thiếu CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET trong .env");
  return { cloudName, apiKey, apiSecret };
}

/** Chữ ký Cloudinary: SHA-1 của các tham số (sắp xếp theo tên, nối `k=v&`) + api_secret. */
export function signParams(params: Record<string, string | number | boolean>) {
  const { apiSecret } = cloudinaryConfig();
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(toSign + apiSecret).digest("hex");
}

/** Thông số để trình duyệt tải ảnh lên đúng public_id (chữ ký chỉ dùng được cho public_id này, hết hạn nhanh). */
export function signUpload(publicId: string) {
  const { cloudName, apiKey } = cloudinaryConfig();
  const params = { allowed_formats: "jpg,jpeg,png,webp", invalidate: true, overwrite: true, public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  return { cloudName, apiKey, ...params, signature: signParams(params) };
}

/** URL ảnh hợp lệ = ảnh của chính tài khoản Cloudinary này, đúng public_id (chặn lưu URL tùy ý vào database). */
export function isOwnImageUrl(url: string, publicId: string) {
  const { cloudName } = cloudinaryConfig();
  const prefix = `https://res.cloudinary.com/${cloudName}/image/upload/`;
  if (!url.startsWith(prefix)) return false;
  // .../upload/v123456/xemtarot/cards/the-fool.jpg
  return new RegExp(`^v\d+/${publicId.replace(/[/.]/g, "\$&")}\.(jpg|jpeg|png|webp)$`).test(url.slice(prefix.length));
}

/** Ảnh bìa bài blog: public_id ngẫu nhiên do server cấp (xemtarot/posts/<id>) — xem signPostImageUploadAction. */
export function isOwnPostImageUrl(url: string) {
  const { cloudName } = cloudinaryConfig();
  const prefix = `https://res.cloudinary.com/${cloudName}/image/upload/`;
  return url.startsWith(prefix) && /^v\d+\/xemtarot\/posts\/[a-z0-9]{8,32}\.(jpg|jpeg|png|webp)$/.test(url.slice(prefix.length));
}

export async function destroyImage(publicId: string) {
  const { cloudName, apiKey } = cloudinaryConfig();
  const params = { invalidate: true, public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const body = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), api_key: apiKey, signature: signParams(params) });
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, { method: "POST", body });
  if (!res.ok) throw new Error(`Cloudinary destroy lỗi ${res.status}`);
}

/** Ảnh đối tác (Hội đồng Cố vấn, khóa học Academy): public_id ngẫu nhiên do server cấp (xemtarot/partners/<id>) — xem signPartnerImageUploadAction. */
export function isOwnPartnerImageUrl(url: string) {
  const { cloudName } = cloudinaryConfig();
  const prefix = `https://res.cloudinary.com/${cloudName}/image/upload/`;
  return url.startsWith(prefix) && /^v\d+\/xemtarot\/partners\/[a-z0-9]{8,32}\.(jpg|jpeg|png|webp)$/.test(url.slice(prefix.length));
}
