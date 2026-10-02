import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { PlanSubscribe } from "@/components/payment/plan-subscribe";
import { PlanWallet } from "@/components/payment/plan-wallet";
import { Pager } from "@/components/pager";
import { pageHref, pageParam, paginate } from "@/lib/pagination";
import { requireUser } from "@/lib/auth";
import { getPlans } from "@/lib/data/home";
import { getMyPayments, getMyPlan, getMyPlans } from "@/lib/data/payments";
import { daysUntil, formatDate, formatVnd, periodLabel } from "@/lib/format";
import {
  PAYMENT_STATE,
  PAYMENT_STATE_CLASS,
  paymentState,
} from "@/lib/payment";

export const metadata = { title: "Gói & Thanh toán" };

/** TechSpec 3.5: 3 thẻ gói Free / AI Premium 49k / VIP Reader 199k. Gói theo tháng/năm đăng ký ở đây (VietQR); VIP Reader tính theo buổi nên thanh toán khi đặt lịch. */
export default async function PlansPage(props: PageProps<"/tai-khoan/goi">) {
  const session = await requireUser();
  const sp = await props.searchParams;
  const [plans, myPlan, allPayments, wallet] = await Promise.all([
    getPlans(),
    getMyPlan(),
    getMyPayments(),
    getMyPlans(),
  ]);
  const paymentPage = paginate(allPayments, pageParam(sp.trang), 10);
  const payments = paymentPage.rows;
  const current = myPlan?.plan_slug ?? plans.find((p) => p.isDefault)?.slug;
  const activePaid = wallet.active;
  const daysLeft = activePaid?.expires_at ? daysUntil(activePaid.expires_at) : null;

  return (
    <>
      <DashTopbar title="🚀 Gói & Thanh toán" />
      {wallet.stored.length > 0 && <PlanWallet stored={wallet.stored} activeName={activePaid?.name ?? null} activeDaysLeft={daysLeft} />}
      <div
        className="grid gap-4"
        style={{
          gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
          maxWidth: 900,
        }}
      >
        {plans.map((p) => {
          const isCurrent = p.slug === current;
          const recurring =
            p.price > 0 && (p.period === "month" || p.period === "year");
          return (
            <div
              key={p.slug}
              className={`dcard flex flex-col${isCurrent ? " ring-2 ring-ora" : ""}`}
            >
              <div className="text-[13px] font-bold text-ink">
                {p.name}{" "}
                {isCurrent && (
                  <span className="sp sp-done ml-1">Đang dùng</span>
                )}
              </div>
              <div
                className="my-2 text-[26px] font-bold text-ora"
                style={{ fontFamily: "var(--pf)" }}
              >
                {p.price === 0 ? "0đ" : formatVnd(p.price)}
                {p.period && (
                  <span className="text-[13px] font-normal text-muted">
                    /{periodLabel(p.period)}
                  </span>
                )}
              </div>
              {p.originalPrice ? (
                <div className="mb-2 text-[11px] text-faint line-through">
                  Giá gốc {formatVnd(p.originalPrice)}
                </div>
              ) : null}
              {isCurrent && myPlan?.expires_at && (
                <div className="mb-2 text-[11.5px] text-muted">
                  Hết hạn {formatDate(myPlan.expires_at)}
                </div>
              )}
              <ul className="mb-4 flex flex-1 flex-col gap-1.5 text-[12.5px] text-muted">
                {p.features.map((f) => (
                  <li key={f}>✓ {f}</li>
                ))}
              </ul>
              {recurring ? (
                <PlanSubscribe
                  slug={p.slug}
                  name={p.name}
                  price={p.price}
                  periodLabel={periodLabel(p.period)}
                  account={session.displayName ?? session.email}
                  renew={isCurrent}
                  store={!!activePaid && activePaid.plan_slug !== p.slug}
                />
              ) : p.period === "session" ? (
                <Link href="/dat-lich" className="btn-main">
                  Đặt lịch Reader
                </Link>
              ) : (
                <button disabled className="btn-ghost" style={{ opacity: 0.6 }}>
                  {isCurrent ? "Gói hiện tại" : "Gói miễn phí"}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <h2 className="mb-3 mt-8 text-[15px] font-bold text-ink">
        Giao dịch của bạn
      </h2>
      <div className="dt-wrap" style={{ maxWidth: 900 }}>
        <table className="dt">
          <thead>
            <tr>
              <th>Mã đơn</th>
              <th>Nội dung</th>
              <th>Số tiền</th>
              <th>Trạng thái</th>
              <th>Ngày tạo</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {allPayments.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="text-center text-muted"
                  style={{ padding: 28 }}
                >
                  Bạn chưa có giao dịch nào.
                </td>
              </tr>
            )}
            {payments.map((p) => {
              const state = paymentState(p.status, p.confirmed);
              return (
                <tr key={p.id}>
                  <td className="whitespace-nowrap font-mono text-[12px]">
                    {p.code}
                  </td>
                  <td className="text-[12.5px]">{p.title}</td>
                  <td className="whitespace-nowrap text-[12.5px]">
                    {formatVnd(p.amount)}
                  </td>
                  <td>
                    <span className={`sp ${PAYMENT_STATE_CLASS[state]}`}>
                      {PAYMENT_STATE[state]}
                    </span>
                    {p.reject_reason && <div className="mt-1 max-w-[220px] text-[11.5px] text-rose">Chưa được xác nhận: {p.reject_reason}</div>}
                  </td>
                  <td className="whitespace-nowrap text-[12px] text-muted">
                    {formatDate(p.created_at)}
                  </td>
                  <td>
                    {p.status === "pending" && (
                      <Link href={`/thanh-toan/${p.code}`} className="act-btn">
                        Xem thanh toán
                      </Link>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager page={paymentPage.page} pages={paymentPage.pages} total={paymentPage.total} unit="giao dịch" href={(p) => pageHref("/tai-khoan/goi", {}, "trang", p)} />
      <p className="mt-4 text-[12.5px] text-muted">
        Sau khi chuyển khoản, hãy bấm «Đã thanh toán» ở trang thanh toán; đơn sẽ
        được kích hoạt khi ban quản trị nhận được tiền. Cần hỗ trợ?{" "}
        <Link href="/lien-he" className="text-ora underline">
          Liên hệ
        </Link>
        .
      </p>
    </>
  );
}
