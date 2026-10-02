import { AccountShell, type NavItem } from "@/components/account-shell";
import { SiteHeader } from "@/components/site-header";
import { requireStaff } from "@/lib/auth";
import { getModerationCounts } from "@/lib/data/admin-feedback";

// Menu quản trị theo TechSpec 3.4.
const NAV: NavItem[] = [
  { href: "/admin", label: "Tổng quan", icon: "📊" },
  { href: "/admin/loi-giai", label: "Lời giải lá bài", icon: "🃏", section: "Nội dung" },
  { href: "/admin/anh-la-bai", label: "Ảnh lá bài", icon: "🖼️" },
  { href: "/admin/blog", label: "Blog CMS", icon: "📝" },
  // Lead chứa thông tin cá nhân → chỉ admin thấy (xem bên dưới).
  { href: "/admin/leads", label: "Lead", icon: "📋", section: "Khách hàng" },
  { href: "/admin/bookings", label: "Đặt lịch", icon: "📅" },
  { href: "/admin/gifts", label: "Quà tặng", icon: "🎁" },
  { href: "/admin/thanh-toan", label: "Thanh toán", icon: "💳" },
  { href: "/admin/tai-khoan-ngan-hang", label: "Tài khoản nhận tiền", icon: "🏦" },
  { href: "/admin/readers", label: "Quản lý Reader", icon: "🧑‍🎤" },
  { href: "/admin/danh-gia", label: "Đánh giá Reader", icon: "⭐" },
  { href: "/admin/phan-hoi", label: "Phản hồi của khách", icon: "💬" },
  { href: "/admin/nguoi-dung", label: "Người dùng", icon: "👥" },
  { href: "/admin/hop-tac", label: "Đơn hợp tác", icon: "🤝", section: "Hợp tác" },
  { href: "/admin/hoi-dong", label: "Hội đồng Cố vấn", icon: "🏛" },
  { href: "/admin/khoa-hoc", label: "Khóa học Academy", icon: "🎓" },
  { href: "/admin/affiliate", label: "Affiliate", icon: "💰" },
  { href: "/admin/cai-dat", label: "Cài đặt", icon: "⚙️", section: "Hệ thống" },
  { href: "/admin/ho-so", label: "Hồ sơ & mật khẩu", icon: "👤" },
];

// Chứa thông tin cá nhân của khách hoặc cấu hình hệ thống → chỉ admin thấy.
const ADMIN_ONLY = new Set(["/admin/leads", "/admin/bookings", "/admin/gifts", "/admin/thanh-toan", "/admin/tai-khoan-ngan-hang", "/admin/readers", "/admin/danh-gia", "/admin/phan-hoi", "/admin/nguoi-dung", "/admin/hop-tac", "/admin/hoi-dong", "/admin/khoa-hoc", "/admin/affiliate", "/admin/cai-dat"]);

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaff();
  const mod = session.role === "admin" ? await getModerationCounts().catch(() => ({ feedbackNew: 0, ratingReview: 0 })) : { feedbackNew: 0, ratingReview: 0 };
  const badges: Record<string, number> = { "/admin/phan-hoi": mod.feedbackNew, "/admin/danh-gia": mod.ratingReview };
  return (
    <>
      <SiteHeader />
      <AccountShell session={session} nav={NAV.filter((n) => !ADMIN_ONLY.has(n.href) || session.role === "admin").map((n) => ({ ...n, badge: badges[n.href] }))}>
        {children}
      </AccountShell>
    </>
  );
}
