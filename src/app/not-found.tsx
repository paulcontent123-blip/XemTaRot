import Link from "next/link";

export default function NotFound() {
  return (
    <div className="auth-screen">
      <div className="auth-box text-center">
        <div className="auth-logo-ico">🔮</div>
        <div className="font-serif text-6xl font-bold text-amb">404</div>
        <h1 className="auth-logo-text mt-3">Không tìm thấy trang</h1>
        <p className="auth-logo-sub mb-6">Trang bạn tìm không tồn tại hoặc đã được chuyển đi.</p>
        <div className="flex flex-col gap-2">
          <Link href="/boi-bai-tarot" className="submit-btn">
            🎴 Rút bài miễn phí
          </Link>
          <Link href="/" className="auth-note" style={{ marginTop: 0 }}>
            ← Về trang chủ
          </Link>
        </div>
      </div>
    </div>
  );
}
