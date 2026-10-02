import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { Pager } from "@/components/pager";
import { getSessionToken, requireUser } from "@/lib/auth";
import { getMyAiChats } from "@/lib/data/ai";
import { getAllCards } from "@/lib/data/cards";
import { getMyReadings } from "@/lib/data/readings";
import { getSpreads, getTopics } from "@/lib/data/reference";
import { pageHref, pageParam, paginate } from "@/lib/pagination";

export const metadata = { title: "Lịch sử xem bài" };

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** TechSpec 3.5: bảng ngày / loại / chủ đề / lá bài + Xuất PDF. Hai tab: rút bài thường và các câu hỏi AI Tarot. Chỉ gồm các lần xem khi đã đăng nhập. */
export default async function HistoryPage(props: PageProps<"/tai-khoan/lich-su">) {
  await requireUser();
  const sp = await props.searchParams;
  const ai = (Array.isArray(sp.loai) ? sp.loai[0] : sp.loai) === "ai";
  const token = (await getSessionToken()) ?? "";
  const [allReadings, allAiChats, spreads, topics, cards] = await Promise.all([getMyReadings(token, 200), getMyAiChats(token, 200), getSpreads(), getTopics(), getAllCards()]);
  const readingPage = paginate(allReadings, pageParam(sp.trang), 15);
  const aiPage = paginate(allAiChats, pageParam(sp.trang), 15);
  const readings = readingPage.rows;
  const aiChats = aiPage.rows;
  const spreadName = new Map(spreads.map((s) => [s.slug, s.name]));
  const topic = new Map(topics.map((t) => [t.slug, t]));
  const cardName = new Map(cards.map((c) => [c.slug, c.nameEn]));
  const cardLabel = (c: { slug: string; reversed?: boolean }) => `${cardName.get(c.slug) ?? c.slug}${c.reversed ? " (ngược)" : ""}`;

  return (
    <>
      <DashTopbar title="🔮 Lịch sử xem bài">
        <Link href={ai ? "/ai-tarot" : "/boi-bai-tarot"} className="btn-main" style={{ padding: "9px 18px", fontSize: 13 }}>
          {ai ? "🤖 Hỏi AI Tarot" : "🎴 Rút bài mới"}
        </Link>
      </DashTopbar>

      <div className="mb-4 flex flex-wrap gap-2">
        <Link href="/tai-khoan/lich-su" className={ai ? "btn-ghost" : "btn-main"} style={{ padding: "8px 18px", fontSize: 13 }}>
          🎴 Rút bài ({allReadings.length})
        </Link>
        <Link href="/tai-khoan/lich-su?loai=ai" className={ai ? "btn-main" : "btn-ghost"} style={{ padding: "8px 18px", fontSize: 13 }}>
          🤖 AI Tarot ({allAiChats.length})
        </Link>
      </div>

      {ai ? (
        <div className="dt-wrap">
          <table className="dt">
            <thead>
              <tr>
                <th>Ngày</th>
                <th>Câu hỏi</th>
                <th>Lá bài</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {allAiChats.length === 0 && (
                <tr>
                  <td colSpan={4} className="text-center text-muted" style={{ padding: 28 }}>
                    Bạn chưa hỏi AI Tarot khi đã đăng nhập. Các câu hỏi và lời giải sẽ được lưu tại đây.
                  </td>
                </tr>
              )}
              {aiChats.map((c) => (
                <tr key={c.id}>
                  <td className="whitespace-nowrap align-top text-[12.5px]">{fmt(c.created_at)}</td>
                  <td className="align-top text-[12.5px] text-ink">{c.question}</td>
                  <td className="align-top text-[12.5px] text-ink2">{c.cards.map(cardLabel).join(" · ")}</td>
                  <td className="align-top" style={{ minWidth: 150 }}>
                    <details>
                      <summary className="act-btn" style={{ display: "inline-block", cursor: "pointer" }}>
                        Xem lời giải
                      </summary>
                      <p className="mt-2 whitespace-pre-line text-[12.5px] leading-[1.7] text-ink2" style={{ maxWidth: 420 }}>
                        {c.answer}
                      </p>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="dt-wrap">
          <table className="dt">
            <thead>
              <tr>
                <th>Ngày</th>
                <th>Kiểu trải</th>
                <th>Chủ đề</th>
                <th>Lá bài</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {allReadings.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center text-muted" style={{ padding: 28 }}>
                    Bạn chưa có lần rút bài nào. Các lần rút khi đã đăng nhập sẽ được lưu tại đây.
                  </td>
                </tr>
              )}
              {readings.map((r) => {
                const t = topic.get(r.topic);
                return (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap text-[12.5px]">{fmt(r.created_at)}</td>
                    <td className="whitespace-nowrap text-[12.5px]">{spreadName.get(r.spread) ?? r.spread}</td>
                    <td className="whitespace-nowrap text-[12.5px]">{t ? `${t.icon} ${t.name}` : r.topic}</td>
                    <td className="text-[12.5px] text-ink2">{r.cards.map(cardLabel).join(" · ")}</td>
                    <td>
                      <div className="flex items-center justify-end gap-2">
                        <Link href={`/ket-qua/${r.id}`} className="act-btn">
                          Xem
                        </Link>
                        <a href={`/nhat-ky/${r.id}`} target="_blank" rel="noopener noreferrer" className="act-btn">
                          📄 PDF
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={(ai ? aiPage : readingPage).page} pages={(ai ? aiPage : readingPage).pages} total={(ai ? aiPage : readingPage).total} unit={ai ? "câu hỏi" : "lần rút"} href={(p) => pageHref("/tai-khoan/lich-su", { loai: ai ? "ai" : undefined }, "trang", p)} />
    </>
  );
}
