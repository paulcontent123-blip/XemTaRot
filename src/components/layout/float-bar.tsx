import Link from "next/link";

/** Nút nổi góc phải dưới (thiết kế gốc). Trên mobile chỉ hiện icon. */
export function FloatBar() {
  return (
    <div className="float-bar">
      <Link href="/boi-bai-tarot" className="fb fb-free" aria-label="Rút bài miễn phí">
        🎴 <span className="fb-label">Rút bài miễn phí</span>
      </Link>
      <Link href="/ai-tarot" className="fb fb-ai" aria-label="AI Tarot 24/7">
        🤖 <span className="fb-label">AI Tarot 24/7</span>
      </Link>
      <Link href="/lien-he" className="fb fb-zalo" aria-label="Liên hệ">
        💬 <span className="fb-label">Liên hệ</span>
      </Link>
    </div>
  );
}
