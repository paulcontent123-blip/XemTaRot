import Link from "next/link";
import { notFound } from "next/navigation";
import { InternalLinks } from "@/components/internal-links";
import { JsonLd } from "@/components/json-ld";
import { PageHead } from "@/components/page-head";
import { CardFace, CardTile } from "@/components/tarot/card-tile";
import {
  getAllCards,
  getCardBySlug,
  getCardMeanings,
  getCardSlugsWithContent,
  meaningKey,
  type Orientation,
} from "@/lib/data/cards";
import { getPublishedPosts } from "@/lib/data/posts";
import { getTopics } from "@/lib/data/reference";
import { pageMetadata } from "@/lib/seo";
import { ENABLE_REVERSED } from "@/lib/site";

export const dynamicParams = false;

export async function generateStaticParams() {
  return (await getAllCards()).map((c) => ({ slug: c.slug }));
}

export async function generateMetadata(props: PageProps<"/y-nghia-la-bai/[slug]">) {
  const card = await getCardBySlug((await props.params).slug);
  if (!card) return {};
  const hasContent = (await getCardSlugsWithContent()).has(card.slug);
  return pageMetadata({
    // Trang chưa có lời giải là nội dung mỏng — chặn index cho tới khi viết xong.
    noindex: !hasContent,
    title: `Ý nghĩa lá ${card.nameEn} (${card.nameVi}) trong Tarot`,
    description:
      card.summary ??
      `Ý nghĩa lá bài ${card.nameEn} – ${card.nameVi}: ${card.keywordsUpright.join(", ")}. Luận giải trong tình yêu, công việc, tài chính và sức khỏe.`,
    path: `/y-nghia-la-bai/${card.slug}`,
    type: "article",
  });
}

export default async function CardPage(props: PageProps<"/y-nghia-la-bai/[slug]">) {
  const card = await getCardBySlug((await props.params).slug);
  if (!card) notFound();

  const [all, meanings, posts, topics] = await Promise.all([
    getAllCards(),
    getCardMeanings(card.slug),
    getPublishedPosts({ cardSlug: card.slug, limit: 5 }),
    getTopics(),
  ]);
  const orientations: Orientation[] = ENABLE_REVERSED ? ["upright", "reversed"] : ["upright"];

  // Thứ tự: ý nghĩa chung (topic "general") trước, sau đó từng chủ đề theo sort_order.
  const sections = [
    { key: "general", label: "Ý nghĩa chung", icon: "✨" },
    ...topics.filter((t) => t.key !== "general").map((t) => ({ key: t.key, label: t.name, icon: t.icon })),
  ].flatMap((s) =>
    orientations.map((o) => ({
      icon: s.icon,
      heading: `${s.label}${o === "reversed" ? " (lá ngược)" : ""}`,
      question: `Lá ${card.nameEn}${o === "reversed" ? " ngược" : ""} ${s.key === "general" ? "có ý nghĩa gì" : `trong ${s.label.toLowerCase()} có ý nghĩa gì`}?`,
      content: meanings.get(meaningKey(card.slug, s.key, o)),
    })),
  );
  const written = sections.filter((s) => s.content);

  const idx = all.findIndex((c) => c.slug === card.slug);
  const prev = all[idx - 1];
  const next = all[idx + 1];
  const sameGroup = all
    .filter((c) => c.slug !== card.slug && c.arcana === card.arcana && c.suit?.key === card.suit?.key)
    .slice(0, 14);

  return (
    <>
      <PageHead
        crumbs={[
          { name: "Ý nghĩa lá bài", href: "/y-nghia-la-bai" },
          { name: card.nameEn, href: `/y-nghia-la-bai/${card.slug}` },
        ]}
        label={card.suit ? `Ẩn Phụ · Bộ ${card.suit.nameVi}` : `Ẩn Chính · Lá số ${card.number}`}
        title={`Ý nghĩa lá ${card.nameEn}`}
        accent={`(${card.nameVi})`}
      />
      <section className="sec">
        <div className="grid items-start gap-8 md:grid-cols-[200px_1fr]">
          <div className="mx-auto w-40 md:w-full">
            <CardFace card={card} />
          </div>
          <div>
            <div className="sg2" style={{ marginBottom: 16 }}>
              <Info label="Nhóm" value={card.suit ? `Ẩn Phụ — ${card.suit.nameEn}` : "Ẩn Chính (Major Arcana)"} />
              <Info label={card.suit ? "Nguyên tố" : "Số thứ tự"} value={card.suit ? card.suit.element : String(card.number)} />
            </div>
            <div className="hb" style={{ marginTop: 0 }}>
              <div className="hb-t">Từ khóa lá xuôi</div>
              <div className="hb-b">{card.keywordsUpright.join(" · ")}</div>
            </div>
            {ENABLE_REVERSED && (
              <div className="hb">
                <div className="hb-t">Từ khóa lá ngược</div>
                <div className="hb-b">{card.keywordsReversed.join(" · ")}</div>
              </div>
            )}
            {card.summary && <p className="mt-4 text-[15px] leading-[1.85] text-ink2">{card.summary}</p>}
          </div>
        </div>

        <div className="mt-10 grid gap-4">
          {sections.map((s) => (
            <section key={s.heading} className="form-box">
              <h2 className="form-title" style={{ marginBottom: 10 }}>
                {s.icon} {card.nameEn} — {s.heading}
              </h2>
              {s.content ? (
                <p className="text-[14px] leading-[1.85] text-ink2">{s.content}</p>
              ) : (
                <p className="text-[13px] italic text-faint">Nội dung đang được cập nhật.</p>
              )}
            </section>
          ))}
        </div>

        <div className="upsell mt-8">
          <div>
            <div className="text-[12.5px] font-semibold text-ora">Lá bài nào dành cho bạn hôm nay?</div>
            <div className="text-xs text-muted">Rút một lá Tarot miễn phí để nhận thông điệp trong ngày.</div>
          </div>
          <Link href="/boi-bai-tarot/hom-nay" className="btn-main" style={{ fontSize: 12, padding: "9px 16px", whiteSpace: "nowrap" }}>
            🎴 Rút bài miễn phí
          </Link>
        </div>

        <nav aria-label="Lá trước / lá sau" className="mt-8 flex justify-between gap-4">
          {prev ? (
            <Link href={`/y-nghia-la-bai/${prev.slug}`} className="pill">
              ← {prev.nameEn}
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link href={`/y-nghia-la-bai/${next.slug}`} className="pill">
              {next.nameEn} →
            </Link>
          )}
        </nav>

        <InternalLinks title="Bài viết liên quan" links={posts.map((p) => ({ href: `/blog/${p.slug}`, label: p.title }))} />

        {sameGroup.length > 0 && (
          <div className="mt-10">
            <div className="sec-label">{card.suit ? `Các lá khác trong bộ ${card.suit.nameVi}` : "Các lá Ẩn Chính khác"}</div>
            <div className="card-grid">
              {sameGroup.map((c) => (
                <CardTile key={c.slug} card={c} />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* FAQ schema chỉ dùng nội dung đã hiển thị trên trang. */}
      {written.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: written.map((s) => ({ "@type": "Question", name: s.question, acceptedAnswer: { "@type": "Answer", text: s.content } })),
          }}
        />
      )}
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="dcard" style={{ padding: 14 }}>
      <div className="dcard-l">{label}</div>
      <div className="font-serif text-lg font-semibold text-ora">{value}</div>
    </div>
  );
}
