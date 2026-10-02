import { DashTopbar } from "@/components/account-shell";
import { requireAdmin } from "@/lib/auth";
import { sendTestEmailAction } from "@/lib/actions/email-test";

import { zaloAuthConfigured, zaloBookingConfigured, zaloConfigured } from "@/lib/notify/zalo";
import { emailConfigured } from "@/lib/notify/email";
import { listPaymentAccounts } from "@/lib/data/payments";
import { saveSettingsAction } from "@/lib/actions/settings";
import { getBookingConfig } from "@/lib/data/booking";
import { db } from "@/lib/supabase/server";

export const metadata = { title: "Cài đặt" };

const FLASH: Record<string, { text: string; err?: boolean }> = {
  "1": { text: "Đã lưu cài đặt." },
  times: { text: "Khung giờ không hợp lệ: dùng dạng HH:MM (ví dụ 08:00, 19:45), không trùng nhau.", err: true },
  days: { text: "Số ngày đặt lịch phải từ 1 đến 30.", err: true },
  percent: { text: "Phần trăm Reader nhận phải từ 1 đến 100.", err: true },
  hours: { text: "Giờ đặt trước tối thiểu phải từ 0 đến 72, thời gian giữ chỗ từ 1 đến 48 giờ.", err: true },
  error: { text: "Lưu không thành công, vui lòng thử lại.", err: true },
  testmail_ok: { text: "Đã gửi email thử. Hãy kiểm tra hộp thư (cả mục Spam)." },
  testmail_invalid: { text: "Địa chỉ email không hợp lệ.", err: true },
};

export default async function SettingsPage(props: PageProps<"/admin/cai-dat">) {
  await requireAdmin();
  const sp = await props.searchParams;
  const savedKey = String(Array.isArray(sp.saved) ? sp.saved[0] : (sp.saved ?? ""));
  const mailErr = String(Array.isArray(sp.err) ? sp.err[0] : (sp.err ?? "")).slice(0, 200);
  const flash = savedKey === "testmail_fail" ? { text: `Gửi email thử không thành công: ${mailErr}`, err: true } : FLASH[savedKey];

  const [config, accounts, settingsRes] = await Promise.all([
    getBookingConfig(),
    listPaymentAccounts(),
    db().from("site_settings").select("key, value").in("key", ["banner_slot_headline", "banner_slot_text", "reader_revenue_percent"]),
  ]);
  const setting = (k: string) => settingsRes.data?.find((r) => r.key === k)?.value ?? "";
  const bank = accounts.find((a) => a.is_active);
  const { data: momoOn } = await db().rpc("app_momo_available");
  // Trạng thái các dịch vụ bên ngoài (TechSpec 3.4 Cài đặt: Email / Cổng TT / AI Model). Chỉ hiện đã cấu hình hay chưa, không bao giờ hiện khóa.
  const services: { icon: string; name: string; ok: boolean; detail: string }[] = [
    { icon: "📧", name: "Email (Resend)", ok: emailConfigured(), detail: emailConfigured() ? `Người gửi: ${process.env.EMAIL_FROM}` : "Thiếu RESEND_API_KEY / EMAIL_FROM trong .env" },
    { icon: "🏦", name: "Thanh toán VietQR", ok: !!bank, detail: bank ? `${bank.bank_name} · ${bank.account_no} · ${bank.account_name}` : "Chưa bật tài khoản nhận tiền — vào Tài khoản nhận tiền" },
    { icon: "🟣", name: "Thanh toán MoMo", ok: momoOn === true, detail: momoOn === true ? "Đã bật ví MoMo nhận tiền (khách quét QR, admin đối soát)" : "Chưa bật ví MoMo — vào Tài khoản nhận tiền → Ví MoMo, khách chỉ thấy VietQR" },
    { icon: "💬", name: "Zalo OA (ZNS)", ok: zaloAuthConfigured(), detail: zaloAuthConfigured() ? `Xác nhận lịch: ${zaloBookingConfigured() ? "bật" : "thiếu ZALO_ZNS_BOOKING_TEMPLATE_ID"} · Thiệp quà: ${zaloConfigured() ? "bật" : "thiếu ZALO_ZNS_GIFT_TEMPLATE_ID"}` : "Chưa có khóa Zalo (ZALO_APP_ID / ZALO_APP_SECRET / ZALO_REFRESH_TOKEN trong .env)" },
    { icon: "🔮", name: "AI Model", ok: !!process.env.GEMINI_API_KEY, detail: process.env.GEMINI_API_KEY ? `Google Gemini · ${process.env.GEMINI_MODEL || "mô hình mặc định"}` : "Thiếu GEMINI_API_KEY trong .env" },
    { icon: "🖼️", name: "Lưu ảnh (Cloudinary)", ok: !!(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET), detail: process.env.CLOUDINARY_CLOUD_NAME ? `Cloud: ${process.env.CLOUDINARY_CLOUD_NAME}` : "Thiếu CLOUDINARY_* trong .env" },
    { icon: "📈", name: "Analytics (Plausible)", ok: !!process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN, detail: process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN ? `Domain theo dõi: ${process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN}` : "Chưa bật (NEXT_PUBLIC_PLAUSIBLE_DOMAIN)" },
  ];

  return (
    <>
      <DashTopbar title="⚙️ Cài đặt" />
      {flash && (
        <p role="status" className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}

      <div className="form-box" style={{ maxWidth: 760, marginBottom: 24 }}>
        <div className="form-title">Trạng thái dịch vụ</div>
        <ul className="flex flex-col gap-2.5 text-[13px]">
          {services.map((sv) => (
            <li key={sv.name} className="flex items-start justify-between gap-3">
              <span className="text-ink2">
                {sv.icon} <strong className="text-ink">{sv.name}</strong>
                <span className="block text-[12px] text-muted">{sv.detail}</span>
              </span>
              <span className={`sp ${sv.ok ? "sp-done" : "sp-wait"} whitespace-nowrap`}>{sv.ok ? "Đang bật" : "Chưa bật"}</span>
            </li>
          ))}
        </ul>
      </div>

      <form action={saveSettingsAction} className="form-box" style={{ maxWidth: 760, marginBottom: 24 }}>
        <div className="form-title">Hiển thị &amp; đặt lịch</div>
        <div className="fg">
          <label htmlFor="booking_slot_times">Khung giờ đặt lịch mỗi ngày (giờ Việt Nam)</label>
          <textarea id="booking_slot_times" name="booking_slot_times" rows={2} defaultValue={config.times.join(", ")} />
          <span className="text-[11px] text-muted">Dạng HH:MM, cách nhau bởi dấu phẩy. Đổi khung giờ không ảnh hưởng các lịch đã đặt.</span>
        </div>
        <div className="fg" style={{ maxWidth: 220 }}>
          <label htmlFor="booking_days_ahead">Số ngày cho phép đặt trước</label>
          <input id="booking_days_ahead" name="booking_days_ahead" type="number" min={1} max={30} defaultValue={config.daysAhead} />
        </div>
        <div className="fg2">
          <div className="fg">
            <label htmlFor="booking_min_lead_hours">Đặt / đổi lịch trước giờ hẹn tối thiểu (giờ)</label>
            <input id="booking_min_lead_hours" name="booking_min_lead_hours" type="number" min={0} max={72} defaultValue={config.minLeadHours} />
            <span className="text-[11px] text-muted">Ví dụ 5: khách chỉ chọn được khung giờ cách hiện tại ít nhất 5 tiếng (tính cả sang ngày hôm sau).</span>
          </div>
          <div className="fg">
            <label htmlFor="booking_hold_hours">Giữ chỗ lịch chưa thanh toán (giờ)</label>
            <input id="booking_hold_hours" name="booking_hold_hours" type="number" min={1} max={48} defaultValue={config.holdHours} />
            <span className="text-[11px] text-muted">Quá thời gian này mà chưa thanh toán thì lịch tự hủy và khung giờ mở lại. Lịch đã trả tiền hoặc khách đã báo chuyển khoản không bị hủy.</span>
          </div>
        </div>
        <div className="fg">
          <label htmlFor="banner_slot_headline">Trang Hợp tác — tiêu đề khung quảng cáo banner</label>
          <input id="banner_slot_headline" name="banner_slot_headline" defaultValue={setting("banner_slot_headline")} maxLength={200} />
        </div>
        <div className="fg">
          <label htmlFor="banner_slot_text">Trang Hợp tác — mô tả khung quảng cáo banner</label>
          <input id="banner_slot_text" name="banner_slot_text" defaultValue={setting("banner_slot_text")} maxLength={300} />
        </div>
        <div className="fg" style={{ maxWidth: 220 }}>
          <label htmlFor="reader_revenue_percent">Reader nhận (% phí buổi xem)</label>
          <input id="reader_revenue_percent" name="reader_revenue_percent" type="number" min={1} max={100} defaultValue={setting("reader_revenue_percent") || 70} />
          <span className="text-[11px] text-muted">Dùng cho ví dụ thu nhập ở trang Hợp tác và hoa hồng ở mục Affiliate.</span>
        </div>
        <button className="btn-main" style={{ padding: "10px 24px", fontSize: 13 }}>
          Lưu cài đặt
        </button>
      </form>

      <form action={sendTestEmailAction} className="form-box" style={{ maxWidth: 760, marginBottom: 24 }}>
        <div className="form-title">Email tự động (Resend)</div>
        <p className="mb-3 text-[13px] text-muted">
          Trạng thái: {emailConfigured() ? <strong className="text-ink">đã cấu hình — người gửi {process.env.EMAIL_FROM}</strong> : <strong className="text-rose">chưa cấu hình (thiếu RESEND_API_KEY / EMAIL_FROM trong .env)</strong>}. Thiệp quà tặng được gửi tự động khi bạn xác nhận đã nhận tiền.
        </p>
        <div className="fg">
          <label htmlFor="test_to">Gửi email thử tới</label>
          <input id="test_to" name="to" type="email" required maxLength={254} placeholder="email-cua-ban@gmail.com" />
        </div>
        <button className="btn-main" style={{ padding: "9px 22px", fontSize: 13 }} disabled={!emailConfigured()}>
          Gửi email thử
        </button>
      </form>
    </>
  );
}
