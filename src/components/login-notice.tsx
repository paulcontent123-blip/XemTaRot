import Link from "next/link";

/** Thông báo khách chưa đăng nhập bấm dùng một dịch vụ cần tài khoản (rút bài, AI Tarot). */
export function LoginNotice({ what }: { what: string }) {
  return (
    <p role="alert" className="login-notice">
      🔒 Bạn cần <strong>đăng ký / đăng nhập</strong> để {what}. Tài khoản hoàn toàn miễn phí.{" "}
      <Link href="/dang-ky" className="font-semibold text-ora underline">
        Đăng ký ngay
      </Link>{" "}
      ·{" "}
      <Link href="/dang-nhap" className="font-semibold text-ora underline">
        Đăng nhập
      </Link>
    </p>
  );
}
