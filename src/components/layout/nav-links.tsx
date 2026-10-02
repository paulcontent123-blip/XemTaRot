"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { accountLink, useRoleHint } from "./account-button";

export type NavItem = {
  href: string;
  label: string;
  /** Menu thả xuống khi rê chuột */
  children?: { href: string; label: string; separatorBefore?: boolean }[];
};

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Menu chính trên desktop. Là client component chỉ để tô sáng mục đang xem (.nl.on). */
export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <div className="nav-links">
      {items.map((item) => {
        const cls = `nl${isActive(pathname, item.href) ? " on" : ""}`;
        if (!item.children?.length) {
          return (
            <Link key={item.href} href={item.href} className={cls}>
              {item.label}
            </Link>
          );
        }
        return (
          <div key={item.href} className="nav-drop">
            <Link href={item.href} className={cls}>
              {item.label}
            </Link>
            <div className="ddm">
              {item.children.map((c) => (
                <div key={c.href}>
                  {c.separatorBefore && <div className="dd-sep" />}
                  <Link href={c.href} className="ddi">
                    {c.label}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Menu cho màn hình nhỏ (thiết kế gốc chưa có). Đóng lại sau khi bấm link. */
export function MobileNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const account = accountLink(useRoleHint());
  return (
    <details className="nav-mobile" key={pathname}>
      <summary className="btn-sm" aria-label="Mở menu">
        ☰ Menu
      </summary>
      <nav aria-label="Menu mobile" className="nav-mobile-panel">
        {items.map((item) => (
          <div key={item.href}>
            <Link href={item.href} className={`ddi${isActive(pathname, item.href) ? " text-ora font-semibold" : ""}`}>
              {item.label}
            </Link>
            {item.children?.map((c) => (
              <Link key={c.href} href={c.href} className="ddi pl-7">
                {c.label}
              </Link>
            ))}
          </div>
        ))}
        <div className="dd-sep" />
        <Link href="/dat-lich" className="ddi font-semibold text-ora">
          📅 Đặt lịch
        </Link>
        <Link href={account.href} className="ddi font-semibold text-ora">
          {account.href === "/dang-nhap" ? "Đăng nhập / Đăng ký" : account.label}
        </Link>
      </nav>
    </details>
  );
}
