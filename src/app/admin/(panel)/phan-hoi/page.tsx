import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { FeedbackTabs } from "@/components/admin/feedback-tabs";
import { requireAdmin } from "@/lib/auth";
import { updateFeedbackAction } from "@/lib/actions/feedback-admin";
import { Pager } from "@/components/pager";
import { listAdminFeedback } from "@/lib/data/admin-feedback";
import { pageHref, pageParam } from "@/lib/pagination";
import { FEEDBACK_CATEGORY, FEEDBACK_STATUS } from "@/lib/data/booking";

export const metadata = { title: "Phản hồi của khách" };

const FLASH: Record<string, { text: string; err?: boolean }> = {
  updated: { text: "Đã cập nhật phản hồi." },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};
const TABS: [string, string][] = [
  ["", "Tất cả"],
  ["new", "Mới"],
  ["processing", "Đang xử lý"],
  ["resolved", "Đã giải quyết"],
];
const PAGE_SIZE = 10;
const SP: Record<string, string> = { new: "sp-wait", processing: "sp-new", resolved: "sp-done" };
const viDate = (ymd: string) => ymd.split("-").reverse().join("/");
const viDateTime = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false });

/** Phản hồi / khiếu nại của khách (Reader không vào phòng, chất lượng, thanh toán, kỹ thuật…): đổi trạng thái và trả lời, khách thấy trong tài khoản. */
export default async function FeedbackPage(props: PageProps<"/admin/phan-hoi">) {
  await requireAdmin();
  const sp = await props.searchParams;
  const flash = FLASH[String(Array.isArray(sp.saved) ? sp.saved[0] : (sp.saved ?? ""))];
  const tab = String(Array.isArray(sp.trang_thai) ? sp.trang_thai[0] : (sp.trang_thai ?? ""));
  const status = ["new", "processing", "resolved"].includes(tab) ? tab : "";
  const page = pageParam(sp.trang);
  const { counts, rows } = await listAdminFeedback(status || null, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const total = status ? counts[status as "new" | "processing" | "resolved"] : counts.all;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hrefFor = (p: number) => pageHref("/admin/phan-hoi", { trang_thai: status }, "trang", p);
  const back = hrefFor(Math.min(page, pages));

  return (
    <>
      <DashTopbar title="💬 Phản hồi của khách" />
      <FeedbackTabs active="feedback" />
      {flash && (
        <p role="status" className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map(([k, label]) => {
          const n = k ? counts[k as "new" | "processing" | "resolved"] : counts.all;
          return (
            <Link key={k} href={k ? `/admin/phan-hoi?trang_thai=${k}` : "/admin/phan-hoi"} className={status === k ? "btn-main" : "btn-ghost"} style={{ padding: "7px 16px", fontSize: 12.5 }}>
              {label} ({n})
            </Link>
          );
        })}
      </div>

      {rows.length === 0 && <p className="text-[13px] text-muted">Chưa có phản hồi nào trong mục này.</p>}
      {rows.map((f) => (
        <form key={f.id} action={updateFeedbackAction} className="fb-item">
          <input type="hidden" name="id" value={f.id} />
          <input type="hidden" name="back" value={back} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-bold text-ink">
              {f.category === "no_show" && "⚠️ "}
              {FEEDBACK_CATEGORY[f.category] ?? f.category}
            </span>
            <span className={`sp ${SP[f.status]}`}>{FEEDBACK_STATUS[f.status]}</span>
          </div>
          <div className="text-[11.5px] text-muted">
            {f.user_name ?? f.user_email} · {f.user_email}
            {f.phone ? ` · ${f.phone}` : ""} · {viDateTime(f.created_at)}
          </div>
          {f.booking_id && f.session_date && (
            <div className="text-[11.5px] text-muted">
              Lịch{" "}
              <Link href={`/admin/bookings/${f.booking_id}`} className="text-ora underline">
                {f.session_time} · {viDate(f.session_date)}
              </Link>{" "}
              · Reader {f.reader_name}
            </div>
          )}
          <p className="mt-2 whitespace-pre-line text-[13px] leading-[1.7] text-ink2">{f.content}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
            <textarea name="reply" rows={2} maxLength={1000} defaultValue={f.admin_reply ?? ""} placeholder="Trả lời khách (khách thấy trong tài khoản)…" className="rate-select" style={{ marginBottom: 0 }} />
            <div className="flex flex-col gap-2">
              <select name="status" defaultValue={f.status} className="rate-select" style={{ marginBottom: 0 }} aria-label="Trạng thái">
                <option value="new">Mới</option>
                <option value="processing">Đang xử lý</option>
                <option value="resolved">Đã giải quyết</option>
              </select>
              <button className="btn-main" style={{ padding: "8px 18px", fontSize: 12.5 }}>
                Lưu
              </button>
            </div>
          </div>
        </form>
      ))}
      <Pager page={Math.min(page, pages)} pages={pages} total={total} unit="phản hồi" href={hrefFor} />
    </>
  );
}
