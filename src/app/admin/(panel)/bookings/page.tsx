import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { DeleteBookingButton } from "@/components/admin/delete-booking-button";
import { requireAdmin } from "@/lib/auth";
import { BOOKING_STATUSES, isBookingStatus, listBookings, type BookingStatus } from "@/lib/data/admin-bookings";
import { formatVnd } from "@/lib/format";

export const metadata = { title: "Đặt lịch" };

const PAGE_SIZE = 20;
const FLASH: Record<string, { text: string; err?: boolean }> = {
  deleted: { text: "Đã xóa lịch đặt." },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};
const STATUS_CLASS: Record<BookingStatus, string> = { pending: "sp-wait", confirmed: "sp-new", done: "sp-done", cancelled: "sp-miss" };
const viDate = (ymd: string) => ymd.split("-").reverse().join("/");

export default async function BookingsPage(props: PageProps<"/admin/bookings">) {
  await requireAdmin(); // lịch đặt chứa thông tin cá nhân → chỉ admin
  const sp = await props.searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const q = one("q").trim().slice(0, 100);
  const status = isBookingStatus(one("status")) ? one("status") : "";
  const page = Math.max(1, Number.parseInt(one("page"), 10) || 1);
  const flash = FLASH[one("saved")];

  const { total, counts, rows } = await listBookings({ q, status, page, pageSize: PAGE_SIZE });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (over: Record<string, string | number>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, status, page: page > 1 ? page : "", ...over })) if (v !== "" && v !== 1) params.set(k, String(v));
    const s = params.toString();
    return `/admin/bookings${s ? `?${s}` : ""}`;
  };

  const tabs: { key: "" | BookingStatus; label: string; n: number }[] = [
    { key: "", label: "Tất cả", n: counts.all },
    ...(Object.keys(BOOKING_STATUSES) as BookingStatus[]).map((k) => ({ key: k, label: BOOKING_STATUSES[k], n: counts[k] })),
  ];

  return (
    <>
      <DashTopbar title="📅 Đặt lịch" />
      {flash && (
        <p role="status" className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}

      <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Lọc theo trạng thái">
        {tabs.map((t) => (
          <Link key={t.key} href={href({ status: t.key, page: 1 })} className={`pill${status === t.key ? " on" : ""}`} aria-current={status === t.key ? "true" : undefined}>
            {t.label} ({t.n})
          </Link>
        ))}
      </div>

      <form className="dt-filter" role="search">
        <input type="search" name="q" defaultValue={q} placeholder="Tìm theo tên khách, số điện thoại, Reader, ghi chú…" aria-label="Tìm kiếm" />
        {status && <input type="hidden" name="status" value={status} />}
        <button className="btn-main" style={{ padding: "8px 18px", fontSize: 13 }}>
          Lọc
        </button>
        {(q || status) && (
          <Link href="/admin/bookings" className="text-[13px] text-muted underline">
            Xóa bộ lọc
          </Link>
        )}
      </form>

      <div className="dt-wrap">
        <table className="dt">
          <thead>
            <tr>
              <th>Lịch hẹn</th>
              <th>Khách hàng</th>
              <th>Reader</th>
              <th>Gói</th>
              <th>Trạng thái</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center text-muted" style={{ padding: 28 }}>
                  Chưa có lịch đặt nào phù hợp.
                </td>
              </tr>
            )}
            {rows.map((b) => (
              <tr key={b.id}>
                <td className="whitespace-nowrap">
                  <div className="font-semibold text-ink">{b.session_time}</div>
                  <div className="text-[12px] text-muted">{viDate(b.session_date)}</div>
                </td>
                <td>
                  <Link href={`/admin/bookings/${b.id}`} className="font-semibold text-ink hover:text-ora">
                    {b.name}
                  </Link>
                  <div className="text-[12px] text-muted">{b.phone}</div>
                </td>
                <td className="text-[12.5px]">{b.reader_name}</td>
                <td className="text-[12.5px]">
                  {b.plan_name}
                  <div className="text-[11.5px] text-muted">{formatVnd(b.amount)}</div>
                </td>
                <td>
                  <span className={`sp ${STATUS_CLASS[b.status]}`}>{BOOKING_STATUSES[b.status]}</span>
                </td>
                <td>
                  <div className="flex items-center justify-end gap-2">
                    <Link href={`/admin/bookings/${b.id}`} className="act-btn">
                      Xem
                    </Link>
                    <DeleteBookingButton id={b.id} label={b.name} />
                  </div>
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
