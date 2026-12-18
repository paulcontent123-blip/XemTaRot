import { AiChat, type AiHistoryView } from "@/components/ai/ai-chat";
import { UpgradeButton } from "@/components/ai/upgrade-button";
import { PageHead } from "@/components/page-head";
import { readAiIdentity } from "@/lib/ai/identity";
import { getSession } from "@/lib/auth";
import { getAiHistory, getAiStatus } from "@/lib/data/ai";
import { getAllCards } from "@/lib/data/cards";
import { getPlans } from "@/lib/data/home";
import { formatVnd, periodLabel } from "@/lib/format";
import { seoPage } from "@/lib/seo-crm";
import { cardSymbol } from "@/lib/tarot/symbol";

export const generateMetadata = () => seoPage({
  title: "AI Tarot 24/7 — Hỏi đáp Tarot với trí tuệ nhân tạo",
  description: "AI Tarot: đặt câu hỏi, lật 3 lá bài và nhận luận giải Tarot bằng trí tuệ nhân tạo, phân tích theo bối cảnh riêng của bạn. 1 câu miễn phí mỗi ngày.",
  path: "/ai-tarot",
});

// Trang phụ thuộc cookie/phiên (hạn mức + lịch sử chat theo từng người) nên luôn dựng theo từng request.
export const dynamic = "force-dynamic";

export default async function AiTarotPage() {
  const identity = await readAiIdentity();
  const session = await getSession();
  const [status, historyRows, plans, allCards] = await Promise.all([getAiStatus(identity), getAiHistory(identity), getPlans(), getAllCards()]);

  const bySlug = new Map(allCards.map((c) => [c.slug, c]));
  const history: AiHistoryView[] = historyRows.map((h) => ({
    id: h.id,
    question: h.question,
    answer: h.answer,
    cards: h.cards.flatMap((d) => {
      const c = bySlug.get(d.slug);
      return c ? [{ slug: c.slug, nameEn: c.nameEn, nameVi: c.nameVi, symbol: cardSymbol(c), reversed: d.reversed, position: d.position }] : [];
    }),
  }));

  const freePlan = plans.find((p) => p.isDefault) ?? plans[0];
  const aiPlan = plans.find((p) => p.slug === "ai-premium");

  return (
    <>
      <PageHead
        dark
        crumbs={[{ name: "AI Tarot", href: "/ai-tarot" }]}
        label="🤖 AI Tarot 24/7"
        title="Hỏi"
        accent="bất cứ điều gì"
        after="— Nhận câu trả lời ngay"
        intro="AI được huấn luyện sâu trên 78 lá bài · Phân tích theo bối cảnh riêng · Giọng văn thấu cảm, chữa lành"
      />
      <section className="sec">
        <div className="grid items-start gap-7 lg:grid-cols-[1fr_320px]">
          <AiChat
            initialRemaining={status.remaining}
            initialHistory={history}
            upgrade={aiPlan ? { slug: aiPlan.slug, name: aiPlan.name, price: aiPlan.price, originalPrice: aiPlan.originalPrice, perks: aiPlan.features } : null}
            account={session ? (session.displayName ?? session.email) : null}
          />

          <div>
            <div className="side-box">
              <div className="side-box-title">GÓI AI TAROT</div>
              <div className="flex flex-col gap-2.5">
                {freePlan && (
                  <div className="ai-plan">
                    <div className="ai-plan-name">Miễn phí</div>
                    <div className="ai-plan-price muted">0đ</div>
                    <div className="ai-plan-feat">{freePlan.features.join(" · ")}</div>
                  </div>
                )}
                {aiPlan && (
                  <div className="ai-plan hot">
                    <span className="ai-plan-badge">PHỔ BIẾN</span>
                    <div className="ai-plan-name">AI Không Giới Hạn</div>
                    <div className="ai-plan-price">
                      {formatVnd(aiPlan.price)}
                      <span>/{periodLabel(aiPlan.period)}</span>
                    </div>
                    {aiPlan.originalPrice ? <div className="ai-plan-orig">Giá gốc {formatVnd(aiPlan.originalPrice)}</div> : null}
                    <div className="ai-plan-feat">{aiPlan.features.join(" · ")}</div>
                    <UpgradeButton className="btn-main ai-plan-btn">Nâng cấp ngay</UpgradeButton>
                  </div>
                )}
              </div>
            </div>
            <div className="side-box" style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.7 }}>
              <div style={{ fontWeight: 600, color: "var(--ink)", marginBottom: 7 }}>💡 AI Tarot của chúng tôi</div>
              Không phải câu trả lời có sẵn — AI phân tích theo đúng bối cảnh bạn chia sẻ, kết hợp ý nghĩa 78 lá bài và trực giác năng lượng. Mỗi câu trả lời là duy nhất.
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
