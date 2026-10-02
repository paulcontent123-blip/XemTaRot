"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type DashNavItem = {
  href: string;
  label: string;
  icon: string;
  /** Chức năng chưa làm: hiện trên menu nhưng không bấm được. */
  soon?: boolean;
  /** Nhãn nhóm hiển thị phía trên mục này (thiết kế gốc: .dash-sec-label). */
  section?: string;
  /** Số mục cần xử lý, hiện thành chấm đỏ cạnh tên mục (0 / bỏ trống = ẩn). */
  badge?: number;
};

/** Menu sidebar dashboard. Client component chỉ để tô sáng mục đang xem (.dash-mi.active). */
export function DashNav({ items }: { items: DashNavItem[] }) {
  const pathname = usePathname();
  // Mục khớp dài nhất là mục đang xem (để "/admin" không sáng khi đang ở "/admin/blog").
  const active = items
    .filter((i) => !i.soon && (pathname === i.href || pathname.startsWith(`${i.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav aria-label="Menu tài khoản" className="dash-nav">
      {items.map((n) => (
        <div key={n.href}>
          {n.section && <div className="dash-sec-label">{n.section}</div>}
          {n.soon ? (
            <span className="dash-mi soon" aria-disabled title="Sắp ra mắt">
              <span className="mi-ico">{n.icon}</span>
              {n.label}
              <span className="dash-soon">Sắp có</span>
            </span>
          ) : (
            <Link href={n.href} className={`dash-mi${n.href === active ? " active" : ""}`} aria-current={n.href === active ? "page" : undefined}>
              <span className="mi-ico">{n.icon}</span>
              {n.label}
              {!!n.badge && <span className="nav-badge" aria-label={`${n.badge} mục cần xử lý`}>{n.badge > 99 ? "99+" : n.badge}</span>}
            </Link>
          )}
        </div>
      ))}
    </nav>
  );
}
