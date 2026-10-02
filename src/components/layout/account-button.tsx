"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

type Role = "admin" | "editor" | "user";

// Khớp với ROLE_HINT_COOKIE trong src/lib/auth.ts (cookie không httpOnly, chỉ chứa role).
const ROLE_HINT_COOKIE = "xt_role";

function readRole(): Role | null {
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${ROLE_HINT_COOKIE}=([^;]*)`));
  const v = m ? decodeURIComponent(m[1]) : null;
  return v === "admin" || v === "editor" || v === "user" ? v : null;
}

// Cookie không có sự kiện thay đổi: đọc lại mỗi lần component render (đổi trang sau khi đăng nhập/đăng xuất làm nó render lại).
const noopSubscribe = () => () => {};

/** Role của người đang đăng nhập (chỉ để hiển thị). Server render luôn là null → trang công khai vẫn tĩnh. */
export function useRoleHint(): Role | null {
  usePathname(); // render lại khi chuyển trang để đọc cookie mới
  return useSyncExternalStore(noopSubscribe, readRole, () => null);
}

export function accountLink(role: Role | null) {
  if (role === "admin" || role === "editor") return { href: "/admin", label: "⚙ Quản trị" };
  if (role === "user") return { href: "/tai-khoan", label: "👤 Tài khoản" };
  return { href: "/dang-nhap", label: "Đăng nhập" };
}

/** Nút cuối thanh menu: "Đăng nhập" → sau khi đăng nhập thành "⚙ Quản trị" hoặc "👤 Tài khoản". */
export function AccountButton({ className }: { className?: string }) {
  const { href, label } = accountLink(useRoleHint());
  return (
    <Link href={href} className={className}>
      {label}
    </Link>
  );
}
