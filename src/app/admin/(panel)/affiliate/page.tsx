import { DashTopbar, StatCard } from "@/components/account-shell";
import { requireAdmin } from "@/lib/auth";
import { getAffiliateStats } from "@/lib/data/partnership";
import { formatVnd } from "@/lib/format";
import { SITE } from "@/lib/site";

export const metadata = { title: "Affiliate" };

/** TechSpec 3.4 "Affiliate": 4 chỉ số + Top link của Reader (30 ngày gần nhất). Link riêng: xemtarot.com.vn/<slug-reader>. */
export default async function AffiliatePage() {
  await requireAdmin();
  const s = await getAffiliateStats();
  const max = Math.max(1, ...s.top.map((t) => t.commission));
  const domain = SITE.url.replace(/^https?:\/\//, "");

  return (
    <>
      <DashTopbar title="💰 Affiliate" />
      <p className="mb-4 text-[12.5px] text-muted">
        30 ngày gần nhất. Hoa hồng tạm tính = {s.percent}% giá gói của các lịch đặt qua link đã được xác nhận / hoàn tất. Mỗi Reader có link riêng dạng <strong className="text-ink">{domain}/&lt;slug-reader&gt;</strong> (slug xem ở mục Quản lý Reader).
      </p>
      <div className="sg4">
        <StatCard icon="🖱" label="Tổng click" value={s.clicks.toLocaleString("vi-VN")} sub="30 ngày qua" color="var(--purple)" />
        <StatCard icon="📝" label="Lịch đặt qua link" value={s.bookings.toLocaleString("vi-VN")} sub={`Chuyển đổi ${String(s.conversion).replace(".", ",")}%`} color="#059669" />
        <StatCard icon="💰" label="Hoa hồng Reader" value={formatVnd(s.commission)} sub="Tạm tính, lịch đã xác nhận" color="var(--ora)" />
        <StatCard icon="⏳" label="Chờ duyệt" value={s.pending} sub="Lịch qua link chưa xác nhận" color="var(--amb)" />
      </div>

      <div className="dcard">
        <div className="mb-3.5 text-[13px] font-bold text-ink">Top affiliate links</div>
        {s.top.length === 0 && <p className="text-[13px] text-muted">Chưa có Reader nào.</p>}
        {s.top.map((t) => (
          <div key={t.slug} className="mb-3.5">
            <div className="mb-1 flex items-center justify-between gap-3 text-[13px]">
              <span className="font-semibold">
                {domain}/{t.slug}
                <span className="ml-2 text-[11.5px] font-normal text-muted">
                  {t.clicks} click · {t.bookings} lịch
                </span>
              </span>
              <span className="font-bold" style={{ color: "#059669" }}>
                {formatVnd(t.commission)}
              </span>
            </div>
            <div className="h-[5px] overflow-hidden rounded-[3px] bg-border">
              <div className="h-full rounded-[3px]" style={{ width: `${Math.round((t.commission / max) * 100)}%`, background: "linear-gradient(90deg, var(--purple), var(--ora))" }} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
