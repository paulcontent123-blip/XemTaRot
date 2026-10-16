import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { getSessionToken, requireUser } from "@/lib/auth";
import { CONSULT_STATE_LABEL } from "@/lib/consult";
import { getMyConsults } from "@/lib/data/consult";

export const metadata = { title: "Câu hỏi tổng hợp" };

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Các phiên "Trả lời câu hỏi tổng hợp" đã mua: xem lại nội dung trao đổi và bản tóm tắt. */
export default async function ConsultHistoryPage() {
  await requireUser();
  const sessions = await getMyConsults((await getSessionToken()) ?? "");

  return (
    <>
      <DashTopbar title="💬 Câu hỏi tổng hợp">
        <Link href="/dat-lich?tu-van=1" className="btn-main" style={{ padding: "9px 18px", fontSize: 13 }}>
          Đặt câu hỏi mới
        </Link>
      </DashTopbar>

      <div className="dt-wrap">
        <table className="dt">
          <thead>
            <tr>
              <th>Ngày mua</th>
              <th>Chủ đề</th>
              <th>Trạng thái</th>
              <th>Câu hỏi đã dùng</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {sessions.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-muted" style={{ padding: 28 }}>
                  Bạn chưa có phiên nào. Các phiên đã mua và nội dung trao đổi sẽ được lưu tại đây để bạn xem lại.
                </td>
              </tr>
            )}
            {sessions.map((s) => (
              <tr key={s.id}>
                <td className="whitespace-nowrap text-[12.5px]">{fmt(s.created_at)}</td>
                <td className="text-[12.5px] text-ink">{s.title ?? "—"}</td>
                <td className="whitespace-nowrap text-[12.5px]">{CONSULT_STATE_LABEL[s.state]}</td>
                <td className="whitespace-nowrap text-[12.5px]">{s.started_at ? `${s.questions_used}/${s.max_questions}` : "—"}</td>
                <td>
                  <div className="flex items-center justify-end">
                    {s.state === "awaiting_payment" || s.state === "ready" || s.state === "active" ? (
                      <Link href="/dat-lich?tu-van=1" className="act-btn">
                        {s.state === "awaiting_payment" ? "Thanh toán" : s.state === "ready" ? "Bắt đầu" : "Tiếp tục"}
                      </Link>
                    ) : (
                      <Link href={`/tai-khoan/tu-van/${s.id}`} className="act-btn">
                        Xem lại
                      </Link>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
