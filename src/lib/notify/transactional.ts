import "server-only";
import { serverSecret } from "@/lib/server-secret";
import { db } from "@/lib/supabase/server";
import { getBookingConfig } from "@/lib/data/booking";
import { emailConfigured, sendEmail } from "./email";
import { sendZaloBookingConfirmed, zaloBookingConfigured } from "./zalo";
import { mail, url, viDate, viDateTime, vnd, type Mail, type MailRow } from "./layout";

/**
 * Email giao dịch tự động. Mọi hàm ở đây KHÔNG ném lỗi (chỉ ghi log): gửi email hỏng không được làm hỏng thao tác chính của khách / admin.
 * Gọi trong `after()` để không làm chậm phản hồi. Thiếu cấu hình email thì bỏ qua âm thầm.
 */

async function deliver(to: string | null | undefined, m: Mail, idempotencyKey?: string) {
  if (!to || !emailConfigured()) return;
  const sent = await sendEmail({ to, ...m, idempotencyKey });
  if (!sent.ok) console.error(`email "${m.subject}" → ${to}:`, sent.error);
}

/** Người nhận thông báo cho admin: ADMIN_NOTIFY_EMAIL (nhiều địa chỉ cách nhau bởi dấu phẩy) hoặc email của các tài khoản admin đang hoạt động. */
async function adminRecipients(): Promise<string[]> {
  const fromEnv = (process.env.ADMIN_NOTIFY_EMAIL ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (fromEnv.length) return fromEnv;
  const { data, error } = await db().rpc("system_admin_emails", { p_secret: serverSecret() });
  if (error) {
    console.error("system_admin_emails:", error.message);
    return [];
  }
  return data ?? [];
}

async function toAdmins(m: Mail) {
  if (!emailConfigured()) return;
  for (const to of await adminRecipients()) await deliver(to, m);
}

async function guard(what: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    console.error(`${what}:`, e instanceof Error ? e.message : e);
  }
}

// ── Lịch đặt ─────────────────────────────────────────────────

type BookingInfo = {
  id: string;
  email: string | null;
  name: string;
  phone: string;
  reader_name: string;
  plan_name: string;
  amount: number;
  date: string;
  time: string;
  status: "pending" | "confirmed" | "done" | "cancelled";
  voucher: boolean;
  topic_name: string | null;
  notes: string | null;
  paid: boolean;
};

async function bookingInfo(id: string): Promise<BookingInfo | null> {
  const { data, error } = await db().rpc("system_booking_info", { p_secret: serverSecret(), p_id: id });
  if (error) throw new Error(`system_booking_info: ${error.message}`);
  return (data as unknown as BookingInfo | null) ?? null;
}

const bookingRows = (b: BookingInfo): MailRow[] => [
  ["Thời gian", `${b.time} ngày ${viDate(b.date)} (giờ Việt Nam)`],
  ["Reader", b.reader_name],
  ["Gói", b.voucher ? `${b.plan_name} (dùng mã quà tặng)` : `${b.plan_name} · ${vnd(b.amount)}`],
];

/** Tin Zalo xác nhận lịch cho khách (qua số điện thoại khách nhập khi đặt). Chỉ gửi khi đã cấu hình mẫu tin ZNS; lỗi chỉ ghi log. */
async function zaloBookingConfirmed(b: BookingInfo) {
  if (!zaloBookingConfigured() || !b.phone) return;
  const sent = await sendZaloBookingConfirmed({
    phone: b.phone,
    customerName: b.name,
    readerName: b.reader_name,
    sessionTime: `${b.time} ngày ${viDate(b.date)}`,
    planName: b.plan_name,
    bookingUrl: url("/tai-khoan/lich-hen"),
    trackingId: `booking-confirmed-${b.id}`,
  });
  if (!sent.ok) console.error(`zalo booking ${b.id}:`, sent.error);
}

/** Khách vừa đặt lịch: email ghi nhận cho khách (nếu có email) + báo admin. */
export function notifyBookingCreated(bookingId: string) {
  return guard("notifyBookingCreated", async () => {
    const b = await bookingInfo(bookingId);
    if (!b) return;
    const { holdHours } = await getBookingConfig();

    await deliver(
      b.email,
      mail({
        subject: `Đã nhận lịch xem bài ${b.time} ngày ${viDate(b.date)} — XemTarot`,
        heading: `Chào ${b.name}, chúng tôi đã nhận lịch đặt của bạn`,
        paragraphs: [
          b.voucher
            ? "Lịch của bạn dùng mã quà tặng nên không cần thanh toán. Chúng tôi sẽ xác nhận và nhắn Zalo cho bạn trước giờ hẹn."
            : `Lịch sẽ được xác nhận ngay khi chúng tôi nhận được thanh toán. Khung giờ chỉ được giữ trong ${holdHours} giờ kể từ lúc đặt: quá thời gian này mà chưa thanh toán thì lịch sẽ tự hủy và khung giờ mở lại cho người khác.`,
          "Bạn có thể đổi hoặc hủy lịch trước giờ hẹn ít nhất 24 giờ.",
        ],
        rows: bookingRows(b),
        cta: { label: "Xem lịch đã đặt", href: url("/tai-khoan/lich-hen") },
        footnote: "Bạn nhận email này vì đã đặt lịch trên XemTarot.com.vn. Nếu không phải bạn, hãy bỏ qua email này.",
      }),
    );

    await toAdmins(
      mail({
        subject: `[XemTarot] Lịch mới: ${b.name} · ${b.time} ${viDate(b.date)}`,
        heading: "Có lịch đặt mới",
        paragraphs: ["Khách vừa đặt lịch xem bài 1-1."],
        rows: [
          ...bookingRows(b),
          ["Khách", `${b.name} · ${b.phone}`],
          ...(b.email ? ([["Email", b.email]] as MailRow[]) : []),
          ...(b.topic_name ? ([["Chủ đề", b.topic_name]] as MailRow[]) : []),
          ...(b.notes ? ([["Câu hỏi", b.notes]] as MailRow[]) : []),
        ],
        cta: { label: "Mở lịch đặt", href: url(`/admin/bookings/${b.id}`) },
      }),
    );
  });
}

/** Admin đổi trạng thái lịch sang "Đã xác nhận" hoặc "Đã hủy" → báo khách. */
export function notifyBookingStatus(bookingId: string, status: "confirmed" | "cancelled") {
  return guard("notifyBookingStatus", async () => {
    const b = await bookingInfo(bookingId);
    if (!b) return;
    const confirmed = status === "confirmed";
    await deliver(
      b.email,
      mail({
        subject: confirmed ? `Lịch xem bài ${b.time} ngày ${viDate(b.date)} đã được xác nhận — XemTarot` : `Lịch xem bài ${viDate(b.date)} đã được hủy — XemTarot`,
        heading: confirmed ? `Lịch của bạn đã được xác nhận, ${b.name}!` : `Lịch của bạn đã được hủy`,
        paragraphs: confirmed
          ? ["Reader sẽ liên hệ bạn qua Zalo đúng giờ hẹn. Hãy chuẩn bị sẵn câu hỏi bạn muốn được giải đáp nhé."]
          : ["Khung giờ này đã được mở lại. Nếu đây là nhầm lẫn hoặc bạn cần hỗ trợ (kể cả hoàn tiền), vui lòng nhắn Zalo hoặc liên hệ với chúng tôi."],
        rows: bookingRows(b),
        cta: { label: confirmed ? "Xem lịch đã đặt" : "Đặt lịch mới", href: url(confirmed ? "/tai-khoan/lich-hen" : "/dat-lich") },
      }),
    );
    if (confirmed) await zaloBookingConfirmed(b);
  });
}

/** Khách tự hủy / đổi lịch trong tài khoản → xác nhận cho khách + báo admin (kèm cảnh báo hoàn tiền nếu đã thanh toán). */
export function notifyBookingSelfService(bookingId: string, kind: "cancelled" | "rescheduled", opts: { paid?: boolean; from?: string } = {}) {
  return guard("notifyBookingSelfService", async () => {
    const b = await bookingInfo(bookingId);
    if (!b) return;
    const cancelled = kind === "cancelled";

    await deliver(
      b.email,
      mail({
        subject: cancelled ? `Bạn đã hủy lịch xem bài ${viDate(b.date)} — XemTarot` : `Bạn đã đổi lịch xem bài sang ${b.time} ngày ${viDate(b.date)} — XemTarot`,
        heading: cancelled ? "Lịch của bạn đã được hủy" : "Lịch của bạn đã được đổi",
        paragraphs: cancelled
          ? [opts.paid ? "Bạn đã thanh toán cho lịch này. Chúng tôi sẽ liên hệ qua Zalo / email để hoàn tất hoàn tiền cho bạn." : "Khung giờ đã được mở lại. Hẹn gặp bạn ở một buổi xem khác!"]
          : ["Lịch mới đã được giữ chỗ. Các thông tin khác của buổi xem không đổi."],
        rows: bookingRows(b),
        cta: { label: cancelled ? "Đặt lịch mới" : "Xem lịch đã đặt", href: url(cancelled ? "/dat-lich" : "/tai-khoan/lich-hen") },
      }),
    );

    await toAdmins(
      mail({
        subject: `[XemTarot] Khách ${cancelled ? "hủy" : "đổi"} lịch: ${b.name}`,
        heading: cancelled ? "Khách vừa hủy lịch" : "Khách vừa đổi lịch",
        paragraphs: [
          ...(cancelled && opts.paid ? ["⚠ Lịch này ĐÃ thanh toán (hoặc khách đã báo chuyển khoản) → cần liên hệ hoàn tiền cho khách."] : []),
          ...(!cancelled && opts.from ? [`Lịch cũ: ${opts.from}.`] : []),
        ],
        rows: [...bookingRows(b), ["Khách", `${b.name} · ${b.phone}`]],
        cta: { label: "Mở lịch đặt", href: url(`/admin/bookings/${b.id}`) },
      }),
    );
  });
}

// ── Thanh toán ───────────────────────────────────────────────

type PaymentInfo = {
  id: string;
  code: string;
  kind: "plan" | "booking" | "gift" | "consult";
  target_id: string | null;
  title: string;
  amount: number;
  method: string;
  status: string;
  paid_at: string | null;
  refund_note: string | null;
  payer_name: string | null;
  payer_phone: string | null;
  email: string | null;
  plan_name: string | null;
  plan_expires_at: string | null;
  plan_stored?: boolean;
};

async function paymentInfo(id: string): Promise<PaymentInfo | null> {
  const { data, error } = await db().rpc("system_payment_info", { p_secret: serverSecret(), p_id: id });
  if (error) throw new Error(`system_payment_info: ${error.message}`);
  return (data as unknown as PaymentInfo | null) ?? null;
}

const METHOD: Record<string, string> = { vietqr: "VietQR / chuyển khoản", momo: "MoMo", ck: "Chuyển khoản" };

/** Đã nhận tiền (admin đối soát hoặc MoMo tự báo) → xác nhận cho khách; `alsoAdmin` để báo admin khi tự động (MoMo, không có ai bấm). */
export function notifyPaymentPaid(paymentId: string, opts: { alsoAdmin?: boolean } = {}) {
  return guard("notifyPaymentPaid", async () => {
    const p = await paymentInfo(paymentId);
    if (!p || p.status !== "paid") return;

    const plan = p.kind === "plan";
    const booking = p.kind === "booking";
    const rows: MailRow[] = [
      ["Mã đơn", p.code],
      ["Nội dung", p.title],
      ["Số tiền", vnd(p.amount)],
      ["Phương thức", METHOD[p.method] ?? p.method],
      ...(p.paid_at ? ([["Thời điểm", viDateTime(p.paid_at)]] as MailRow[]) : []),
      ...(plan && !p.plan_stored && p.plan_expires_at ? ([["Gói hiệu lực đến", viDateTime(p.plan_expires_at)]] as MailRow[]) : []),
    ];

    await deliver(
      p.email,
      mail({
        subject: plan ? (p.plan_stored ? `Gói ${p.plan_name ?? ""} đã được thêm vào kho gói — XemTarot` : `Gói ${p.plan_name ?? ""} đã được kích hoạt — XemTarot`) : `Đã nhận thanh toán ${p.code} — XemTarot`,
        heading: `Cảm ơn ${p.payer_name ?? "bạn"}, chúng tôi đã nhận được tiền`,
        paragraphs: plan
          ? [p.plan_stored ? `Gói ${p.plan_name ?? ""} đã được thêm vào kho gói của bạn, chưa mất ngày nào của gói đang dùng. Vào mục Gói & Thanh toán để chọn lúc nào muốn dùng.` : `Gói ${p.plan_name ?? ""} của bạn đã được kích hoạt và có hiệu lực ngay. Chúc bạn có những trải nghiệm AI Tarot thật hay.`]
          : booking
            ? ["Lịch xem bài của bạn đã được xác nhận. Reader sẽ liên hệ bạn qua Zalo đúng giờ hẹn."]
            : p.kind === "consult"
              ? ["Phiên tư vấn câu hỏi tổng hợp của bạn đã sẵn sàng. Vào trang Đặt lịch, chọn \"Trả lời câu hỏi tổng hợp\" và bấm bắt đầu khi bạn thuận tiện — thời gian chỉ được tính từ lúc bạn bắt đầu."]
              : ["Đơn của bạn đã được xác nhận thanh toán. Cảm ơn bạn đã tin tưởng XemTarot."],
        rows,
        cta: plan ? { label: "Xem gói của tôi", href: url("/tai-khoan/goi") } : booking ? { label: "Xem lịch đã đặt", href: url("/tai-khoan/lich-hen") } : p.kind === "consult" ? { label: "Bắt đầu phiên tư vấn", href: url("/dat-lich") } : undefined,
      }),
      `payment-paid/${p.id}`,
    );

    if (booking && p.target_id) {
      const b = await bookingInfo(p.target_id);
      if (b && b.status === "confirmed") await zaloBookingConfirmed(b);
    }

    if (opts.alsoAdmin) {
      await toAdmins(
        mail({
          subject: `[XemTarot] Đã nhận ${vnd(p.amount)} (${p.code})`,
          heading: "Một đơn vừa được thanh toán tự động",
          paragraphs: [`${p.payer_name ?? "Khách"} đã thanh toán qua ${METHOD[p.method] ?? p.method}.`],
          rows,
          cta: { label: "Mở danh sách thanh toán", href: url("/admin/thanh-toan") },
        }),
      );
    }
  });
}

/** Khách bấm "Đã thanh toán" (VietQR) → nhắc admin đối soát. `code` là mã đơn (XT…). */
export function notifyPaymentClaimed(code: string) {
  return guard("notifyPaymentClaimed", async () => {
    const { data: id, error } = await db().rpc("system_payment_id", { p_secret: serverSecret(), p_code: code });
    if (error || !id) return;
    const p = await paymentInfo(id);
    if (!p || p.status !== "pending") return;
    await toAdmins(
      mail({
        subject: `[XemTarot] Khách báo đã chuyển khoản ${vnd(p.amount)} (${p.code})`,
        heading: "Có đơn cần đối soát",
        paragraphs: ["Khách vừa bấm «Đã thanh toán». Vui lòng kiểm tra tài khoản nhận tiền rồi xác nhận đơn."],
        rows: [
          ["Mã đơn", p.code],
          ["Nội dung", p.title],
          ["Số tiền", vnd(p.amount)],
          ...(p.payer_name ? ([["Khách", `${p.payer_name}${p.payer_phone ? ` · ${p.payer_phone}` : ""}`]] as MailRow[]) : []),
        ],
        cta: { label: "Đối soát thanh toán", href: url("/admin/thanh-toan") },
      }),
    );
  });
}

/** Hoàn tiền xong (admin ghi nhận) → báo khách. */
export function notifyPaymentRefunded(paymentId: string) {
  return guard("notifyPaymentRefunded", async () => {
    const p = await paymentInfo(paymentId);
    if (!p || p.status !== "refunded") return;
    await deliver(
      p.email,
      mail({
        subject: `Đã hoàn tiền đơn ${p.code} — XemTarot`,
        heading: `Chúng tôi đã hoàn tiền cho đơn ${p.code}`,
        paragraphs: [
          p.kind === "plan" ? "Gói của bạn đã được thu hồi và tài khoản về gói miễn phí." : p.kind === "booking" ? "Lịch xem bài của bạn đã được hủy." : p.kind === "consult" ? "Phiên tư vấn của bạn đã được hủy." : "Quà tặng này đã được hủy.",
          ...(p.refund_note ? [`Thông tin hoàn tiền: ${p.refund_note}`] : []),
          "Tiền thường về tài khoản của bạn trong 1–3 ngày làm việc tùy ngân hàng. Cần hỗ trợ thêm, bạn cứ nhắn Zalo hoặc liên hệ với chúng tôi nhé.",
        ],
        rows: [["Mã đơn", p.code], ["Nội dung", p.title], ["Số tiền hoàn", vnd(p.amount)]],
      }),
      `payment-refund/${p.id}`,
    );
  });
}

// ── Việc định kỳ ─────────────────────────────────────────────

/** Lịch chưa thanh toán quá hạn đã bị hệ thống tự hủy → báo khách (nếu có email). */
export function notifyBookingExpired(bookingId: string) {
  return guard("notifyBookingExpired", async () => {
    const b = await bookingInfo(bookingId);
    if (!b) return;
    await deliver(
      b.email,
      mail({
        subject: `Lịch xem bài ${viDate(b.date)} đã hết hạn giữ chỗ — XemTarot`,
        heading: "Lịch của bạn đã được hủy do chưa thanh toán",
        paragraphs: ["Chúng tôi chưa nhận được thanh toán trong 24 giờ nên khung giờ đã được mở lại cho khách khác. Nếu bạn vẫn muốn xem bài, hãy đặt lại lịch nhé. Nếu bạn đã chuyển khoản, vui lòng nhắn Zalo để chúng tôi kiểm tra."],
        rows: bookingRows(b),
        cta: { label: "Đặt lại lịch", href: url("/dat-lich") },
      }),
    );
  });
}

/** Nhắc gia hạn gói trả phí sắp hết hạn (còn ≤ 1 ngày). */
export function notifyPlanExpiring(to: string, name: string | null, planName: string, expiresAt: string) {
  return guard("notifyPlanExpiring", async () => {
    await deliver(
      to,
      mail({
        subject: `Gói ${planName} của bạn sắp hết hạn — XemTarot`,
        heading: `${name?.trim() || "Bạn"} ơi, gói ${planName} sắp hết hạn`,
        paragraphs: [`Gói của bạn hết hạn vào ${viDateTime(expiresAt)}. Sau thời điểm đó tài khoản sẽ về gói miễn phí và giới hạn số câu hỏi AI Tarot mỗi ngày. Gia hạn ngay để không bị gián đoạn nhé.`],
        cta: { label: "Gia hạn gói", href: url("/tai-khoan/goi") },
      }),
      `plan-expiring/${to}/${expiresAt}`,
    );
  });
}

// ── Lead / đơn hợp tác ───────────────────────────────────────

const LEAD_LABEL: Record<string, string> = {
  contact: "Liên hệ",
  reader: "Ứng tuyển Reader",
  b2b: "Sự kiện B2B",
  affiliate: "Cộng tác viên affiliate",
  banner: "Đặt banner",
  academy: "Đăng ký khóa học",
};

/** Có lead / đơn hợp tác mới → báo admin. `payload` là dữ liệu form đã lưu. */
export function notifyNewLead(type: string, payload: Record<string, unknown>) {
  return guard("notifyNewLead", async () => {
    const label = LEAD_LABEL[type] ?? type;
    const rows: MailRow[] = Object.entries(payload)
      .filter(([, v]) => typeof v === "string" && v)
      .map(([k, v]) => [{ name: "Họ tên", phone: "Zalo / SĐT", email: "Email", message: "Nội dung" }[k] ?? k, String(v)] as MailRow);
    const contact = type === "contact";
    await toAdmins(
      mail({
        subject: `[XemTarot] ${contact ? "Liên hệ" : "Đơn hợp tác"} mới: ${label}${payload.name ? ` — ${String(payload.name)}` : ""}`,
        heading: contact ? "Có tin nhắn liên hệ mới" : `Có đơn hợp tác mới: ${label}`,
        paragraphs: ["Khách vừa gửi biểu mẫu trên website."],
        rows,
        cta: { label: contact ? "Mở danh sách lead" : "Mở đơn hợp tác", href: url(contact ? "/admin/leads" : `/admin/hop-tac?loai=${type}`) },
      }),
    );
  });
}

/** Nội dung phản hồi cho người nộp đơn khi admin đổi trạng thái (chỉ các trạng thái cần báo; 'new' và 'spam' không gửi). */
const PARTNER_REPLY: Record<string, Record<string, { subject: string; heading: string; body: string }>> = {
  reader: {
    interview: { subject: "Mời bạn tham gia phỏng vấn năng lượng", heading: "Hồ sơ của bạn đã qua vòng đầu", body: "Chúng tôi sẽ nhắn Zalo để hẹn lịch «Phỏng vấn năng lượng» với bạn. Vui lòng để ý tin nhắn Zalo nhé." },
    passed: { subject: "Chúc mừng! Bạn đã trở thành Reader XemTarot", heading: "Chúc mừng bạn đã đạt phỏng vấn", body: "Chúng tôi sẽ liên hệ qua Zalo để hoàn tất hồ sơ Reader và gửi link affiliate riêng cho bạn." },
    failed: { subject: "Phản hồi về hồ sơ ứng tuyển Reader", heading: "Cảm ơn bạn đã ứng tuyển", body: "Rất tiếc lần này hồ sơ của bạn chưa phù hợp với nhu cầu hiện tại của XemTarot. Chúng tôi trân trọng sự quan tâm của bạn và hy vọng có dịp hợp tác trong tương lai." },
  },
  b2b: {
    quoted: { subject: "Báo giá sự kiện từ XemTarot", heading: "Chúng tôi đã gửi báo giá cho bạn", body: "Báo giá đã được gửi qua Zalo. Nếu cần điều chỉnh, bạn cứ nhắn lại để chúng tôi hỗ trợ nhé." },
    won: { subject: "XemTarot xác nhận hợp tác sự kiện", heading: "Cảm ơn bạn đã chọn XemTarot", body: "Chúng tôi đã ghi nhận hợp tác và sẽ liên hệ để chốt chi tiết triển khai." },
    lost: { subject: "Phản hồi về yêu cầu sự kiện", heading: "Cảm ơn bạn đã quan tâm", body: "Rất tiếc lần này chúng ta chưa thể hợp tác. XemTarot luôn sẵn sàng khi bạn có nhu cầu mới." },
  },
  banner: {
    quoted: { subject: "Bảng giá banner từ XemTarot", heading: "Chúng tôi đã gửi bảng giá banner", body: "Bảng giá và các vị trí banner còn trống đã được gửi qua Zalo. Bạn xem và phản hồi giúp chúng tôi nhé." },
    won: { subject: "XemTarot xác nhận đặt banner", heading: "Cảm ơn bạn đã đặt banner", body: "Chúng tôi đã ghi nhận đơn và sẽ liên hệ để triển khai." },
    lost: { subject: "Phản hồi về yêu cầu đặt banner", heading: "Cảm ơn bạn đã quan tâm", body: "Rất tiếc lần này chúng ta chưa thể hợp tác. Hẹn bạn ở dịp khác." },
  },
  affiliate: {
    approved: { subject: "Chúc mừng! Bạn đã được duyệt làm cộng tác viên", heading: "Đơn cộng tác viên đã được duyệt", body: "Chúng tôi sẽ gửi link affiliate riêng của bạn qua Zalo. Chúc bạn kiếm được nhiều hoa hồng!" },
    rejected: { subject: "Phản hồi về đơn cộng tác viên", heading: "Cảm ơn bạn đã đăng ký", body: "Rất tiếc lần này kênh của bạn chưa phù hợp với chương trình. Bạn có thể đăng ký lại khi kênh phát triển thêm." },
  },
  academy: {
    contacted: { subject: "XemTarot Academy đã liên hệ bạn", heading: "Chúng tôi đã liên hệ bạn qua Zalo", body: "Đội ngũ Academy đã nhắn Zalo hướng dẫn học phí và cách tham gia khóa học. Bạn kiểm tra tin nhắn giúp chúng tôi nhé." },
    enrolled: { subject: "Chào mừng bạn đến với XemTarot Academy", heading: "Bạn đã được ghi danh thành công", body: "Chúng tôi sẽ gửi thông tin lớp học qua Zalo. Chúc bạn có một khóa học thật bổ ích!" },
    cancelled: { subject: "Đăng ký khóa học đã được hủy", heading: "Đăng ký khóa học đã được hủy", body: "Đăng ký của bạn đã được hủy. Nếu đây là nhầm lẫn, hãy nhắn Zalo để chúng tôi hỗ trợ." },
  },
};

/** Có nội dung phản hồi cho (loại đơn, trạng thái) này không — để admin biết có gửi email được hay không. */
export const partnerReplyExists = (type: string, status: string) => !!PARTNER_REPLY[type]?.[status];

/** Admin đổi trạng thái đơn hợp tác → báo người nộp đơn qua email (nếu họ để lại email). */
export function notifyPartnerStatus(to: string, type: string, status: string, name: string) {
  return guard("notifyPartnerStatus", async () => {
    const r = PARTNER_REPLY[type]?.[status];
    if (!r) return;
    await deliver(
      to,
      mail({
        subject: `${r.subject} — XemTarot`,
        heading: r.heading,
        paragraphs: [`Chào ${name || "bạn"},`, r.body],
        cta: { label: "Về trang Hợp tác", href: url("/hop-tac") },
        footnote: "Bạn nhận email này vì đã gửi đơn ở trang Hợp tác của XemTarot.com.vn.",
      }),
    );
  });
}

// ── Tài khoản ────────────────────────────────────────────────

/** Email mã OTP đặt lại mật khẩu (mã 6 số, hiệu lực 10 phút). Trả về false nếu gửi lỗi. */
export async function sendPasswordResetEmail(to: string, name: string | null, code: string): Promise<boolean> {
  const m = mail({
    subject: `${code} là mã đặt lại mật khẩu XemTarot của bạn`,
    heading: `Chào ${name?.trim() || "bạn"}, đây là mã đặt lại mật khẩu`,
    paragraphs: [
      `Mã xác thực của bạn: ${code}`,
      "Mã có hiệu lực trong 10 phút. Không chia sẻ mã này cho bất kỳ ai, kể cả người tự xưng là XemTarot.",
      "Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này — mật khẩu của bạn vẫn an toàn.",
    ],
  });
  const sent = await sendEmail({ to, ...m });
  if (!sent.ok) console.error("sendPasswordResetEmail:", sent.error);
  return sent.ok;
}

const FEEDBACK_LABEL: Record<string, string> = {
  no_show: "Reader không vào phòng / không liên hệ",
  quality: "Chất lượng buổi xem",
  payment: "Thanh toán / hoàn tiền",
  technical: "Lỗi kỹ thuật",
  other: "Vấn đề khác",
};

/** Khách vừa gửi phản hồi / báo Reader không vào phòng → báo admin xử lý. */
export function notifyNewFeedback(category: string, bookingId?: string) {
  return guard("notifyNewFeedback", async () => {
    const noShow = category === "no_show";
    await toAdmins(
      mail({
        subject: `[XemTarot] ${noShow ? "Khách báo Reader không vào phòng" : "Phản hồi mới từ khách"}: ${FEEDBACK_LABEL[category] ?? category}`,
        heading: noShow ? "Khách báo Reader không vào phòng" : "Có phản hồi mới từ khách",
        paragraphs: [noShow ? "Khách đã báo Reader không vào phòng trong khung giờ hẹn. Vui lòng kiểm tra và xử lý." : "Khách vừa gửi một vấn đề cần giải quyết."],
        rows: [["Loại", FEEDBACK_LABEL[category] ?? category], ...(bookingId ? ([["Mã lịch", bookingId]] as MailRow[]) : [])],
        cta: { label: "Mở danh sách phản hồi", href: url("/admin/phan-hoi") },
      }),
    );
  });
}

export type AwaitingPayment = { code: string; title: string; amount: number; payer_name: string | null; payer_phone: string | null; customer_confirmed_at: string };

/** Các đơn khách đã báo «Đã chuyển khoản» nhưng chờ duyệt quá lâu → nhắc admin đối soát (một email gộp, mỗi đơn chỉ nhắc một lần). */
export function notifyPaymentsAwaiting(list: AwaitingPayment[]) {
  return guard("notifyPaymentsAwaiting", async () => {
    if (list.length === 0) return;
    await toAdmins(
      mail({
        subject: `[XemTarot] ${list.length} đơn đang chờ bạn đối soát`,
        heading: `${list.length} đơn khách đã báo chuyển khoản đang chờ duyệt`,
        paragraphs: ["Các đơn dưới đây khách đã chuyển tiền và bấm «Đã thanh toán» nhưng chưa được xác nhận. Khung giờ của lịch đặt vẫn đang được giữ cho khách; hãy đối soát sớm để họ không phải chờ."],
        rows: list.map((p) => [`${p.code} · ${viDateTime(p.customer_confirmed_at)}`, `${vnd(p.amount)} — ${p.title}${p.payer_name ? ` (${p.payer_name}${p.payer_phone ? ` · ${p.payer_phone}` : ""})` : ""}`] as MailRow),
        cta: { label: "Mở danh sách thanh toán", href: url("/admin/thanh-toan?status=awaiting") },
      }),
    );
  });
}
