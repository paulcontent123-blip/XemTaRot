import "server-only";

/** Bí mật dùng chung với database cho các hàm chỉ máy chủ được gọi (đăng ký OTP, webhook MoMo…). Xem migration registration_otp và .env.example. */
export function serverSecret() {
  const s = process.env.AUTH_SERVER_SECRET;
  if (!s || s.length < 32) throw new Error("Thiếu AUTH_SERVER_SECRET trong .env (xem .env.example)");
  return s;
}
