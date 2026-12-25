import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { BlogGrid } from "@/components/blog-grid";
import { ReaderGrid } from "@/components/home/reader-grid";
import { TestimonialGrid } from "@/components/home/testimonial-grid";
import { JsonLd } from "@/components/json-ld";
import { HomeDraw } from "@/components/tarot/home-draw";
import { TopicCards } from "@/components/topic-grid";
import { getHubs } from "@/lib/data/partnership";
import { getGiftPackages, getHomeStats, getPartners, getReaders, getTestimonials } from "@/lib/data/home";
import { getCategories, getPublishedPosts } from "@/lib/data/posts";
import { getSpreads, getTopics } from "@/lib/data/reference";
import { formatVnd, formatVndShort } from "@/lib/format";
import { seoPage } from "@/lib/seo-crm";
import { SITE } from "@/lib/site";

// Title + description nguyên văn từ thiết kế gốc.
// Trang chủ dựng lại mỗi 10 phút để các con số (lượt rút bài, Reader, đánh giá) luôn mới.
export const revalidate = 600;

/** 1234 → "1,2K+"; dưới 1000 giữ nguyên. */
function shortCount(n: number) {
  if (n < 1000) return String(n);
  const k = n < 1_000_000 ? n / 1000 : n / 1_000_000;
  return `${(Math.floor(k * 10) / 10).toString().replace(".", ",")}${n < 1_000_000 ? "K" : "M"}+`;
}

const HOME_TITLE = "XemTarot.com.vn — Tarot Online · AI 24/7 · Reader 1-1";
const HOME_DESCRIPTION =
  "XemTarot.com.vn — Bói bài Tarot online miễn phí. Rút bài AI 24/7, đặt lịch Reader 1-1, học Tarot, quà tặng tâm linh.";

export async function generateMetadata(): Promise<Metadata> {
  const meta = await seoPage({ title: HOME_TITLE, description: HOME_DESCRIPTION, path: "/" });
  // Tiêu đề trang chủ không đi qua mẫu "%s | XemTarot".
  return typeof meta.title === "string" ? { ...meta, title: { absolute: meta.title } } : meta;
}

// Chưa có trang đặt lịch / mua quà: các nút đó tạm dẫn về form liên hệ.
const BOOKING_HREF = "/dat-lich";
/** Số Reader / phản hồi hiện ở trang chủ; phần còn lại xem ở trang danh sách riêng (có phân trang). */
const FEATURED_READERS = 4;
const FEATURED_TESTIMONIALS = 6;

/**
 * Trang chủ — bố cục và câu chữ theo đúng document/xemtarot_final.html.
 * Danh sách (chủ đề, Reader, phản hồi, quà tặng, đối tác, blog) lấy từ database.
 */
export default async function HomePage() {
  const [stats, topics, spreads, readers, testimonials, gifts, partners, posts, categories, hubs] = await Promise.all([
    getHomeStats(),
    getTopics(),
    getSpreads(),
    getReaders(),
    getTestimonials(),
    getGiftPackages(),
    getPartners(),
    getPublishedPosts({ limit: 4 }),
    getCategories(),
    getHubs(),
  ]);
  const featuredReaders = readers.toSorted((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount).slice(0, FEATURED_READERS);
  const featuredTestimonials = testimonials.slice(0, FEATURED_TESTIMONIALS);
  // Khung rút bài: 4 chủ đề chính (không gồm "Hôm nay" và chủ đề VIP), như thiết kế gốc.
  const drawTopics = topics.filter((t) => !t.isPremium && t.key !== "general");
  const oneCard = spreads.find((s) => s.positions.length === 1) ?? spreads[0];

  // Các con số tính từ database (xem getHomeStats).
  const freeLimit = stats.freePlan?.aiDailyLimit;
  const aiPriceShort = stats.aiPlan ? `${formatVndShort(stats.aiPlan.price)}/tháng` : null;
  const heroStats = [
    stats.totalDraws > 0 && { n: shortCount(stats.totalDraws), l: "Lượt rút bài" },
    stats.readerCount > 0 && { n: String(stats.readerCount), l: "Reader chuyên nghiệp" },
    stats.avgRating !== null && { n: `${stats.avgRating.toFixed(1)}★`, l: "Đánh giá trung bình" },
    aiPriceShort && { n: "AI 24/7", l: `Từ ${aiPriceShort}` },
  ].filter((x): x is { n: string; l: string } => Boolean(x));

  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "WebSite", name: SITE.name, url: SITE.url, inLanguage: "vi" }} />

      {/* ── HERO ── */}
      <div className="hero">
        <div className="hero-inner">
          <div>
            <div className="hero-label">✦ Nền tảng Tarot hàng đầu Việt Nam</div>
            <h1 className="hero-h">
              Lắng nghe vũ trụ,
              <br />
              hiểu rõ <i>chính mình</i>
            </h1>
            <p className="hero-sub">
              Rút bài Tarot miễn phí với trải nghiệm lật bài {stats.cardCount} lá vòng cung sống động. Hỏi AI Tarot 24/7. Hoặc đặt lịch 1-1 với Reader
              chuyên nghiệp.
            </p>
            <div className="hero-acts">
              <Link href="/boi-bai-tarot" className="btn-main">
                🎴 Rút bài ngay — miễn phí
              </Link>
              <Link href="/ai-tarot" className="btn-ghost">
                🤖 Hỏi AI Tarot
              </Link>
            </div>
            <div className="hero-stats">
              {heroStats.map((st, i) => (
                <Fragment key={st.l}>
                  {i > 0 && <div className="hdiv" />}
                  <Stat n={st.n} l={st.l} />
                </Fragment>
              ))}
            </div>
          </div>
          <HomeDraw
            topics={drawTopics.map((t) => ({ slug: t.slug, name: t.name, fullName: t.fullName, icon: t.icon, isPremium: t.isPremium }))}
            oneCardSpread={oneCard.slug}
            initialTopic={drawTopics[0]?.slug ?? topics[0].slug}
          />
        </div>
      </div>

      {/* ── TOPICS ── */}
      <div className="bg-sec">
        <div className="sec">
          <div className="sec-label">Chọn chủ đề</div>
          <h2 className="sec-h">
            Hôm nay bạn muốn <b>xem điều gì?</b>
          </h2>
          <TopicCards topics={topics} />
        </div>
      </div>

      {/* ── AI TAROT PREVIEW ── */}
      <div className="sec">
        <div className="grid items-center gap-10 md:grid-cols-2">
          <div>
            <div className="sec-label">Mới · AI Tarot 24/7</div>
            <h2 className="sec-h">
              Hỏi <b>bất cứ điều gì</b>,<br />
              nhận câu trả lời ngay
            </h2>
            <p className="sec-p">
              Không cần chờ Reader online. AI Tarot của chúng tôi được huấn luyện sâu trên {stats.cardCount} lá bài, phân tích theo bối cảnh riêng của bạn,
              bằng giọng văn thấu cảm và chữa lành.
            </p>
            {freeLimit != null && stats.aiPlan && (
              <div className="hb">
                <div className="hb-t">Miễn phí {freeLimit} câu/ngày</div>
                <div className="hb-b">
                  Gói không giới hạn chỉ từ <strong>{formatVnd(stats.aiPlan.price)}/tháng</strong> — ít hơn một tách cà phê.
                </div>
              </div>
            )}
            <Link href="/ai-tarot" className="btn-main">
              Thử AI Tarot miễn phí →
            </Link>
          </div>
          <div className="ai-demo">
            <div className="ai-header">
              <div className="ai-dot" />
              <div className="ai-dot" />
              <div className="ai-dot" />
              <div className="ai-title" style={{ marginLeft: 6 }}>
                🔮 AI Tarot · Online
              </div>
              {aiPriceShort && <div className="ai-sub">{aiPriceShort} không giới hạn</div>}
            </div>
            <div className="ai-msgs">
              <div className="msg-ai">Xin chào ✨ Hôm nay bạn muốn hỏi về điều gì? Hãy chia sẻ thật lòng — tôi ở đây để lắng nghe.</div>
              <div className="msg-user">Mình và người yêu vừa cãi nhau vì chuyện tiền bạc, không biết có chia tay không...</div>
              <div className="msg-ai">
                Tôi cảm nhận được sự lo lắng trong lời bạn chia sẻ 🌙 Hãy để tôi trải 3 lá bài — Quá khứ · Hiện tại · Tiềm năng — để nhìn sâu
                vào năng lượng của mối quan hệ này...
              </div>
            </div>
            {/* Gửi câu hỏi → chuyển sang trang AI Tarot (không cần JavaScript). */}
            <form action="/ai-tarot" className="ai-input-row">
              <input className="ai-inp" name="q" placeholder="Hỏi bất cứ điều gì..." aria-label="Câu hỏi cho AI Tarot" />
              <button className="ai-send">Gửi</button>
            </form>
            <div className="ai-limit">
              {freeLimit != null ? `${freeLimit} câu hỏi miễn phí mỗi ngày · ` : ""}
              <Link href="/ai-tarot" className="font-semibold text-ora">
                Nâng cấp để hỏi không giới hạn →
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="sdiv" />

      {/* ── READERS ── */}
      {readers.length > 0 && (
        <div className="sec">
          <div className="sec-head">
            <div>
              <div className="sec-label">Đội ngũ Reader</div>
              <h2 className="sec-h" style={{ fontSize: 28 }}>
                Reader <b>nổi bật</b>
              </h2>
            </div>
            <Link href="/doi-ngu-reader" className="btn-ghost" style={{ padding: "8px 18px", fontSize: 12.5 }}>
              Xem tất cả{readers.length > FEATURED_READERS ? ` (${readers.length})` : ""} →
            </Link>
          </div>
          <ReaderGrid readers={featuredReaders} />
        </div>
      )}

      {/* ── REVIEWS ── */}
      {testimonials.length > 0 && (
        <div className="bg-sec">
          <div className="sec">
            <div className="sec-label">Phản hồi thật</div>
            <h2 className="sec-h">
              Khách hàng <b>chia sẻ gì?</b>
            </h2>
            <TestimonialGrid items={featuredTestimonials} />
            {testimonials.length > FEATURED_TESTIMONIALS && (
              <div style={{ marginTop: 20, textAlign: "center" }}>
                <Link href="/phan-hoi-khach-hang" className="btn-ghost" style={{ padding: "8px 18px", fontSize: 12.5 }}>
                  Xem tất cả {testimonials.length} phản hồi →
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── GIFTING PREVIEW ── */}
      {gifts.length > 0 && (
        <div className="sec">
          <div className="sec-label">🎁 Quà tặng tâm linh</div>
          <h2 className="sec-h">
            Gửi tặng <b>trải nghiệm chữa lành</b>
          </h2>
          <p className="sec-p">
            Người trẻ tặng nhau trải nghiệm tinh thần. Mua E-Voucher xem Tarot, hệ thống tự gửi thiệp điện tử kèm mã kích hoạt qua Zalo/Email.
          </p>
          <div className="gift-grid">
            {gifts.map((g) => (
              <div key={g.id} className="gift-card" data-ribbon={g.ribbon ?? undefined}>
                <div className="gf-ico">{g.icon}</div>
                <div className="gf-name">{g.name}</div>
                <div className="gf-desc">{g.description}</div>
                <div className="gf-price">{g.priceLabel}</div>
                <Link href={`/qua-tang?goi=${g.slug}`} className="gf-btn">
                  🎁 Mua tặng ngay
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── HỢP TÁC (xem trước, TechSpec 3.1: Partnership hub preview) ── */}
      {hubs.length > 0 && (
        <div className="sec">
          <div className="sec-label">🤝 Hợp tác cùng XemTarot</div>
          <h2 className="sec-h">
            Cơ hội <b>hợp tác</b>
          </h2>
          <div className="hub-mini-grid">
            {hubs.map((h) => (
              <Link key={h.key} href={`/hop-tac#${h.key === "reader" ? "tuyen-reader" : h.key}`} className="hub-mini">
                <div className="hub-ico" style={{ marginBottom: 4 }}>
                  {h.icon}
                </div>
                <div className="hub-title">{h.title}</div>
                <div className="hub-mini-desc">{h.description}</div>
                <div className="hub-mini-cta">Tìm hiểu →</div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* ── PARTNER ── */}
      {partners.length > 0 && (
        <div className="ps" aria-label="Đối tác">
          <div className="ps-track">
            {[...partners, ...partners].map((p, i) => (
              <div key={`${p.id}-${i}`} className="ps-item" aria-hidden={i >= partners.length}>
                {p.url ? (
                  <a href={p.url} className="ps-logo" target="_blank" rel="noopener noreferrer" tabIndex={i >= partners.length ? -1 : undefined}>
                    {p.label}
                  </a>
                ) : (
                  <div className="ps-logo">{p.label}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── BLOG ── */}
      {posts.length > 0 && (
        <div className="bg-sec">
          <div className="sec">
            <div className="sec-head">
              <div>
                <div className="sec-label">Blog</div>
                <h2 className="sec-h" style={{ fontSize: 28 }}>
                  Kiến thức <b>Tarot &amp; Tâm linh</b>
                </h2>
              </div>
              <Link href="/blog" className="btn-ghost" style={{ padding: "8px 18px", fontSize: 12.5 }}>
                Xem tất cả →
              </Link>
            </div>
            <BlogGrid posts={posts} categories={categories} />
          </div>
        </div>
      )}

      {/* ── CTA ── */}
      <div className="border-y border-line px-4 py-[52px] sm:px-8" style={{ background: "linear-gradient(145deg,var(--bg3),var(--bg2))" }}>
        <div className="mx-auto max-w-[1100px] text-center">
          <div className="mb-3.5 text-4xl">🔮</div>
          <h2 className="mb-2.5 font-serif text-[30px] font-normal text-ink sm:text-4xl">
            Vũ trụ luôn có câu trả lời
            <br />
            <i className="text-ora">dành cho bạn</i>
          </h2>
          <p className="mx-auto mb-6 max-w-[480px] text-sm leading-[1.85] text-muted">
            Tarot không cố định tương lai. Tarot giúp bạn hiểu rõ bản thân, thấy rõ các lựa chọn và tự quyết định con đường của mình.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <Link href="/boi-bai-tarot" className="btn-main">
              🎴 Rút bài miễn phí
            </Link>
            <Link href={BOOKING_HREF} className="btn-ghost">
              Đặt lịch Reader 1-1
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}

function Stat({ n, l }: { n: string; l: string }) {
  return (
    <div>
      <div className="hs-n">{n}</div>
      <div className="hs-l">{l}</div>
    </div>
  );
}
