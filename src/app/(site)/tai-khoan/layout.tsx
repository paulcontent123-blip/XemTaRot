import type { Metadata } from "next";
import { AccountShell, type NavItem } from "@/components/account-shell";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: { default: "Tài khoản", template: "%s | Tài khoản XemTarot" },
  robots: { index: false, follow: false },
};

// Menu khách hàng theo TechSpec 3.5.
const NAV: NavItem[] = [
  { href: "/tai-khoan", label: "Tổng quan", icon: "🏠" },
  { href: "/tai-khoan/lich-su", label: "Lịch sử xem bài", icon: "🔮" },
  { href: "/tai-khoan/tu-van", label: "Câu hỏi tổng hợp", icon: "💬" },
  { href: "/tai-khoan/lich-hen", label: "Lịch đã đặt", icon: "📅" },
  { href: "/tai-khoan/qua-tang", label: "Quà đã tặng", icon: "🎁" },
  { href: "/tai-khoan/goi", label: "Gói & Thanh toán", icon: "🚀", section: "Cài đặt" },
  { href: "/tai-khoan/ho-so", label: "Hồ sơ & mật khẩu", icon: "👤" },
];

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const session = await requireUser();
  return (
    <AccountShell session={session} nav={NAV}>
      {children}
    </AccountShell>
  );
}
