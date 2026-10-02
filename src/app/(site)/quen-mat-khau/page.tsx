import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotForm } from "@/components/auth/forgot-form";
import { getSession, homeFor } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Quên mật khẩu",
  robots: { index: false, follow: false },
};

/** Đặt lại mật khẩu bằng mã OTP gửi qua email. Đã đăng nhập thì dùng trang Hồ sơ để đổi mật khẩu. */
export default async function ForgotPasswordPage() {
  const session = await getSession();
  if (session) redirect(homeFor(session.role));

  return (
    <AuthCard title="XemTarot" subtitle="Đặt lại mật khẩu">
      <ForgotForm />
    </AuthCard>
  );
}
