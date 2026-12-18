import Link from "next/link";
import { PageHead } from "@/components/page-head";
import { getSpreads } from "@/lib/data/reference";
import { seoPage } from "@/lib/seo-crm";

export const generateMetadata = () => seoPage({
  title: "Các kiểu trải bài Tarot phổ biến",
  description: "Hướng dẫn các kiểu trải bài Tarot: 1 lá, 3 lá Quá khứ – Hiện tại – Tương lai, 5 lá và Celtic Cross 10 lá.",
  path: "/trai-bai",
});

export default async function SpreadsPage() {
  const spreads = await getSpreads();
  return (
    <>
      <PageHead
        crumbs={[{ name: "Trải bài", href: "/trai-bai" }]}
        label="Kiểu trải bài"
        title="Các Kiểu"
        accent="Trải Bài Tarot"
        intro="Mỗi kiểu trải bài có số lá và ý nghĩa vị trí riêng. Chọn một kiểu để xem hướng dẫn và rút bài ngay."
      />
      <section className="sec">
        <div className="topic-grid">
          {spreads.map((s) => (
            <Link key={s.slug} href={`/trai-bai/${s.slug}`} className="tc">
              <div className="tc-ico">🎴</div>
              <h2 className="tc-name">{s.h1}</h2>
              <p className="tc-desc">{s.description}</p>
              <span className="tc-badge tc-vip">{s.positions.length} lá</span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
