import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  // Môi trường chưa phải production (preview, staging) thì chặn toàn bộ để tránh bị index trùng lặp.
  const isProduction = process.env.VERCEL_ENV ? process.env.VERCEL_ENV === "production" : process.env.NODE_ENV === "production";
  if (!isProduction) return { rules: { userAgent: "*", disallow: "/" } };

  return {
    // Không disallow /ket-qua/: Google phải crawl được thì mới đọc được thẻ noindex của các trang đó.
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/tai-khoan", "/dang-nhap", "/dang-ky", "/quen-mat-khau"] },
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
