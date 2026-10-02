import "server-only";
import { getSessionToken } from "@/lib/auth";
import { db } from "@/lib/supabase/server";

export type AdminReader = {
  slug: string;
  sort_order: number;
  icon: string;
  name: string;
  experience_label: string;
  specialties: string[];
  energy: string | null;
  tagline: string | null;
  rating: number;
  base_rating: number;
  base_count: number;
  stars: number;
  review_count: number;
  is_active: boolean;
  reviews: string[];
  booking_count: number;
};

export async function listAdminReaders(): Promise<AdminReader[]> {
  const { data, error } = await db().rpc("admin_reader_list", { p_token: (await getSessionToken()) ?? "" });
  if (error) throw new Error(`Không đọc được danh sách Reader: ${error.message}`);
  return data as unknown as AdminReader[];
}

/** "Luna Nguyễn" → "luna-nguyen" (dùng làm khóa và đường dẫn). */
export function slugify(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
