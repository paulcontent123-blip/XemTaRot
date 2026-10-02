import Link from "next/link";
import { SITE } from "@/lib/site";

type FooterLink = { label: string; href?: string };

/** Chân trang theo thiết kế gốc (document/xemtarot_final.html): giới thiệu + 3 cột Xem bài / Hợp tác / Liên hệ. */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="ft-inner">
        <div className="ft-grid">
          <div>
            <div className="ft-logo">
              🔮 Xem<em>Tarot</em>.com.vn
            </div>
            <div className="ft-about">Nền tảng Tarot online hàng đầu Việt Nam. Rút bài miễn phí · AI 24/7 · Reader 1-1 chuyên nghiệp.</div>
            <div className="ft-disc">
              Tarot mang tính định hướng tham khảo. Không thay thế tư vấn y tế, pháp lý hay tài chính. Quyết định cuối cùng luôn thuộc về bạn.
            </div>
          </div>
          <FooterCol
            title="Xem bài"
            links={[
              { href: "/boi-bai-tarot", label: "Rút bài miễn phí" },
              { href: "/ai-tarot", label: "AI Tarot 24/7" },
              { href: "/dat-lich", label: "Đặt lịch Reader" },
              { href: "/qua-tang", label: "Quà tặng tâm linh" },
            ]}
          />
          <FooterCol
            title="Hợp tác"
            links={[
              { href: "/hop-tac", label: "Gia nhập Reader" },
              { href: "/hop-tac", label: "XemTarot Academy" },
              { href: "/hop-tac", label: "Sự kiện B2B" },
              { href: "/hop-tac", label: "Affiliate Program" },
            ]}
          />
          <FooterCol
            title="Liên hệ"
            links={[{ label: "📞 0912 xxx xxx" }, { label: "💬 Zalo: XemTarot" }, { href: "/blog", label: "Blog Tarot" }, { label: "🌟 VEA Media · Vận hành" }]}
          />
        </div>
        <div className="ft-bot">
          <span>
            © {new Date().getFullYear()} {SITE.domain} — Thuộc VEA Media / VEA Group
          </span>
          <span>Chính sách bảo mật · Điều khoản</span>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: FooterLink[] }) {
  return (
    <div className="ft-col">
      <h4>{title}</h4>
      {links.map((l) =>
        l.href ? (
          <Link key={l.label} href={l.href}>
            {l.label}
          </Link>
        ) : (
          <span key={l.label}>{l.label}</span>
        ),
      )}
    </div>
  );
}
