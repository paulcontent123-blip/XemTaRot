import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { BookingActions } from "@/components/account/booking-actions";
import { FeedbackButton } from "@/components/account/feedback-form";
import { Pager } from "@/components/pager";
import { pageHref, pageParam, paginate } from "@/lib/pagination";
import { RateBooking } from "@/components/account/rate-booking";
import { getSessionToken, requireUser } from "@/lib/auth";
import { BOOKING_STATUS_LABEL, FEEDBACK_CATEGORY, FEEDBACK_STATUS, getBookingConfig, getMyBookings, getMyFeedback, type MyBooking } from "@/lib/data/booking";
import { formatVnd } from "@/lib/format";

export const metadata = { title: "Lịch đã đặt" };

const CLASS: Record<MyBooking["status"], string> = { pending: "sp-wait", confirmed: "sp-new", done: "sp-done", cancelled: "sp-miss" };
const viDate = (ymd: string) => ymd.split("-").reverse().join("/");

/** TechSpec 3.5: buổi đã đặt Reader + Đặt mới. Chỉ gồm lịch đặt khi đã đăng nhập. */
export default async function MyBookingsPage(props: PageProps<"/tai-khoan/lich-hen">) {
  await requireUser();
  const sp = await props.searchParams;
  const token = (await getSessionToken()) ?? "";
  const [allBookings, config, allFeedback] = await Promise.all([getMyBookings(token), getBookingConfig(), getMyFeedback(token)]);
  const bookingPage = paginate(allBookings, pageParam(sp.trang), 10);
  const feedbackPage = paginate(allFeedback, pageParam(sp.ph), 5);
  const bookings = bookingPage.rows;
  const feedback = feedbackPage.rows;
  const keep = { trang: bookingPage.page > 1 ? bookingPage.page : undefined, ph: feedbackPage.page > 1 ? feedbackPage.page : undefined };

  return (
    <>
      <DashTopbar title="📅 Lịch đã đặt">
        <Link href="/dat-lich" className="btn-main" style={{ padding: "9px 18px", fontSize: 13 }}>
          + Đặt lịch mới
        </Link>
      </DashTopbar>
      <div className="dt-wrap">
        <table className="dt">
          <thead>
            <tr>
              <th>Lịch hẹn</th>
              <th>Reader</th>
              <th>Gói</th>
              <th>Trạng thái</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {allBookings.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-muted" style={{ padding: 28 }}>
                  Bạn chưa đặt lịch nào. Lịch đặt khi đã đăng nhập sẽ được lưu tại đây.
                </td>
              </tr>
            )}
            {bookings.map((b) => (
              <tr key={b.id}>
                <td className="whitespace-nowrap">
                  <div className="font-semibold text-ink">{b.time}</div>
                  <div className="text-[12px] text-muted">{viDate(b.date)}</div>
                </td>
                <td className="text-[12.5px]">{b.reader}</td>
                <td className="text-[12.5px]">
                  {b.plan}
                  <div className="text-[11.5px] text-muted">{formatVnd(b.amount)}</div>
                </td>
                <td>
                  <span className={`sp ${CLASS[b.status]}`}>{BOOKING_STATUS_LABEL[b.status]}</span>
                </td>
                <td className="text-right align-top">
                  <div className="flex flex-col items-end gap-2">
                    <RateBooking id={b.id} readerName={b.reader} stars={b.my_stars} canRate={b.can_rate} />
                    {b.can_change && (
                      <BookingActions id={b.id} readerSlug={b.reader_slug} date={b.date} time={b.time} times={config.times} daysAhead={config.daysAhead} minLeadHours={config.minLeadHours} rescheduleLeft={Math.max(0, 2 - b.reschedule_count)} />
                    )}
                    {(b.status === "confirmed" || b.status === "done") && <FeedbackButton bookingId={b.id} defaultCategory={b.ended ? "no_show" : "other"} />}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={bookingPage.page} pages={bookingPage.pages} total={bookingPage.total} unit="lịch hẹn" href={(p) => pageHref("/tai-khoan/lich-hen", { ph: keep.ph }, "trang", p)} />
      <p className="mt-4 text-[12.5px] text-muted">
        Bạn tự đổi (tối đa 2 lần) hoặc hủy lịch được trước giờ hẹn ít nhất 24 giờ. Đánh giá được khi buổi xem kết thúc hoặc lịch đã hoàn tất. Reader không vào phòng hoặc gặp vấn đề khác? Bấm «Phản hồi» để chúng tôi xử lý, hoặc nhắn Zalo / {" "}
        <Link href="/lien-he" className="text-ora underline">
          liên hệ
        </Link>{" "}
        với chúng tôi.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[16px] font-bold text-ink">💬 Phản hồi của bạn</h2>
        <FeedbackButton bookingId={null} label="+ Gửi phản hồi chung" primary />
      </div>
      <div className="mt-3">
        {allFeedback.length === 0 && <p className="text-[12.5px] text-muted">Bạn chưa gửi phản hồi nào. Gặp vấn đề với buổi xem, thanh toán hoặc website? Hãy cho chúng tôi biết.</p>}
        {feedback.map((f) => (
          <div key={f.id} className="fb-item">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] font-semibold text-ink">{FEEDBACK_CATEGORY[f.category] ?? f.category}</span>
              <span className={`sp ${f.status === "resolved" ? "sp-done" : f.status === "processing" ? "sp-new" : "sp-wait"}`}>{FEEDBACK_STATUS[f.status]}</span>
            </div>
            {f.booking && (
              <div className="text-[11.5px] text-muted">
                Lịch {f.booking.time} · {viDate(f.booking.date)} · {f.booking.reader}
              </div>
            )}
            <p className="mt-1 text-[12.5px] leading-[1.7] text-ink2">{f.content}</p>
            {f.admin_reply && (
              <div className="fb-reply">
                <strong className="text-ink">XemTarot trả lời:</strong> {f.admin_reply}
              </div>
            )}
          </div>
        ))}
      </div>
      <Pager page={feedbackPage.page} pages={feedbackPage.pages} total={feedbackPage.total} unit="phản hồi" href={(p) => pageHref("/tai-khoan/lich-hen", { trang: keep.trang }, "ph", p)} />
    </>
  );
}
