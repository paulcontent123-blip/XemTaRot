import Link from "next/link";
import { notFound } from "next/navigation";
import { DashTopbar } from "@/components/account-shell";
import { DeleteBookingButton } from "@/components/admin/delete-booking-button";
import { requireAdmin } from "@/lib/auth";
import { updateBookingAction } from "@/lib/actions/booking-admin";
import { BOOKING_STATUSES, getBooking } from "@/lib/data/admin-bookings";
import { formatVnd } from "@/lib/format";

export const metadata = { title: "Chi tiết lịch đặt" };

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const viDate = (ymd: string) => ymd.split("-").reverse().join("/");

export default async function BookingDetailPage(props: PageProps<"/admin/bookings/[id]">) {
  await requireAdmin();
  const { id } = await props.params;
  const sp = await props.searchParams;
  const b = await getBooking(id);
  if (!b) notFound();

  const phone = b.phone.replace(/[^\d+]/g, "");
  const saved = sp.saved === "1";
  const slotTaken = sp.saved === "slot_taken";
  const failed = sp.saved === "error";

  return (
    <>
      <DashTopbar title={`📅 ${b.name}`}>
        <Link href="/admin/bookings" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 13 }}>
          ← Danh sách
        </Link>
      </DashTopbar>

      {saved && (
        <p role="status" className="dash-flash">
          Đã lưu thay đổi.
        </p>
      )}
      {slotTaken && (
        <p role="alert" className="dash-flash err">
          Không khôi phục được: khung giờ này đã có người khác đặt.
        </p>
      )}
      {failed && (
        <p role="alert" className="dash-flash err">
          Lưu không thành công, vui lòng thử lại.
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_320px]" style={{ maxWidth: 960 }}>
        <div className="form-box" style={{ margin: 0 }}>
          <dl className="grid gap-3 text-[13.5px]">
            <Row label="Lịch hẹn">
              <strong>{b.session_time}</strong> ngày <strong>{viDate(b.session_date)}</strong>
            </Row>
            <Row label="Reader">{b.reader_name}</Row>
            <Row label="Gói">
              {b.plan_name} · {formatVnd(b.amount)}
            </Row>
            <Row label="Họ tên">{b.name}</Row>
            <Row label="Zalo / SĐT">{b.phone}</Row>
            <Row label="Email">{b.email ?? "—"}</Row>
            <Row label="Chủ đề">{b.topic_name ?? "—"}</Row>
            <Row label="Câu hỏi">
              <span className="whitespace-pre-wrap">{b.notes ?? "—"}</span>
            </Row>
            <Row label="Tài khoản">{b.user_id ? "Khách đã đăng nhập" : "Khách vãng lai"}</Row>
            <Row label="Ngày đặt">{fmt(b.created_at)}</Row>
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            <a href={`tel:${phone}`} className="act-btn">
              📞 Gọi
            </a>
            <a href={`https://zalo.me/${phone.replace(/^\+/, "")}`} target="_blank" rel="noopener noreferrer" className="act-btn">
              💬 Zalo
            </a>
          </div>
        </div>

        <div>
          <form action={updateBookingAction} className="form-box" style={{ margin: 0 }}>
            <input type="hidden" name="id" value={b.id} />
            <div className="fg">
              <label htmlFor="status">Trạng thái</label>
              <select id="status" name="status" defaultValue={b.status}>
                {Object.entries(BOOKING_STATUSES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-muted">Chọn «Đã hủy» sẽ mở lại khung giờ cho khách khác đặt.</span>
            </div>
            <label className="mb-3 flex items-start gap-2 text-[12.5px] text-ink2">
              <input type="checkbox" name="notify" defaultChecked className="mt-[3px]" />
              <span>Gửi email báo khách khi chuyển sang «Đã xác nhận» / «Đã hủy» (nếu khách có email)</span>
            </label>
            <div className="fg">
              <label htmlFor="note">Ghi chú nội bộ</label>
              <textarea id="note" name="note" rows={5} maxLength={2000} defaultValue={b.admin_note ?? ""} placeholder="Đã xác nhận qua Zalo, khách đã chuyển khoản…" />
            </div>
            <button className="btn-main" style={{ width: "100%" }}>
              Lưu
            </button>
          </form>
          {/* Form xóa nằm ngoài form lưu: HTML không cho lồng <form> trong <form>. */}
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-muted">
            <span>Cập nhật {fmt(b.updated_at)}</span>
            <DeleteBookingButton id={b.id} label={b.name} />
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
