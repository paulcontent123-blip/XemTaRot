import { DashTopbar } from "@/components/account-shell";
import { FeedbackTabs } from "@/components/admin/feedback-tabs";
import { StarsRow } from "@/components/account/rate-booking";
import { requireAdmin } from "@/lib/auth";
import { setRatingVisibleAction } from "@/lib/actions/rating-admin";
import { Pager } from "@/components/pager";
import { listAdminRatings } from "@/lib/data/admin-ratings";
import { pageHref, pageParam } from "@/lib/pagination";

export const metadata = { title: "Đánh giá Reader" };

const FLASH: Record<string, { text: string; err?: boolean }> = {
  hidden: { text: "Đã ẩn đánh giá. Điểm của Reader đã được tính lại." },
  shown: { text: "Đã hiện lại đánh giá. Điểm của Reader đã được tính lại." },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};

const PAGE_SIZE = 20;
const viDate = (ymd: string) => ymd.split("-").reverse().join("/");

/** Kiểm duyệt đánh giá thật của khách: ẩn nhận xét không phù hợp (đánh giá bị ẩn không được tính vào điểm Reader). */
export default async function RatingsPage(props: PageProps<"/admin/danh-gia">) {
  await requireAdmin();
  const sp = await props.searchParams;
  const flash = FLASH[String(Array.isArray(sp.saved) ? sp.saved[0] : (sp.saved ?? ""))];
  const page = pageParam(sp.trang);
  const { total, review, rows } = await listAdminRatings(PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <DashTopbar title="⭐ Đánh giá Reader" />
      <FeedbackTabs active="ratings" />
      {flash && (
        <p role="status" className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}
      <p className="mb-3 text-[12.5px] text-muted">
        {total} đánh giá thật từ khách{review ? ` · ${review} cần xem xét` : ""}. Đánh giá bị ẩn không hiện công khai và không được tính vào điểm của Reader. Đánh giá khách báo «Reader không vào phòng» được giữ ẩn cho tới khi bạn xem xét.
      </p>
      <div className="dt-wrap">
        <table className="dt">
          <thead>
            <tr>
              <th>Reader</th>
              <th>Đánh giá</th>
              <th>Khách</th>
              <th>Trạng thái</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-muted" style={{ padding: 28 }}>
                  Chưa có đánh giá nào. Khách đánh giá được sau khi lịch chuyển sang «Hoàn tất».
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="text-[12.5px] font-semibold text-ink">
                  {r.reader_name}
                  <div className="text-[11.5px] font-normal text-muted">
                    {r.session_time} · {viDate(r.session_date)}
                  </div>
                </td>
                <td style={{ maxWidth: 380 }}>
                  <StarsRow value={r.stars} />
                  {r.needs_review && <span className="sp sp-wait" style={{ marginLeft: 8 }}>⚠️ Reader không vào phòng — cần xem xét</span>}
                  <div className="text-[12.5px] text-ink2">{r.comment || <span className="text-muted">(không có nhận xét)</span>}</div>
                </td>
                <td className="text-[12.5px]">{r.author}</td>
                <td>{r.needs_review ? <span className="sp sp-wait">Chờ xem xét</span> : r.is_visible ? <span className="sp sp-done">Đang hiện</span> : <span className="sp sp-miss">Đã ẩn</span>}</td>
                <td>
                  <div className="flex justify-end gap-2">
                    {r.needs_review && (
                      <form action={setRatingVisibleAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="visible" value="0" />
                        <button className="act-btn act-del">Giữ ẩn (đã xem xét)</button>
                      </form>
                    )}
                    <form action={setRatingVisibleAction}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="visible" value={r.is_visible ? "0" : "1"} />
                      <button className={`act-btn${r.is_visible ? " act-del" : ""}`}>{r.is_visible ? "Ẩn" : r.needs_review ? "Duyệt & hiện" : "Hiện lại"}</button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={Math.min(page, pages)} pages={pages} total={total} unit="đánh giá" href={(p) => pageHref("/admin/danh-gia", {}, "trang", p)} />
    </>
  );
}
