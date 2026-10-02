import Link from "next/link";
import { DashTopbar, StatCard } from "@/components/account-shell";
import { ConfirmSubmitButton } from "@/components/admin/confirm-submit-button";
import { requireAdmin } from "@/lib/auth";
import { RejectPaymentButton } from "@/components/admin/reject-payment-button";
import { RefundPaymentButton } from "@/components/admin/refund-payment-button";
import { refundPaymentAction, rejectPaymentAction, setPaymentStatusAction } from "@/lib/actions/payment-admin";
import { listPayments } from "@/lib/data/payments";
import { formatVnd } from "@/lib/format";
import { isPaymentState, PAYMENT_KIND, PAYMENT_STATE, PAYMENT_STATE_CLASS, paymentState, type PaymentState } from "@/lib/payment";

export const metadata = { title: "Thanh toán" };

const PAGE_SIZE = 20;
const FLASH: Record<string, { text: string; err?: boolean }> = {
  reason: { text: "Vui lòng nhập lý do từ chối (ít nhất 3 ký tự).", err: true },
  unconfirmed: { text: "Khách chưa bấm «Đã thanh toán» nên chưa thể xác nhận đã nhận tiền.", err: true },
  cancelled: { text: "Đã hủy đơn." },
  refundnote: { text: "Vui lòng nhập ghi nhận hoàn tiền (ít nhất 3 ký tự).", err: true },
  refundused: { text: "Không hoàn tiền được: lịch đã hoàn tất hoặc quà đã được dùng buổi. Hãy xử lý riêng.", err: true },
  state: { text: "Đơn này đã được xử lý trước đó.", err: true },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};
const fmt = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** TechSpec 3.4 "Thanh toán": các chỉ số + bảng giao dịch. Admin đối soát tiền về tài khoản rồi bấm «Đã nhận tiền» để kích hoạt gói / xác nhận lịch. */
export default async function PaymentsPage(props: PageProps<"/admin/thanh-toan">) {
  await requireAdmin();
  const sp = await props.searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const q = one("q").trim().slice(0, 100);
  const status = isPaymentState(one("status")) ? one("status") : "";
  const page = Math.max(1, Number.parseInt(one("page"), 10) || 1);
  const code = one("code").slice(0, 12).replace(/[^A-Z0-9]/gi, "");
  const mail = one("mail");
  const MAIL_NOTE: Record<string, string> = {
    sent: " Thiệp đã được gửi tự động cho người nhận.",
    failed: " Gửi thiệp tự động bị lỗi — vào chi tiết quà để xem lý do và gửi lại.",
    notconfigured: " Chưa cấu hình email nên chưa gửi tự động — vào chi tiết quà để gửi tay.",
    nochannel: " Quà chỉ có Zalo/không có email nên hãy gửi thiệp trong chi tiết quà.",
  };
  const flash = one("saved") === "refunded" ? { text: `Đã ghi nhận hoàn tiền đơn ${code}. Gói / lịch / quà liên quan đã được thu hồi và khách nhận email thông báo.` } : one("saved") === "rejected" ? { text: `Đã từ chối xác nhận mã hóa đơn ${code}. Đơn quay về «Chưa thanh toán» và khách sẽ thấy lý do.` } : one("saved") === "paid" ? { text: `Bạn đã xác nhận đã nhận tiền của mã hóa đơn ${code}. Gói / lịch của khách đã được kích hoạt.${MAIL_NOTE[mail] ?? ""}` } : FLASH[one("saved")];

  const { total, counts, stats, rows } = await listPayments({ q, status, page, pageSize: PAGE_SIZE });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (over: Record<string, string | number>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, status, page: page > 1 ? page : "", ...over })) if (v !== "" && v !== 1) params.set(k, String(v));
    const s = params.toString();
    return `/admin/thanh-toan${s ? `?${s}` : ""}`;
  };
  const back = href({});

  const tabs: { key: "" | PaymentState; label: string; n: number }[] = [
    { key: "", label: "Tất cả", n: counts.all },
    ...(Object.keys(PAYMENT_STATE) as PaymentState[]).map((k) => ({ key: k, label: PAYMENT_STATE[k], n: counts[k] })),
  ];

  return (
    <>
      <DashTopbar title="💳 Thanh toán">
        <Link href="/admin/tai-khoan-ngan-hang" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 13 }}>
          🏦 Tài khoản nhận tiền
        </Link>
      </DashTopbar>
      {flash && (
        <p role="status" className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}

      <div className="sg4">
        <StatCard icon="💰" label="Doanh thu đã thu" value={formatVnd(stats.revenue)} color="var(--ora)" />
        <StatCard icon="⏳" label="Chờ xác nhận nhận tiền" value={formatVnd(stats.pending_amount)} sub={`${counts.awaiting} đơn khách đã báo thanh toán`} color="var(--amb)" />
        <StatCard icon="🤖" label="Gói AI đã bán" value={stats.plan_paid} color="var(--purple)" />
        <StatCard icon="📅" label="Lịch / quà tặng đã thu" value={stats.service_paid} color="#059669" />
      </div>

      <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Lọc theo trạng thái">
        {tabs.map((t) => (
          <Link key={t.key} href={href({ status: t.key, page: 1 })} className={`pill${status === t.key ? " on" : ""}`} aria-current={status === t.key ? "true" : undefined}>
            {t.label} ({t.n})
          </Link>
        ))}
      </div>

      <form className="dt-filter" role="search">
        <input type="search" name="q" defaultValue={q} placeholder="Tìm theo mã đơn, tên, số điện thoại hoặc nội dung…" aria-label="Tìm kiếm" />
        {status && <input type="hidden" name="status" value={status} />}
        <button className="btn-main" style={{ padding: "8px 18px", fontSize: 13 }}>
          Lọc
        </button>
        {(q || status) && (
          <Link href="/admin/thanh-toan" className="text-[13px] text-muted underline">
            Xóa bộ lọc
          </Link>
        )}
      </form>

      <div className="dt-wrap">
        <table className="dt">
          <thead>
            <tr>
              <th>Mã đơn</th>
              <th>Khách</th>
              <th>Nội dung</th>
              <th>Số tiền</th>
              <th>Trạng thái</th>
              <th>Ngày tạo</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="text-center text-muted" style={{ padding: 28 }}>
                  Chưa có giao dịch nào phù hợp.
                </td>
              </tr>
            )}
            {rows.map((p) => (
              <tr key={p.id}>
                <td className="whitespace-nowrap font-mono text-[12px] font-semibold text-ora">{p.code}</td>
                <td className="text-[12.5px]">
                  <div className="font-semibold text-ink">{p.payer_name ?? "—"}</div>
                  {p.payer_phone && <div className="text-muted">{p.payer_phone}</div>}
                </td>
                <td className="text-[12.5px]">
                  {p.title}
                  <div className="text-[11.5px] text-muted">
                    {PAYMENT_KIND[p.kind]} · {p.method === "momo" ? "Ví MoMo" : "VietQR"}
                  </div>
                </td>
                <td className="whitespace-nowrap text-[12.5px] font-semibold">{formatVnd(p.amount)}</td>
                <td>
                  <span className={`sp ${PAYMENT_STATE_CLASS[paymentState(p.status, p.confirmed)]}`}>{PAYMENT_STATE[paymentState(p.status, p.confirmed)]}</span>
                  {p.paid_at && <div className="mt-1 text-[11px] text-muted">{fmt(p.paid_at)}</div>}
                  {p.status === "refunded" && p.refund_note && <div className="mt-1 max-w-[220px] text-[11.5px] text-muted">{p.refund_note}</div>}
                  {p.status === "pending" && !p.confirmed && p.reject_reason && <div className="mt-1 max-w-[200px] text-[11.5px] text-rose">Đã từ chối: {p.reject_reason}</div>}
                </td>
                <td className="whitespace-nowrap text-[12px] text-muted">{fmt(p.created_at)}</td>
                <td>
                  {p.status === "paid" && (
                    <div className="flex items-center justify-end">
                      <form action={refundPaymentAction}>
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="code" value={p.code} />
                        <input type="hidden" name="back" value={back} />
                        <RefundPaymentButton code={p.code} amount={formatVnd(p.amount)} kind={p.kind} />
                      </form>
                    </div>
                  )}
                  {p.status === "pending" && (
                    <div className="flex items-center justify-end gap-2">
                      <form action={setPaymentStatusAction}>
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="status" value="paid" />
                        <input type="hidden" name="code" value={p.code} />
                        <input type="hidden" name="back" value={back} />
                        {p.confirmed ? (
                          <ConfirmSubmitButton className="act-btn" message={`Xác nhận đã nhận ${formatVnd(p.amount)} cho đơn ${p.code}? Gói / lịch của khách sẽ được kích hoạt.`}>
                            ✓ Đã nhận tiền
                          </ConfirmSubmitButton>
                        ) : (
                          <button type="button" className="act-btn" disabled title="Khách chưa bấm «Đã thanh toán»" style={{ opacity: 0.45, cursor: "not-allowed" }}>
                            ✓ Đã nhận tiền
                          </button>
                        )}
                      </form>
                      {p.confirmed && (
                        <form action={rejectPaymentAction}>
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="code" value={p.code} />
                          <input type="hidden" name="back" value={back} />
                          <RejectPaymentButton code={p.code} />
                        </form>
                      )}
                      <form action={setPaymentStatusAction}>
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="status" value="cancelled" />
                        <input type="hidden" name="back" value={back} />
                        <ConfirmSubmitButton className="act-btn act-del" message={`Hủy đơn ${p.code}?`}>
                          Hủy
                        </ConfirmSubmitButton>
                      </form>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 text-[12.5px] text-muted">
        <span>{total} kết quả</span>
        {pages > 1 && (
          <nav aria-label="Phân trang" className="flex items-center gap-2">
            {page > 1 && (
              <Link href={href({ page: page - 1 })} className="act-btn">
                ← Trước
              </Link>
            )}
            <span>
              Trang {Math.min(page, pages)}/{pages}
            </span>
            {page < pages && (
              <Link href={href({ page: page + 1 })} className="act-btn">
                Sau →
              </Link>
            )}
          </nav>
        )}
      </div>
    </>
  );
}
