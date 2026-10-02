import "server-only";
import { cache } from "react";
import { db, unwrap } from "@/lib/supabase/server";

export type Reader = {
  slug: string;
  icon: string;
  name: string;
  experienceLabel: string;
  specialties: string[];
  energy: string | null;
  tagline: string | null;
  rating: number;
  stars: number;
  reviewCount: number;
  reviews: string[];
  /** Đánh giá thật của khách (mới nhất trước), kèm số sao. */
  userReviews: { stars: number; comment: string | null; author: string }[];
};

export const getReaders = cache(async (): Promise<Reader[]> => {
  const ratings = await db().rpc("app_reader_ratings", { p_limit: 5 });
  const byReader = (ratings.data ?? {}) as unknown as Record<string, { stars: number; comment: string | null; author: string }[]>;
  const rows = unwrap(
    await db().from("readers").select("*, reader_reviews(content, sort_order)").order("sort_order"),
    "bảng readers",
  );
  return rows.map((r) => ({
    slug: r.slug,
    icon: r.icon,
    name: r.name,
    experienceLabel: r.experience_label,
    specialties: r.specialties,
    energy: r.energy,
    tagline: r.tagline,
    rating: Number(r.rating),
    stars: r.stars,
    reviewCount: r.review_count,
    reviews: r.reader_reviews.toSorted((a, b) => a.sort_order - b.sort_order).map((v) => v.content),
    userReviews: byReader[r.slug] ?? [],
  }));
});

export type Testimonial = { id: string; stars: number; content: string; author: string; topicLabel: string | null };

export const getTestimonials = cache(async (): Promise<Testimonial[]> => {
  const rows = unwrap(await db().from("testimonials").select("*").order("sort_order"), "bảng testimonials");
  return rows.map((r) => ({ id: r.id, stars: r.stars, content: r.content, author: r.author, topicLabel: r.topic_label }));
});

export type GiftPackage = { id: string; slug: string; price: number; icon: string; name: string; description: string; priceLabel: string; ribbon: string | null };

export const getGiftPackages = cache(async (): Promise<GiftPackage[]> => {
  const rows = unwrap(await db().from("gift_packages").select("*").order("sort_order"), "bảng gift_packages");
  return rows.map((r) => ({ id: r.id, slug: r.slug, price: r.price, icon: r.icon, name: r.name, description: r.description, priceLabel: r.price_label, ribbon: r.ribbon }));
});

export type Partner = { id: string; label: string; url: string | null };

export const getPartners = cache(async (): Promise<Partner[]> => {
  return unwrap(await db().from("partners").select("id, label, url").order("sort_order"), "bảng partners");
});

/** "★★★★☆" từ số sao. */
export function starString(n: number) {
  return "★".repeat(Math.max(0, Math.min(5, n))) + "☆".repeat(5 - Math.max(0, Math.min(5, n)));
}

export type Plan = {
  slug: string;
  name: string;
  price: number;
  originalPrice: number | null;
  period: string | null;
  /** null = không giới hạn */
  aiDailyLimit: number | null;
  features: string[];
  isDefault: boolean;
};

export const getPlans = cache(async (): Promise<Plan[]> => {
  const rows = unwrap(await db().from("plans").select("*").order("sort_order"), "bảng plans");
  return rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    price: r.price,
    originalPrice: r.original_price,
    period: r.period,
    aiDailyLimit: r.ai_daily_limit,
    features: r.features,
    isDefault: r.is_default,
  }));
});

export const getSiteSettings = cache(async (): Promise<Record<string, string>> => {
  const rows = unwrap(await db().from("site_settings").select("key, value"), "bảng site_settings");
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
});

export type HomeStats = {
  cardCount: number;
  readerCount: number;
  /** Trung bình rating Reader, có trọng số theo số lượt đánh giá. null khi chưa có Reader. */
  avgRating: number | null;
  /** Tổng số lượt rút bài thật (mỗi lần người dùng đã đăng nhập rút bài = 1 lượt, lưu trong bảng readings). */
  totalDraws: number;
  /** Gói mặc định (Free) — hạn mức AI miễn phí/ngày */
  freePlan: Plan | null;
  /** Gói AI trả phí rẻ nhất theo tháng — giá "Từ …/tháng" */
  aiPlan: Plan | null;
};

/** Các con số hiển thị ở trang chủ, tính từ database. */
export const getHomeStats = cache(async (): Promise<HomeStats> => {
  const [cards, readers, plans, draws] = await Promise.all([
    db().from("cards").select("slug", { count: "exact", head: true }),
    getReaders(),
    getPlans(),
    // Kết quả chia sẻ (không gắn tài khoản) không tính: chỉ đếm các lượt rút của người dùng.
    db().from("readings").select("id", { count: "exact", head: true }).not("user_id", "is", null),
  ]);
  if (cards.error) throw new Error(`Không đếm được bảng cards: ${cards.error.message}`);
  if (draws.error) throw new Error(`Không đếm được lượt rút bài: ${draws.error.message}`);

  const totalReviews = readers.reduce((s, r) => s + r.reviewCount, 0);
  const avgRating =
    readers.length === 0
      ? null
      : totalReviews > 0
        ? readers.reduce((s, r) => s + r.rating * r.reviewCount, 0) / totalReviews
        : readers.reduce((s, r) => s + r.rating, 0) / readers.length;

  const aiPlan =
    plans.filter((p) => p.period === "month" && p.price > 0 && p.aiDailyLimit === null).sort((a, b) => a.price - b.price)[0] ?? null;

  return {
    cardCount: cards.count ?? 0,
    readerCount: readers.length,
    avgRating,
    totalDraws: draws.count ?? 0,
    freePlan: plans.find((p) => p.isDefault) ?? null,
    aiPlan,
  };
});
