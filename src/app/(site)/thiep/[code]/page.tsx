import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/page-head";
import { getGiftCard } from "@/lib/data/gifts";

// Thiệp gửi riêng cho từng người nhận: không index.
export const metadata: Metadata = { title: "Thiệp quà tặng", robots: { index: false, follow: false } };

// Số buổi còn lại thay đổi theo từng lần dùng voucher.
export const dynamic = "force-dynamic";

const fmt = (iso: string) => new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export default async function GiftCardPage(props: PageProps<"/thiep/[code]">) {
  const card = await getGiftCard((await props.params).code);
  if (!card) notFound();

  const remaining = Math.max(0, card.sessions_total - card.sessions_used);
  const expired = new Date(card.expires_at).getTime() < new Date().getTime();
  const usable = remaining > 0 && !expired && card.status !== "redeemed";

  return (
    <>
      <PageHead
        dark
        crumbs={[
          { name: "Quà tặng", href: "/qua-tang" },
          { name: "Thiệp", href: `/thiep/${card.code}` },
        ]}
        label="🎁 Quà tặng tâm linh"
        title="Bạn nhận được"
        accent="một món quà"
        intro="Một trải nghiệm xem bài Tarot 1-1 cùng Reader chuyên nghiệp, gửi đến bạn từ người thương."
      />
      <section className="sec">
        <div className="gift-letter">
          <div className="gift-letter-ico">{card.icon}</div>
          <div className="gift-letter-pkg">{card.package_name}</div>
          <p className="gift-letter-to">Gửi {card.recipient_name ? <strong>{card.recipient_name}</strong> : "bạn"},</p>
          <p className="gift-letter-msg">{card.message ? `“${card.message}”` : "Chúc bạn một hành trình thật nhiều bình an và thấu hiểu chính mình."}</p>
          <p className="gift-letter-from">— {card.sender_name}</p>

          <div className="gift-code" aria-label="Mã quà tặng">
            <span>Mã kích hoạt</span>
            <strong>{card.code}</strong>
          </div>

          <ul className="gift-letter-facts">
            <li>
              🎴 Mỗi buổi: <strong>{card.plan_name ?? "xem bài 1-1"}</strong>
              {card.plan_time_label ? <> · {card.plan_time_label}</> : null}
            </li>
            <li>
              🔢 Còn <strong>{remaining}</strong>/{card.sessions_total} buổi
            </li>
            <li>
              ⏳ Hạn dùng đến <strong>{fmt(card.expires_at)}</strong>
              {expired && " (đã hết hạn)"}
            </li>
          </ul>

          {usable ? (
            <Link href={`/dat-lich?voucher=${encodeURIComponent(card.code)}`} className="btn-main" style={{ display: "inline-block", marginTop: 6 }}>
              📅 Đặt lịch ngay
            </Link>
          ) : (
            <p className="text-[13px] text-muted">{expired ? "Mã quà tặng này đã hết hạn sử dụng." : "Mã quà tặng này đã dùng hết số buổi."}</p>
          )}
          <p className="mt-4 text-[12px] text-muted">Không cần đăng ký tài khoản: chọn Reader, khung giờ, điền họ tên và Zalo — buổi xem bài được miễn phí.</p>
        </div>
      </section>
    </>
  );
}
