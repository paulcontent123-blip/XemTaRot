// Kiểu dữ liệu nghiệp vụ, dùng chung cho server và client (không import code server).

export type Suit = {
  key: string;
  nameEn: string;
  nameVi: string;
  element: string;
  theme: string;
};

export type TarotCard = {
  slug: string;
  sortOrder: number;
  arcana: "major" | "minor";
  suit: Suit | null;
  /** Major: 0–21. Minor: 1 (Ace) – 14 (King). */
  number: number;
  nameEn: string;
  nameVi: string;
  keywordsUpright: string[];
  keywordsReversed: string[];
  imageUrl: string | null;
  summary: string | null;
};

export type Topic = {
  /** Dùng trong DB (card_meanings.topic) */
  key: string;
  /** Dùng trong URL: /boi-bai-tarot/[slug] */
  slug: string;
  name: string;
  /** Tên đầy đủ trên thẻ chủ đề trang chủ: "Tình Yêu & Hôn Nhân" */
  fullName: string;
  /** Chủ đề VIP (huy hiệu VIP trên thẻ). Chưa giới hạn quyền truy cập. */
  isPremium: boolean;
  icon: string;
  /** Mô tả ngắn cho thẻ chủ đề / menu */
  shortDescription: string;
  h1: string;
  metaTitle: string;
  metaDescription: string;
  intro: string;
  advice: string;
  defaultSpreadSlug: string;
  isDefault: boolean;
};

export type SpreadPosition = {
  no: number;
  name: string;
  meaning: string;
  /** Vị trí trên lưới (chỉ dùng cho layout "grid"), bắt đầu từ 1. */
  col: number | null;
  row: number | null;
  /** Lá nằm ngang, đè lên lá khác (lá "Thách thức" của Celtic Cross). */
  crossing: boolean;
};

export type Spread = {
  slug: string;
  name: string;
  h1: string;
  metaDescription: string;
  description: string;
  layout: "row" | "grid";
  gridCols: number | null;
  gridRows: number | null;
  isDefault: boolean;
  /** Nhãn nút trên trang Xem Bài Free: "3 lá — Quá khứ / Hiện tại / Tương lai" */
  menuLabel: string;
  /** Kiểu trải nâng cao (hiện ổ khóa 🔒). Chưa giới hạn quyền truy cập. */
  isPremium: boolean;
  positions: SpreadPosition[];
};

/** Bản rút gọn gửi xuống client (công cụ rút bài). */
export type TopicOption = { slug: string; name: string; fullName: string; icon: string; isPremium: boolean };
export type SpreadOption = Pick<Spread, "slug" | "name" | "layout" | "gridCols" | "menuLabel" | "isPremium"> & {
  positions: Pick<SpreadPosition, "name" | "col" | "row" | "crossing">[];
};
export type ReaderOptions = { topics: TopicOption[]; spreads: SpreadOption[] };
