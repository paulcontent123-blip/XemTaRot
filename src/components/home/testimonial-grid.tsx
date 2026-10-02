import { starString, type Testimonial } from "@/lib/data/home";

/** Lưới phản hồi của khách (dùng ở trang chủ và trang «Tất cả phản hồi»). */
export function TestimonialGrid({ items }: { items: Testimonial[] }) {
  return (
    <div className="rv-grid">
      {items.map((t) => (
        <div key={t.id} className="rv">
          <div className="rv-stars">{starString(t.stars)}</div>
          <div className="rv-text">&ldquo;{t.content}&rdquo;</div>
          <div className="rv-user">{t.author}</div>
          {t.topicLabel && <div className="rv-topic">{t.topicLabel}</div>}
        </div>
      ))}
    </div>
  );
}
