import "server-only";
import { getSessionToken } from "@/lib/auth";
import { db } from "@/lib/supabase/server";

export type AdminRating = {
  id: string;
  stars: number;
  comment: string | null;
  author: string;
  is_visible: boolean;
  reader_no_show: boolean;
  needs_review: boolean;
  created_at: string;
  reader_name: string;
  session_date: string;
  session_time: string;
};

export async function listAdminRatings(limit = 50, offset = 0): Promise<{ total: number; review: number; rows: AdminRating[] }> {
  const { data, error } = await db().rpc("admin_rating_list", { p_token: (await getSessionToken()) ?? "", p_limit: limit, p_offset: offset });
  if (error) throw new Error(`Không đọc được đánh giá: ${error.message}`);
  return data as unknown as { total: number; review: number; rows: AdminRating[] };
}
