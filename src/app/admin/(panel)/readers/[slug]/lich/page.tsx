import Link from "next/link";
import { notFound } from "next/navigation";
import { DashTopbar } from "@/components/account-shell";
import { getSessionToken, requireAdmin } from "@/lib/auth";
import { listAdminReaders } from "@/lib/data/admin-readers";
import { getBookingConfig } from "@/lib/data/booking";
import { formatVnd } from "@/lib/format";
import { db } from "@/lib/supabase/server";

export const metadata = { title: "Lịch của Reader" };

type Slot = { id: string; date: string; time: string; plan: string; name: string; phone: string; status: "pending" | "confirmed" | "done"; amount: number; voucher: boolean };

const DOW = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const STATUS: Record<Slot["status"], { label: string; cls: string }> = {
  pending: { label: "Chờ xác nhận", cls: "sp-wait" },
  confirmed: { label: "Đã xác nhận", cls: "sp-new" },
  done: { label: "Hoàn tất", cls: "sp-done" },
};
const DAYS = 7;

/** Ngày hiện tại theo giờ Việt Nam, dạng YYYY-MM-DD. */
const vnToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
/** Cộng ngày trên chuỗi YYYY-MM-DD (UTC để không lệch múi giờ). */
function addDays(ymd: string, n: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const dow = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay();
const viShort = (ymd: string) => ymd.slice(5).split("-").reverse().join("/");

/** TechSpec 3.4 "Quản lý Reader → Xem lịch": lưới ngày × khung giờ của một Reader, ô đã đặt hiện khách + gói + trạng thái. */
export default async function ReaderSchedulePage(props: PageProps<"/admin/readers/[slug]/lich">) {
  await requireAdmin();
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const reader = (await listAdminReaders()).find((r) => r.slug === slug);
  if (!reader) notFound();

  const today = vnToday();
  const rawFrom = String(Array.isArray(sp.tu) ? sp.tu[0] : (sp.tu ?? ""));
  const from = /^\d{4}-\d{2}-\d{2}$/.test(rawFrom) ? rawFrom : today;

  const [config, res] = await Promise.all([getBookingConfig(), db().rpc("admin_reader_schedule", { p_token: (await getSessionToken()) ?? "", p_slug: slug, p_from: from, p_days: DAYS })]);
  if (res.error) throw new Error(`Không đọc được lịch Reader: ${res.error.message}`);
  const slots = res.data as unknown as Slot[];

  const days = Array.from({ length: DAYS }, (_, i) => addDays(from, i));
  // Cột giờ: các khung giờ đang cấu hình + giờ của lịch cũ đã đặt (nếu admin từng đổi khung giờ).
  const times = [...new Set([...config.times, ...slots.map((s) => s.time)])].sort();
  const at = (d: string, t: string) => slots.find((s) => s.date === d && s.time === t);
  const total = slots.length;

  return (
    <>
      <DashTopbar title={`📅 Lịch ${reader.name}`}>
        <Link href="/admin/readers" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 13 }}>
          ← Danh sách Reader
        </Link>
      </DashTopbar>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-[13px] text-muted">
          {viShort(days[0])} – {viShort(days[DAYS - 1])} · <strong className="text-ink">{total}</strong> lịch đặt (không tính lịch đã hủy)
        </div>
        <div className="flex gap-2">
          <Link href={`/admin/readers/${slug}/lich?tu=${addDays(from, -DAYS)}`} className="act-btn">
            ← Tuần trước
          </Link>
          <Link href={`/admin/readers/${slug}/lich`} className="act-btn">
            Hôm nay
          </Link>
          <Link href={`/admin/readers/${slug}/lich?tu=${addDays(from, DAYS)}`} className="act-btn">
            Tuần sau →
          </Link>
        </div>
      </div>

      <div className="dt-wrap">
        <table className="dt" style={{ minWidth: 820 }}>
          <thead>
            <tr>
              <th>Giờ</th>
              {days.map((d) => (
                <th key={d} className={d === today ? "text-ora" : undefined}>
                  {DOW[dow(d)]} {viShort(d)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {times.map((t) => (
              <tr key={t}>
                <td className="whitespace-nowrap font-semibold text-ink">{t}</td>
                {days.map((d) => {
                  const s = at(d, t);
                  const past = d < today;
                  if (!s) return <td key={d} className={`text-center text-[12px] ${past ? "text-faint" : "text-muted"}`}>{past ? "" : "trống"}</td>;
                  return (
                    <td key={d} style={{ minWidth: 120 }}>
                      <Link href={`/admin/bookings/${s.id}`} className="block rounded-lg border border-border bg-bg2 p-2 hover:border-ora">
                        <div className="text-[12.5px] font-semibold text-ink">{s.name}</div>
                        <div className="text-[11px] text-muted">
                          {s.plan} · {s.voucher ? "Voucher" : formatVnd(s.amount)}
                        </div>
                        <span className={`sp ${STATUS[s.status].cls}`} style={{ marginTop: 4, display: "inline-block" }}>
                          {STATUS[s.status].label}
                        </span>
                      </Link>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[12px] text-muted">Bấm vào một lịch để xem chi tiết, xác nhận hoặc hủy. Khung giờ đang mở đặt lịch chỉnh ở Cài đặt.</p>
    </>
  );
}
