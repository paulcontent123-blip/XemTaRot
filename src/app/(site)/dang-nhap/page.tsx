import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { getSession, homeFor } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Đăng nhập",
  robots: { index: false, follow: false },
};

/** Trang đăng nhập chung cho mọi role. Đăng nhập xong mỗi role về trang chính của mình (homeFor). */
export default async function LoginPage(props: PageProps<"/dang-nhap">) {
  const session = await getSession();
  if (session) redirect(homeFor(session.role));
  const { next, reset } = await props.searchParams;

  return (
    <AuthCard title="XemTarot" subtitle="Đăng nhập vào tài khoản của bạn">
      <LoginForm next={typeof next === "string" ? next : undefined} resetDone={reset === "1"} />
    </AuthCard>
  );
}
