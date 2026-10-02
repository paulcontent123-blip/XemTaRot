import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "xt_session"; // khớp với src/lib/auth.ts

/**
 * Chỉ chạy cho khu vực cần đăng nhập (/admin, /tai-khoan). Trang công khai không đi qua đây nên vẫn là HTML tĩnh.
 * Kiểm tra sơ bộ: không có cookie phiên → chuyển về /dang-nhap?next=...
 * Việc kiểm tra token với database và phân quyền do requireRole() làm trong từng trang / Server Action.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = "/dang-nhap";
  url.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/tai-khoan", "/tai-khoan/:path*"],
};
