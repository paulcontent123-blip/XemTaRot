import Link from "next/link";
import type { Topic } from "@/lib/tarot/types";

/** Thẻ chủ đề (thiết kế gốc .tc): icon · tên đầy đủ · mô tả · huy hiệu Miễn phí/VIP. */
export function TopicCards({ topics, headingLevel = "h3" }: { topics: Topic[]; headingLevel?: "h2" | "h3" }) {
  const H = headingLevel;
  return (
    <div className="topic-grid">
      {topics.map((t) => (
        <Link key={t.slug} href={`/boi-bai-tarot/${t.slug}`} className="tc">
          <div className="tc-ico">{t.icon}</div>
          <H className="tc-name">{t.fullName}</H>
          <p className="tc-desc">{t.shortDescription}</p>
          <span className={`tc-badge ${t.isPremium ? "tc-vip" : "tc-free"}`}>{t.isPremium ? "VIP" : "Miễn phí"}</span>
        </Link>
      ))}
    </div>
  );
}

/** Khối "Xem theo chủ đề" ở cuối các trang xem bài. */
export function TopicGrid({ topics, exclude, title = "Xem theo chủ đề" }: { topics: Topic[]; exclude?: string; title?: string }) {
  return (
    <div className="mt-10">
      <div className="sec-label">{title}</div>
      <TopicCards topics={topics.filter((t) => t.slug !== exclude)} headingLevel="h2" />
    </div>
  );
}
