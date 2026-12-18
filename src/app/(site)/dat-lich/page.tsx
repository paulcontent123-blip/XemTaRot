import { ConsultPromo } from "@/components/consult/consult-promo";
import { PendingOrders } from "@/components/payment/pending-orders";
import { BookingFlow } from "@/components/booking/booking-flow";
import { PageHead } from "@/components/page-head";
import { getSession } from "@/lib/auth";
import { getConsultConfig } from "@/lib/data/consult";
import { getBookingConfig, getBookingPlans } from "@/lib/data/booking";
import { getReaders } from "@/lib/data/home";
import { getTopics } from "@/lib/data/reference";
import { seoPage } from "@/lib/seo-crm";

export const generateMetadata = () => seoPage({
  title: "Đặt lịch xem bài Tarot 1-1 cùng Reader",
  description: "Đặt lịch xem bài Tarot 1-1 với Reader chuyên nghiệp qua Zalo Video / Zoom. Chọn gói, chọn Reader và khung giờ phù hợp. Không hợp năng lượng — đổi Reader miễn phí.",
  path: "/dat-lich",
});

export default async function BookingPage(props: PageProps<"/dat-lich">) {
  const sp = await props.searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const [plans, readers, topics, config, consult, session] = await Promise.all([getBookingPlans(), getReaders(), getTopics(), getBookingConfig(), getConsultConfig(), getSession()]);

  return (
    <>
      <PageHead
        crumbs={[{ name: "Đặt lịch Reader", href: "/dat-lich" }]}
        label="Đặt lịch 1-1"
        title="Gói Xem Bài"
        accent="Cùng Reader"
        intro="Cam kết xem bài 1-1. Không hợp năng lượng — đổi Reader miễn phí 100%. Có đồng hồ đếm ngược phiên xem trực tiếp."
      />
      <section className="sec">
        <PendingOrders />
        <BookingFlow
          plans={plans}
          readers={readers}
          topics={topics.filter((t) => !t.isPremium).map((t) => ({ key: t.key, label: `${t.icon} ${t.name}` }))}
          times={config.times}
          daysAhead={config.daysAhead}
          minLeadHours={config.minLeadHours}
          holdHours={config.holdHours}
          initialPlan={one("goi")}
          initialReader={one("reader") || null}
          initialVoucher={one("voucher").slice(0, 30)}
          initialRef={one("ref").slice(0, 60)}
        />
        <ConsultPromo config={consult} loggedIn={!!session} autoOpen={one("tu-van") === "1"} />
        <div className="hb" style={{ marginTop: 24 }}>
          <div className="hb-t">🔒 Cam kết nền tảng</div>
          <div className="hb-b">
            Xem bài 1-1 riêng tư qua Zalo Video / Zoom. Không hài lòng trong 10 phút đầu — đổi Reader khác hoàn toàn miễn phí. Thanh toán bằng chuyển khoản VietQR ngay sau khi đặt lịch; Reader xác nhận lịch khi nhận được tiền.
          </div>
        </div>
      </section>
    </>
  );
}
