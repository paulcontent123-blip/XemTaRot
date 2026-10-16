/** Dùng chung cho server + client: kiểu dữ liệu của chức năng tư vấn câu hỏi tổng hợp. */

export type ConsultConfig = { price: number; minutes: number; max_questions: number; /** false = đang miễn thanh toán (chế độ thử nghiệm) */ payment_required: boolean };

/** awaiting_payment: chờ thanh toán · ready: đã trả, chưa bắt đầu · active: đang chạy · closed: đã kết thúc. */
export type ConsultState = "awaiting_payment" | "ready" | "active" | "closed";

export const CONSULT_STATE_LABEL: Record<ConsultState, string> = {
  awaiting_payment: "Chờ thanh toán",
  ready: "Sẵn sàng bắt đầu",
  active: "Đang diễn ra",
  closed: "Đã kết thúc",
};

export type ConsultCard = { slug: string; position: string; reversed: boolean; nameEn: string; nameVi: string; symbol: string };

export type ConsultSession = {
  id: string;
  state: ConsultState;
  title: string | null;
  topic: string | null;
  created_at: string;
  started_at: string | null;
  ends_at: string | null;
  questions_used: number;
  max_questions: number;
  max_minutes: number;
  summary: string | null;
  payment_code: string | null;
  /** giờ máy chủ lúc trả dữ liệu — để đếm ngược không phụ thuộc đồng hồ máy khách */
  now: string;
};

export type ConsultMessageKind = "text" | "intake" | "cards" | "reading" | "answer" | "notice";

export type ConsultMessage = {
  id: number;
  role: "user" | "reader";
  kind: ConsultMessageKind;
  content: string;
  cards: ConsultCard[] | null;
  created_at: string;
};

export type ConsultDetail = { session: ConsultSession; messages: ConsultMessage[] };

/** Lời chào đầu phiên (ghi vào cuộc trò chuyện khi khách bấm bắt đầu). */
export const CONSULT_GREETING =
  "Chào bạn, mình là Reader của XemTarot 🌙 Phiên tư vấn của bạn bắt đầu rồi nhé. Bạn cứ chia sẻ điều đang trăn trở — mình sẽ hỏi thêm vài điều để hiểu đúng tình huống, sau đó mới rút bài và luận giải cho riêng bạn.\n\nBạn muốn được tư vấn về điều gì hôm nay?";

export const CONSULT_PATH = "/dat-lich";
