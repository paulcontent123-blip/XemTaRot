import Link from "next/link";
import { ContactForm } from "@/components/contact-form";
import { PageHead } from "@/components/page-head";
import { seoPage } from "@/lib/seo-crm";

export const generateMetadata = () => seoPage({
  title: "Liên hệ",
  description: "Liên hệ với XemTarot để được tư vấn, hợp tác hoặc góp ý.",
  path: "/lien-he",
});

export default function ContactPage() {
  return (
    <>
      <PageHead crumbs={[{ name: "Liên hệ", href: "/lien-he" }]} label="Liên hệ" title="Kết Nối Với" accent="XemTarot" />
      <section className="sec">
        <div className="contact-split">
          <ContactForm />
          <div>
            <div className="ci-box">
              <div className="ci-title">✨ Cam kết</div>
              <div className="flex flex-col gap-2 text-[12.5px] text-muted">
                <div>✓ Thông tin của bạn được giữ riêng tư, không chia sẻ</div>
                <div>✓ Phản hồi trong vòng 24 giờ làm việc</div>
                <div>✓ Rút bài và tra cứu ý nghĩa lá bài hoàn toàn miễn phí</div>
              </div>
            </div>
            <div className="ci-box">
              <div className="ci-title">🔮 Trong lúc chờ</div>
              <div className="flex flex-col gap-2">
                <Link href="/boi-bai-tarot" className="btn-main" style={{ fontSize: 13, padding: "10px 16px" }}>
                  🎴 Rút bài miễn phí
                </Link>
                <Link href="/y-nghia-la-bai" className="btn-ghost" style={{ fontSize: 13, padding: "9px 16px" }}>
                  📖 Tra cứu ý nghĩa lá bài
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
