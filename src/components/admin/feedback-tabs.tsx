import Link from "next/link";
import { getModerationCounts } from "@/lib/data/admin-feedback";

/** Thanh chuyển giữa hai trang kiểm duyệt ý kiến khách: Phản hồi (khiếu nại) và Đánh giá Reader. Hiện số mục cần xử lý. */
export async function FeedbackTabs({ active }: { active: "feedback" | "ratings" }) {
  const { feedbackNew, ratingReview } = await getModerationCounts();
  const tabs = [
    { key: "feedback", href: "/admin/phan-hoi", label: "💬 Phản hồi của khách", n: feedbackNew },
    { key: "ratings", href: "/admin/danh-gia", label: "⭐ Đánh giá Reader", n: ratingReview },
  ] as const;
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} className={active === t.key ? "btn-main" : "btn-ghost"} style={{ padding: "8px 18px", fontSize: 13 }}>
          {t.label}
          {t.n > 0 && <span className="nav-badge" style={{ marginLeft: 8, display: "inline-block" }}>{t.n}</span>}
        </Link>
      ))}
    </div>
  );
}
