import Link from "next/link";
import { notFound } from "next/navigation";
import { DashTopbar } from "@/components/account-shell";
import { GiftCardComposer } from "@/components/admin/gift-card-composer";
import { DeleteGiftButton } from "@/components/admin/delete-gift-button";
import { requireAdmin } from "@/lib/auth";
import { sendGiftNotificationAction, updateGiftAction } from "@/lib/actions/gift-admin";
import { GIFT_STATUSES, getGift } from "@/lib/data/admin-gifts";
import { formatVnd } from "@/lib/format";
import { emailConfigured } from "@/lib/notify/email";
import { zaloConfigured } from "@/lib/notify/zalo";
import { PAYMENT_STATE, PAYMENT_STATE_CLASS, paymentState } from "@/lib/payment";
import { SITE } from "@/lib/site";

export const metadata = { title: "Chi tiết quà tặng" };

const FLASH: Record<string, { text: string; err?: boolean }> = {
  "1": { text: "Đã lưu thay đổi." },
  error: { text: "Lưu không thành công, vui lòng thử lại.", err: true },
  mail_sent: { text: "Đã gửi thiệp cho người nhận." },
  mail_failed: { text: "Gửi thiệp không thành công — xem lý do ở dòng Email / Zalo bên dưới rồi thử lại.", err: true },
  mail_notconfigured: { text: "Kênh gửi chưa được cấu hình (thiếu khóa trong .env). Bạn có thể chép tin nhắn bên dưới để gửi tay.", err: true },
  mail_nochannel: { text: "Quà này không có email / Zalo người nhận để gửi tự động.", err: true },
  mail_nocode: { text: "Quà chưa có mã voucher (chưa xác nhận thanh toán) nên chưa gửi được thiệp.", err: true },
};

const fmt = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function GiftDetailPage(props: PageProps<"/admin/gifts/[id]">) {
  await requireAdmin();
  const { id } = await props.params;
  const sp = await props.searchParams;
  const g = await getGift(id);
  if (!g) notFound();

  const savedKey = String(Array.isArray(sp.saved) ? sp.saved[0] : (sp.saved ?? ""));
  const flash = FLASH[savedKey];
  const mailOn = emailConfigured();
  const zaloOn = zaloConfigured();
  const senderPhone = g.sender_phone.replace(/[^\d+]/g, "");
  const zalo = g.recipient_zalo?.replace(/[^\d+]/g, "");

  return (
    <>
      <DashTopbar title={`🎁 ${g.sender_name}`}>
        <Link href="/admin/gifts" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 13 }}>
          ← Danh sách
        </Link>
      </DashTopbar>

      {flash && (
        <p role={flash.err ? "alert" : "status"} className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_320px]" style={{ maxWidth: 960 }}>
        <div className="form-box" style={{ margin: 0 }}>
          <dl className="grid gap-3 text-[13.5px]">
            <Row label="Gói quà">
              {g.package_name} · {formatVnd(g.amount)}
            </Row>
            <Row label="Người tặng">
              {g.sender_name} · {g.sender_phone}
            </Row>
            <Row label="Người nhận">{g.recipient_name || "—"}</Row>
            <Row label="Zalo nhận">{g.recipient_zalo || "—"}</Row>
            <Row label="Email nhận">{g.recipient_email || "—"}</Row>
            <Row label="Lời nhắn">
              <span className="whitespace-pre-wrap">{g.message || "—"}</span>
            </Row>
            <Row label="Thanh toán">
              {g.payment ? (
                <>
                  <span className={`sp ${PAYMENT_STATE_CLASS[paymentState(g.payment.status, g.payment.confirmed)]}`}>{PAYMENT_STATE[paymentState(g.payment.status, g.payment.confirmed)]}</span>{" "}
                  <span className="font-mono text-[12px]">{g.payment.code}</span>
                  {g.payment.reject_reason && g.payment.status === "pending" && !g.payment.confirmed && <div className="mt-1 text-[12px] text-rose">Đã từ chối: {g.payment.reject_reason}</div>}
                  <div className="mt-1 text-[12px]">
                    <Link href={`/admin/thanh-toan?q=${g.payment.code}`} className="text-ora underline">
                      Đối soát ở trang Thanh toán →
                    </Link>
                  </div>
                </>
              ) : (
                "Khách chưa tạo đơn thanh toán"
              )}
            </Row>
            <Row label="Mã voucher">
              <span className="font-mono font-semibold text-ora">{g.voucher_code ?? "Chưa có (tự sinh khi thanh toán được xác nhận)"}</span>
            </Row>
            {g.voucher_code && (
              <>
                <Row label="Gói xem bài">{g.plan_name ?? "—"}</Row>
                <Row label="Số buổi">
                  Đã dùng {g.sessions_used}/{g.sessions_total ?? 0}
                </Row>
                <Row label="Hạn dùng">{g.expires_at ? fmt(g.expires_at) : "—"}</Row>
                <Row label="Gửi thiệp">{g.sent_at ? fmt(g.sent_at) : "Chưa gửi"}</Row>
                <Row label="Email">
                  {!g.recipient_email ? "Người nhận không có email" : g.email_sent_at ? `✓ Đã gửi ${fmt(g.email_sent_at)}` : g.email_error ? <span className="text-rose">✗ {g.email_error}</span> : mailOn ? "Chưa gửi" : "Chưa cấu hình (thiếu RESEND_API_KEY / EMAIL_FROM)"}
                </Row>
                <Row label="Zalo">
                  {!g.recipient_zalo ? "Người nhận không có Zalo" : g.zalo_sent_at ? `✓ Đã gửi ${fmt(g.zalo_sent_at)}` : g.zalo_error ? <span className="text-rose">✗ {g.zalo_error}</span> : zaloOn ? "Chưa gửi" : "Chưa kích hoạt"}
                </Row>
              </>
            )}
            <Row label="Ngày gửi">{fmt(g.created_at)}</Row>
          </dl>
          {g.voucher_code && g.status !== "cancelled" && (
            <GiftCardComposer
              cardUrl={`${SITE.url}/thiep/${g.voucher_code}`}
              code={g.voucher_code}
              senderName={g.sender_name}
              recipientName={g.recipient_name}
              packageName={g.package_name}
              expiresAt={g.expires_at}
              zalo={g.recipient_zalo}
              email={g.recipient_email}
            />
          )}
          {g.voucher_code && g.status !== "cancelled" && (g.recipient_email || g.recipient_zalo) && (
            <form action={sendGiftNotificationAction} className="mt-4">
              <input type="hidden" name="id" value={g.id} />
              <button className="btn-main" style={{ padding: "9px 20px", fontSize: 13 }}>
                {g.email_sent_at || g.zalo_sent_at ? "↻ Gửi lại thiệp tự động" : "✉️ Gửi thiệp tự động"}
              </button>
              <span className="ml-2 text-[11.5px] text-muted">Gửi qua các kênh đã cấu hình ({[mailOn && g.recipient_email && "email", zaloOn && g.recipient_zalo && "Zalo"].filter(Boolean).join(", ") || "chưa có kênh nào"}).</span>
            </form>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <a href={`tel:${senderPhone}`} className="act-btn">
              📞 Gọi người tặng
            </a>
            <a href={`https://zalo.me/${senderPhone.replace(/^\+/, "")}`} target="_blank" rel="noopener noreferrer" className="act-btn">
              💬 Zalo người tặng
            </a>
            {zalo && (
              <a href={`https://zalo.me/${zalo.replace(/^\+/, "")}`} target="_blank" rel="noopener noreferrer" className="act-btn">
                🎁 Zalo người nhận
              </a>
            )}
            {g.recipient_email && (
              <a href={`mailto:${g.recipient_email}`} className="act-btn">
                ✉️ Email người nhận
              </a>
            )}
          </div>
        </div>

        <div>
          <form action={updateGiftAction} className="form-box" style={{ margin: 0 }}>
            <input type="hidden" name="id" value={g.id} />
            <div className="fg">
              <label htmlFor="status">Trạng thái</label>
              <select id="status" name="status" defaultValue={g.status}>
                {Object.entries(GIFT_STATUSES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-muted">Quy trình: khách thanh toán → admin bấm «Đã nhận tiền» ở trang Thanh toán (hệ thống tự phát hành mã, trạng thái «Đã có mã») → gửi thiệp cho người nhận rồi chọn «Đã gửi thiệp» → «Đã sử dụng» tự chuyển khi dùng hết buổi. Hủy quà sẽ hủy luôn đơn thanh toán đang chờ.</span>
            </div>
            <div className="fg">
              <label htmlFor="note">Ghi chú nội bộ</label>
              <textarea id="note" name="note" rows={5} maxLength={2000} defaultValue={g.admin_note ?? ""} placeholder="Đã nhận chuyển khoản, đã gửi thiệp qua Zalo…" />
            </div>
            <button className="btn-main" style={{ width: "100%" }}>
              Lưu
            </button>
          </form>
          {/* Form xóa nằm ngoài form lưu: HTML không cho lồng <form> trong <form>. */}
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-muted">
            <span>Cập nhật {fmt(g.updated_at)}</span>
            <DeleteGiftButton id={g.id} label={g.sender_name} />
          </div>
        </div>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-3">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="text-ink2">{children}</dd>
    </div>
  );
}
