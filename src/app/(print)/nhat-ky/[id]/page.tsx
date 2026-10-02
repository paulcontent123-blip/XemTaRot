import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AutoPrint } from "@/components/print/auto-print";
import { getSavedReading, resolveReading } from "@/lib/data/readings";
import { getSpreadBySlug, getTopicBySlug } from "@/lib/data/reference";
import { SITE } from "@/lib/site";
import { cardSymbol } from "@/lib/tarot/symbol";

// Trang in riêng (không menu/footer của site) — TechSpec 3.3 "PDF Nhật Ký Năng Lượng": người dùng lưu thành PDF bằng window.print().
export const metadata: Metadata = {
  title: "Nhật ký Năng lượng",
  robots: { index: false, follow: false },
};

const QUOTES = [
  "Lá bài không quyết định số phận — nó soi sáng con đường để bạn tự chọn bước đi.",
  "Mọi câu trả lời bạn tìm kiếm đều đã nằm sẵn trong trực giác của chính mình.",
  "Hãy lắng nghe vũ trụ, nhưng người dẫn đường cuối cùng vẫn là trái tim bạn.",
  "Chuyển hóa bắt đầu từ khoảnh khắc bạn dám nhìn thẳng vào điều mình đang né tránh.",
];

/** 80 ngôi sao ở vị trí cố định (sinh từ số ngẫu nhiên giả lập) để trang render giống nhau ở server và client. */
const STARS = (() => {
  let s = 20260929;
  const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  return Array.from({ length: 80 }, () => ({ x: rnd() * 100, y: rnd() * 100, size: 1 + rnd() * 2.2, delay: rnd() * 4 }));
})();

export default async function PrintReadingPage(props: PageProps<"/nhat-ky/[id]">) {
  const saved = await getSavedReading((await props.params).id);
  if (!saved) notFound();
  const [spread, topic] = await Promise.all([getSpreadBySlug(saved.spread), getTopicBySlug(saved.topic)]);
  if (!spread || !topic) notFound();
  const reading = await resolveReading(spread, topic, saved.cards);
  const quote = QUOTES[saved.id.charCodeAt(0) % QUOTES.length];
  const date = new Date(saved.createdAt).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });

  return (
    <main className="nk">
      <AutoPrint />
      <div className="nk-stars" aria-hidden>
        {STARS.map((st, i) => (
          <span key={i} className="nk-star" style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.size, height: st.size, animationDelay: `${st.delay}s` }} />
        ))}
      </div>

      <div className="nk-page">
        <header className="nk-head">
          <div className="nk-brand">🔮 {SITE.name}</div>
          <h1 className="nk-title">Nhật Ký Năng Lượng</h1>
          <p className="nk-sub">Kết quả trải bài Tarot của riêng bạn</p>
        </header>

        <section className="nk-info">
          <div>
            <span>Ngày rút</span>
            <strong>{date}</strong>
          </div>
          <div>
            <span>Kiểu trải</span>
            <strong>{spread.name}</strong>
          </div>
          <div>
            <span>Số lá</span>
            <strong>{reading.cards.length} lá</strong>
          </div>
          <div>
            <span>Chủ đề</span>
            <strong>
              {topic.icon} {topic.name}
            </strong>
          </div>
        </section>

        <section className="nk-cards">
          {reading.cards.map((rc, i) => (
            <article key={rc.card.slug} className="nk-card">
              <div className="nk-pos">
                {reading.cards.length > 1 ? `${i + 1}. ` : ""}
                {rc.position.name}
              </div>
              <div className="nk-ico" style={rc.reversed ? { transform: "rotate(180deg)" } : undefined}>
                {cardSymbol(rc.card)}
              </div>
              <h2 className="nk-name">{rc.card.nameEn}</h2>
              <div className="nk-vi">
                {rc.card.nameVi}
                {rc.reversed ? " · Ngược" : ""}
              </div>
              <p className="nk-msg">{rc.meaning}</p>
            </article>
          ))}
        </section>

        <section className="nk-summary">
          <div className="nk-summary-t">🔮 Thông điệp tổng hợp</div>
          <ul>
            {reading.summary.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        <blockquote className="nk-quote">“{quote}”</blockquote>

        <footer className="nk-foot">
          <div>{SITE.name} · Tarot chỉ mang tính tham khảo và định hướng tinh thần.</div>
          <div>© {new Date().getFullYear()} VEA Media · Vận hành bởi VEA Group</div>
        </footer>
      </div>
    </main>
  );
}
