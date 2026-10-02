import Link from "next/link";
import { DashTopbar, StatCard } from "@/components/account-shell";
import { getSessionToken, requireUser } from "@/lib/auth";
import { getMyBookings } from "@/lib/data/booking";
import { getAiStatus } from "@/lib/data/ai";
import { getHomeStats, getPlans } from "@/lib/data/home";
import { getMyPlan } from "@/lib/data/payments";
import { getMyReadings } from "@/lib/data/readings";
import { formatVnd } from "@/lib/format";

export const metadata = { title: "Tổng quan" };

const fmt = (iso: string) => new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

/** Trang chính của khách hàng (TechSpec 3.5: 3 chỉ số + banner nâng cấp + hoạt động gần đây). */
export default async function AccountHome() {
  const session = await requireUser();
  const token = (await getSessionToken()) ?? "";
  const [{ aiPlan }, plans, myPlan, ai, bookings, readings] = await Promise.all([
    getHomeStats(),
    getPlans(),
    getMyPlan(),
    getAiStatus({ token, anon: "", ip: "" }),
    getMyBookings(token),
    getMyReadings(token, 5),
  ]);
  const plan = plans.find((p) => p.slug === myPlan?.plan_slug) ?? plans.find((p) => p.isDefault);
  const daysLeft = myPlan?.expires_at ? Math.max(0, Math.ceil((new Date(myPlan.expires_at).getTime() - new Date().getTime()) / 86_400_000)) : null;
  const limit = ai.limit ?? 0;
  const pct = limit > 0 ? Math.min(100, Math.round((ai.used / limit) * 100)) : 0;

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
  const done = bookings.filter((b) => b.status === "done").length;
  const upcoming = bookings.filter((b) => (b.status === "pending" || b.status === "confirmed") && b.date >= today);

  const activity = [
    ...readings.map((r) => ({ at: r.created_at, text: "Bạn đã rút bài Tarot", href: `/ket-qua/${r.id}` })),
    ...bookings.map((b) => ({ at: b.created_at, text: `Đặt lịch với ${b.reader} (${b.time} ${b.date.split("-").reverse().join("/")})`, href: "/tai-khoan/lich-hen" })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 6);

  return (
    <>
      <DashTopbar title="🏠 Tổng quan" />
      <p className="mb-5 text-sm text-muted">Xin chào, {session.displayName ?? session.email} ✨</p>

      <div className="sg3">
        <StatCard icon="🔮" label="Buổi đã xem" value={done} sub="Tổng cộng" color="var(--purple)" />
        <StatCard icon="📅" label="Buổi sắp tới" value={upcoming.length} sub={upcoming.length ? "Đang chờ diễn ra" : "Chưa có lịch hẹn"} color="#059669" />
        <StatCard icon="⭐" label="Gói hiện tại" value={plan?.name ?? "—"} sub={myPlan?.expires_at ? `Hết hạn ${fmt(myPlan.expires_at)} (còn ${daysLeft} ngày)` : plan?.price === 0 ? "Miễn phí, không hết hạn" : undefined} color="var(--ora)" />
      </div>

      <div className="dcard" style={{ marginBottom: 18 }}>
        <div className="mb-1 flex items-center justify-between gap-3">
          <div className="text-[13px] font-bold text-ink">🤖 Câu hỏi AI Tarot hôm nay</div>
          <div className="text-[13px] font-semibold text-ora">
            {ai.used}/{limit}
          </div>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-bg3" role="progressbar" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={ai.used} aria-label="Số câu hỏi AI đã dùng hôm nay">
          <div className="h-full rounded-full bg-ora" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-[12px] text-muted">
          {ai.unlimited
            ? `Gói không giới hạn câu hỏi; hệ thống chỉ đặt trần ${limit} câu/ngày để chống lạm dụng.`
            : `Gói ${plan?.name ?? "hiện tại"} được ${limit} câu/ngày${ai.remaining === 0 ? " — bạn đã dùng hết hôm nay" : `, còn ${ai.remaining} câu`}.`}{" "}
          Lượt hỏi làm mới lúc 0h (giờ Việt Nam).
        </p>
      </div>

      {aiPlan && plan?.slug !== aiPlan.slug && (
        <div className="dash-banner">
          <div>
            <div className="mb-1 text-[15px] font-bold">
              🌟 Nâng cấp {aiPlan.name} · {formatVnd(aiPlan.price)}/tháng
            </div>
            <div className="text-[13px] text-white/60">{aiPlan.features.slice(0, 3).join(" · ")}</div>
          </div>
          <Link href="/tai-khoan/goi" className="dash-banner-btn">
            Xem các gói
          </Link>
        </div>
      )}

      <div className="dcard">
        <div className="mb-3 text-[13px] font-bold text-ink">Hoạt động gần đây</div>
        {activity.length === 0 ? (
          <div className="py-6 text-center text-[13px] text-muted">
            <p className="mb-4">Bạn chưa có hoạt động nào.</p>
            <Link href="/boi-bai-tarot" className="btn-main" style={{ fontSize: 13, padding: "10px 20px" }}>
              🎴 Rút bài miễn phí
            </Link>
          </div>
        ) : (
          <ul className="flex flex-col gap-2 text-[13px]">
            {activity.map((a, i) => (
              <li key={i} className="flex items-center justify-between gap-3 border-b border-border pb-2 last:border-0 last:pb-0">
                <Link href={a.href} className="text-ink2 hover:text-ora">
                  {a.text}
                </Link>
                <span className="whitespace-nowrap text-[11.5px] text-muted">{fmt(a.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
