import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { DashTopbar } from "@/components/account-shell";
import { ConsultTranscript } from "@/components/consult/consult-transcript";
import { summarizeConsult } from "@/lib/ai/consult-engine";
import { getSessionToken, requireUser } from "@/lib/auth";
import { getMyConsult } from "@/lib/data/consult";

export const metadata = { title: "Xem lại câu hỏi tổng hợp" };

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Xem lại toàn bộ nội dung trao đổi của một phiên (chỉ đọc). */
export default async function ConsultViewPage(props: PageProps<"/tai-khoan/tu-van/[id]">) {
  await requireUser();
  const { id } = await props.params;
  const detail = await getMyConsult((await getSessionToken()) ?? "", id);
  if (!detail) notFound();
  const { session, messages } = detail;

  // Phiên đã kết thúc nhưng chưa có bản tóm tắt (lần tóm tắt trước lỗi): thử lại sau khi trả trang.
  if (session.state === "closed" && !session.summary) after(() => summarizeConsult(id));

  return (
    <>
      <DashTopbar title={`💬 ${session.title ?? "Phiên tư vấn"}`}>
        <Link href="/tai-khoan/tu-van" className="btn-ghost" style={{ padding: "9px 18px", fontSize: 13 }}>
          ← Danh sách
        </Link>
      </DashTopbar>
      <p className="mb-4 text-[12.5px] text-muted">
        {fmt(session.started_at ?? session.created_at)} · {session.questions_used}/{session.max_questions} câu hỏi
      </p>

      {session.summary && (
        <div className="cs-sum" style={{ margin: "0 0 16px" }}>
          <b>📝 Tóm tắt phiên tư vấn</b>
          {session.summary}
        </div>
      )}
      <div className="cs-box" style={{ padding: 18 }}>
        {messages.length ? <ConsultTranscript messages={messages} /> : <p className="text-[13px] text-muted">Phiên này chưa có nội dung trao đổi.</p>}
      </div>
      {(session.state === "active" || session.state === "ready") && (
        <p className="mt-4 text-[13px]">
          Phiên này vẫn còn hiệu lực.{" "}
          <Link href="/dat-lich?tu-van=1" className="font-semibold text-ora underline">
            Mở hộp thoại để tiếp tục →
          </Link>
        </p>
      )}
    </>
  );
}
