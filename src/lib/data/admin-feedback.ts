import "server-only";
import { cache } from "react";
import { getSessionToken } from "@/lib/auth";
import { db } from "@/lib/supabase/server";

export type AdminFeedback = {
  id: string;
  category: string;
  content: string;
  status: "new" | "processing" | "resolved";
  admin_reply: string | null;
  created_at: string;
  user_name: string | null;
  user_email: string;
  booking_id: string | null;
  session_date: string | null;
  session_time: string | null;
  phone: string | null;
  reader_name: string | null;
};

export type AdminFeedbackList = { counts: { all: number; new: number; processing: number; resolved: number }; rows: AdminFeedback[] };

export async function listAdminFeedback(status: string | null, limit = 100, offset = 0): Promise<AdminFeedbackList> {
  const { data, error } = await db().rpc("admin_feedback_list", {
    p_token: (await getSessionToken()) ?? "",
    p_status: (status ?? null) as unknown as string,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw new Error(`Không đọc được phản hồi: ${error.message}`);
  return data as unknown as AdminFeedbackList;
}

/** Số mục cần xử lý: phản hồi mới + đánh giá chờ xem xét (hiện ở menu, tổng quan và thanh chuyển tab). Lỗi thì trả 0, không làm hỏng trang. */
export const getModerationCounts = cache(async (): Promise<{ feedbackNew: number; ratingReview: number }> => {
  const token = (await getSessionToken()) ?? "";
  const [fb, rt] = await Promise.all([
    db().rpc("admin_feedback_list", { p_token: token, p_status: null as unknown as string, p_limit: 1, p_offset: 0 }),
    db().rpc("admin_rating_list", { p_token: token, p_limit: 1, p_offset: 0 }),
  ]);
  const feedbackNew = (fb.data as unknown as AdminFeedbackList | null)?.counts.new ?? 0;
  const ratingReview = (rt.data as unknown as { review: number } | null)?.review ?? 0;
  return { feedbackNew, ratingReview };
});
