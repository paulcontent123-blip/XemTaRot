import Link from "next/link";
import { AccountButton } from "@/components/layout/account-button";
import { MobileNav, NavLinks, type NavItem } from "@/components/layout/nav-links";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { getCategories } from "@/lib/data/posts";
import { getTopics } from "@/lib/data/reference";

/**
 * Thanh menu theo thiết kế gốc (logo · menu có dropdown · nút bên phải).
 * Nội dung menu lấy từ database. Không đọc cookie để trang công khai vẫn là HTML tĩnh.
 */
export async function SiteHeader() {
  const [topics, categories] = await Promise.all([getTopics(), getCategories()]);

  const items: NavItem[] = [
    { href: "/", label: "Trang chủ" },
    {
      href: "/boi-bai-tarot",
      label: "Xem Bài Free",
      children: topics.filter((t) => !t.isPremium).map((t) => ({ href: `/boi-bai-tarot/${t.slug}`, label: `${t.icon} ${t.name}` })),
    },
    { href: "/ai-tarot", label: "🤖 AI Tarot 24/7" },
    // Các trang dưới đây chưa được làm: tạm trỏ tới route dự kiến, sẽ làm từng trang sau.
    {
      href: "/dat-lich",
      label: "Đặt Lịch Reader",
      children: [
        { href: "/dat-lich?goi=co-ban", label: "Gói Cơ bản · 99k" },
        { href: "/dat-lich?goi=tieu-chuan", label: "Gói Tiêu chuẩn · 199k" },
        { href: "/dat-lich?goi=healing", label: "Gói Healing · 350k" },
        { href: "/dat-lich?goi=vip-nam", label: "Gói VIP Năm · 1.5tr" },
        { href: "/dat-lich#reader", label: "Tất cả Reader" },
      ],
    },
    { href: "/qua-tang", label: "🎁 Quà Tặng" },
    {
      href: "/hop-tac",
      label: "Hợp Tác",
      children: [
        { href: "/hop-tac#tuyen-reader", label: "🧑‍🎤 Tuyển dụng Reader" },
        { href: "/hop-tac#academy", label: "🎓 XemTarot Academy" },
        { href: "/hop-tac#b2b", label: "🏢 Sự kiện B2B" },
        { href: "/hop-tac#affiliate", label: "📢 Affiliate & Referral" },
        { href: "/hop-tac#banner", label: "📣 Đặt banner quảng cáo →", separatorBefore: true },
      ],
    },
    {
      href: "/blog",
      label: "Blog",
      children: categories.map((c) => ({ href: `/blog/danh-muc/${c.slug}`, label: `${c.icon} ${c.name}` })),
    },
    { href: "/lien-he", label: "Liên Hệ" },
  ];

  return (
    <nav className="site-nav" aria-label="Menu chính">
      <Link href="/" className="nav-logo" aria-label="XemTarot.com.vn — Trang chủ">
        <span className="nav-logo-ico">🔮</span>
        <span className="nav-logo-text">XemTarot</span>
        <span className="nav-logo-sub">.com.vn</span>
      </Link>
      <NavLinks items={items} />
      <div className="nav-r">
        <ThemeToggle />
        <Link href="/boi-bai-tarot" className="btn-sm hide-md">
          Rút bài free
        </Link>
        <Link href="/dat-lich" className="btn-cta-nav hide-md">
          Đặt lịch
        </Link>
        {/* Trang đăng nhập chung: đã đăng nhập thì tự chuyển về /admin hoặc /tai-khoan theo role. */}
        <AccountButton className="btn-cta-nav hide-md" />
        <MobileNav items={items} />
      </div>
    </nav>
  );
}
