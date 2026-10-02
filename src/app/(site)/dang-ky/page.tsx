import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";
import { getSession, homeFor } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Đăng ký tài khoản",
  robots: { index: false, follow: false },
};

export default async function RegisterPage() {
  const session = await getSession();
  if (session) redirect(homeFor(session.role));

  return (
    <AuthCard title="Đăng ký tài khoản" subtitle="Lưu lịch sử xem bài và nhận ưu đãi thành viên">
      <RegisterForm />
    </AuthCard>
  );
}
