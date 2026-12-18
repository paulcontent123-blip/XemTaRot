import { AdvisoryCouncil } from "@/components/partnership/advisory-council";
import { HopTacHub } from "@/components/partnership/hop-tac-hub";
import { PageHead } from "@/components/page-head";
import { getBookingPlans } from "@/lib/data/booking";
import { getSiteSettings } from "@/lib/data/home";
import { getAdvisors, getCouncilStats, getCourses, getHubs } from "@/lib/data/partnership";
import { seoPage } from "@/lib/seo-crm";

export const generateMetadata = () => seoPage({
  title: "Hợp tác — Tuyển Reader, XemTarot Academy, sự kiện B2B, Affiliate",
  description: "Gia nhập đội ngũ Reader Tarot, học tại XemTarot Academy, thuê Reader cho sự kiện doanh nghiệp, trở thành cộng tác viên affiliate hoặc đặt banner quảng cáo trên XemTarot.",
  path: "/hop-tac",
});

// Nội dung do admin chỉnh trong database; làm mới định kỳ như các trang nội dung khác.
export const revalidate = 300;

const SESSIONS_PER_DAY = 5;

export default async function PartnershipPage() {
  const [hubs, advisors, stats, courses, settings, plans] = await Promise.all([getHubs(), getAdvisors(), getCouncilStats(), getCourses(), getSiteSettings(), getBookingPlans()]);

  const percent = Number(settings.reader_revenue_percent) || 70;
  // Ví dụ thu nhập: 5 buổi/ngày × giá gói Tiêu Chuẩn × phần trăm Reader nhận (làm tròn chục nghìn).
  const price = plans.find((p) => p.slug === "tieu-chuan")?.price ?? plans[0]?.price ?? 0;
  const total = Math.round((SESSIONS_PER_DAY * price * percent) / 100 / 10_000) * 10_000;

  return (
    <>
      <PageHead crumbs={[{ name: "Hợp tác", href: "/hop-tac" }]} label="Partnership Hub" title="Hợp Tác &" accent="Cơ Hội" />
      <section className="sec">
        <HopTacHub
          hubs={hubs}
          courses={courses}
          council={<AdvisoryCouncil advisors={advisors} stats={stats} />}
          bannerHeadline={settings.banner_slot_headline ?? ""}
          bannerText={settings.banner_slot_text ?? ""}
          percent={percent}
          dailyIncome={{ sessions: SESSIONS_PER_DAY, price, total }}
        />
      </section>
    </>
  );
}
