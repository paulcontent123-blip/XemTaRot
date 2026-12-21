import "server-only";
import { cache } from "react";
import { db, unwrap } from "@/lib/supabase/server";
import type { ReaderOptions, Spread, Suit, Topic } from "@/lib/tarot/types";

export const getSuits = cache(async (): Promise<Suit[]> => {
  const rows = unwrap(await db().from("suits").select("*").order("sort_order"), "bảng suits");
  return rows.map((r) => ({ key: r.key, nameEn: r.name_en, nameVi: r.name_vi, element: r.element, theme: r.theme }));
});

export const getTopics = cache(async (): Promise<Topic[]> => {
  const rows = unwrap(await db().from("topics").select("*").order("sort_order"), "bảng topics");
  return rows.map((r) => ({
    key: r.key,
    slug: r.slug,
    name: r.name,
    fullName: r.full_name || r.name,
    isPremium: r.is_premium,
    icon: r.icon,
    shortDescription: r.short_description,
    h1: r.h1,
    metaTitle: r.meta_title,
    metaDescription: r.meta_description,
    intro: r.intro,
    advice: r.advice,
    defaultSpreadSlug: r.default_spread_slug,
    isDefault: r.is_default,
  }));
});

export async function getTopicBySlug(slug: string) {
  return (await getTopics()).find((t) => t.slug === slug) ?? null;
}

export async function getDefaultTopic() {
  const topics = await getTopics();
  return topics.find((t) => t.isDefault) ?? topics[0];
}

export const getSpreads = cache(async (): Promise<Spread[]> => {
  const rows = unwrap(
    await db().from("spreads").select("*, spread_positions(*)").order("sort_order"),
    "bảng spreads",
  );
  return rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    h1: r.h1,
    metaDescription: r.meta_description,
    description: r.description,
    layout: r.layout as Spread["layout"],
    gridCols: r.grid_cols,
    gridRows: r.grid_rows,
    isDefault: r.is_default,
    menuLabel: r.menu_label,
    isPremium: r.is_premium,
    positions: r.spread_positions
      .toSorted((a, b) => a.position_no - b.position_no)
      .map((p) => ({ no: p.position_no, name: p.name, meaning: p.meaning, col: p.grid_col, row: p.grid_row, crossing: p.crossing })),
  }));
});

export async function getSpreadBySlug(slug: string) {
  return (await getSpreads()).find((s) => s.slug === slug) ?? null;
}

/** Danh sách rút gọn truyền xuống công cụ rút bài (client component). */
export async function getReaderOptions(): Promise<ReaderOptions> {
  const [topics, spreads] = await Promise.all([getTopics(), getSpreads()]);
  return {
    topics: topics.map((t) => ({ slug: t.slug, name: t.name, fullName: t.fullName, icon: t.icon, isPremium: t.isPremium })),
    spreads: spreads.map((s) => ({
      slug: s.slug,
      name: s.name,
      layout: s.layout,
      gridCols: s.gridCols,
      menuLabel: s.menuLabel,
      isPremium: s.isPremium,
      positions: s.positions.map((p) => ({ name: p.name, col: p.col, row: p.row, crossing: p.crossing })),
    })),
  };
}

export async function getDefaultSpread() {
  const spreads = await getSpreads();
  return spreads.find((s) => s.isDefault) ?? spreads[0];
}

export type Announcement = { id: string; text: string; href: string | null };

/** Dòng chữ chạy dưới thanh menu (bảng announcements, chỉ lấy dòng is_active). */
export const getAnnouncements = cache(async (): Promise<Announcement[]> => {
  return unwrap(
    await db().from("announcements").select("id, text, href").order("sort_order"),
    "bảng announcements",
  );
});
