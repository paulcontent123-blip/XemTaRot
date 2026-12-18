import type { Metadata } from "next";
import { pageMetadata, type PageMetaInput } from "./seo";
import { SITE } from "./site";

// Nhận sửa đổi SEO từ dashboard vea-seo (thay đổi 014). Khi dựng trang, web hỏi dashboard xem trang này có sửa đổi
// nào đang áp dụng không (canonical, mở cho Google lập chỉ mục, thẻ chia sẻ, tiêu đề, mô tả).
//
// Nguyên tắc: dashboard lỗi, chậm hoặc chưa cấu hình thì web chạy y như cũ. Không bao giờ để lỗi từ đây làm hỏng trang.
// Cần 2 biến môi trường (thiếu 1 trong 2 là tắt hẳn tính năng):
//   SEO_CRM_URL  - địa chỉ dashboard, ví dụ https://seo-veagroup.vercel.app
//   SEO_SITE_KEY - khóa riêng của web này, lấy từ dashboard (npm run seo:site-key xemtarot.com.vn)
//
// Trang của web được dựng sẵn (ISR). Không đọc header/cookie ở đây để trang vẫn là HTML tĩnh; sửa đổi có hiệu lực khi
// trang được dựng lại: ngay lập tức nếu dashboard gọi /api/seo-crm/revalidate, chậm nhất sau SEO_CACHE_SECONDS.

export type SeoOverride = {
  title?: string;
  description?: string;
  canonical?: "self";
  robots?: "index";
  share?: "auto";
};

export const SEO_CACHE_SECONDS = 300;
export const seoTag = (path: string) => `seo-crm:${path}`;
export const PATH_OK = /^\/[A-Za-z0-9/._~%-]{0,200}$/;

// Cầu dao: dashboard hỏng hoặc treo một lần thì nghỉ 30 giây, không để mỗi trang phải chờ thêm.
let downUntil = 0;

const text = (v: unknown, max: number) =>
  typeof v === "string" && v.length > 0 && v.length <= max && !/[<>]/.test(v) ? v : undefined;

/** Lấy sửa đổi của một trang. Lỗi gì cũng trả {} (web chạy như cũ). */
export async function getSeoOverride(path: string): Promise<SeoOverride> {
  const base = process.env.SEO_CRM_URL;
  const key = process.env.SEO_SITE_KEY;
  if (Date.now() < downUntil) return {};
  if (!base || !key || !PATH_OK.test(path) || path.includes("..")) return {};
  try {
    const res = await fetch(`${base.replace(/\/$/, "")}/api/public/seo?path=${encodeURIComponent(path)}`, {
      headers: { "x-seo-site": SITE.domain, "x-seo-key": key },
      next: { revalidate: SEO_CACHE_SECONDS, tags: [seoTag(path)] },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) {
      downUntil = Date.now() + 30_000;
      return {};
    }
    const raw = (await res.json()) as Record<string, unknown>;
    // Không tin tuyệt đối dashboard: chỉ nhận đúng các giá trị mở cho Google.
    return {
      title: text(raw.title, 70),
      description: text(raw.description, 170),
      canonical: raw.canonical === "self" ? "self" : undefined,
      robots: raw.robots === "index" ? "index" : undefined,
      share: raw.share === "auto" ? "auto" : undefined,
    };
  } catch {
    downUntil = Date.now() + 30_000;
    return {};
  }
}

const plainTitle = (t: Metadata["title"]): string | undefined =>
  typeof t === "string" ? t : t && typeof t === "object" && "absolute" in t ? t.absolute : undefined;

/** Gắn sửa đổi vào metadata của trang. Không có sửa đổi thì trả nguyên metadata. */
export function applySeo(meta: Metadata, o: SeoOverride, path: string): Metadata {
  if (!o.title && !o.description && !o.canonical && !o.robots && !o.share) return meta;
  const out: Metadata = { ...meta };
  if (o.title) out.title = { absolute: o.title };
  if (o.description) out.description = o.description;
  if (o.canonical) out.alternates = { ...meta.alternates, canonical: path };
  // Chỉ mở: bỏ noindex và nosnippet, không bao giờ thêm chặn.
  if (o.robots) out.robots = { index: true, follow: true };
  if (o.share) {
    out.openGraph = {
      ...meta.openGraph,
      title: o.title ?? plainTitle(meta.title),
      description: o.description ?? (typeof meta.description === "string" ? meta.description : undefined),
      url: path,
      siteName: SITE.name,
      locale: SITE.locale,
      type: "website",
      // Trang chưa có ảnh chia sẻ thì dùng biểu tượng web (có sẵn ở /favicon.ico) để mạng xã hội không để trống.
      images: meta.openGraph?.images ?? [`${SITE.url}/favicon.ico`],
    };
  }
  return out;
}

/** Như pageMetadata() nhưng có gắn sửa đổi từ dashboard. Dùng trong generateMetadata của trang công khai. */
export async function seoPage(input: PageMetaInput): Promise<Metadata> {
  return applySeo(pageMetadata(input), await getSeoOverride(input.path), input.path);
}
