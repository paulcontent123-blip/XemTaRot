import { PendingOrders } from "@/components/payment/pending-orders";
import { GiftFlow } from "@/components/gift/gift-flow";
import { PageHead } from "@/components/page-head";
import { getGiftPackages } from "@/lib/data/home";
import { seoPage } from "@/lib/seo-crm";

export const generateMetadata = () => seoPage({
  title: "Quà tặng tâm linh — Tặng E-Voucher xem bài Tarot",
  description: "Tặng người thân E-Voucher xem bài Tarot 1-1 cùng Reader: gói Tiêu chuẩn, Healing, VIP. Thiệp điện tử kèm mã kích hoạt gửi qua Zalo hoặc Email.",
  path: "/qua-tang",
});

const STEPS = [
  { icon: "🛒", title: "Chọn gói", text: "Chọn gói xem bài phù hợp với người nhận" },
  { icon: "💳", title: "Thanh toán", text: "Chuyển khoản VietQR ngay sau khi gửi yêu cầu" },
  { icon: "✉️", title: "Thiệp gửi tới", text: "Thiệp điện tử kèm mã gửi qua Zalo/Email cho người nhận" },
  { icon: "🌸", title: "Người nhận dùng", text: "Kích hoạt mã và đặt lịch với Reader" },
];

export default async function GiftPage(props: PageProps<"/qua-tang">) {
  const sp = await props.searchParams;
  const goi = Array.isArray(sp.goi) ? sp.goi[0] : sp.goi;
  const packages = await getGiftPackages();

  return (
    <>
      <PageHead
        dark
        crumbs={[{ name: "Quà tặng", href: "/qua-tang" }]}
        label="🎁 Quà tặng tâm linh"
        title="Gửi Tặng"
        accent="Trải Nghiệm Chữa Lành"
        intro="Mua E-Voucher · Thiệp điện tử kèm mã kích hoạt gửi qua Zalo/Email · Nhận yêu cầu 24/7"
      />
      <section className="sec">
        <PendingOrders />
        <GiftFlow packages={packages} initial={goi ?? ""} />

        <div className="mt-8 rounded-[var(--r2)] border-[1.5px] border-border bg-surface p-6">
          <div className="sec-label" style={{ marginBottom: 14 }}>
            Cách gửi quà tặng
          </div>
          <div className="grid gap-4 text-center" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
            {STEPS.map((s) => (
              <div key={s.title}>
                <div className="mb-2 text-[28px]">{s.icon}</div>
                <div className="mb-1 text-[13px] font-semibold text-ink">{s.title}</div>
                <div className="text-xs text-muted">{s.text}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
