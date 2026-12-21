import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import Script from "next/script";
import GoogleAnalytics from "@/components/GoogleAnalytics";
import { SITE } from "@/lib/site";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "vietnamese"] });
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin", "vietnamese"] });

// Mọi trang đọc dữ liệu từ Supabase: dựng tĩnh và làm mới tối đa mỗi giờ (trang nào cần nhanh hơn thì đặt revalidate nhỏ hơn).
export const revalidate = 3600;

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} — Bói bài Tarot online miễn phí`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  openGraph: { siteName: SITE.name, locale: SITE.locale, type: "website" },
  // Google Search Console (xác minh bằng thẻ meta): điền NEXT_PUBLIC_GSC_VERIFICATION; bỏ trống = không xuất thẻ.
  verification: process.env.NEXT_PUBLIC_GSC_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GSC_VERIFICATION } : undefined,
};

// Áp dụng giao diện sáng/tối đã lưu TRƯỚC khi trang hiển thị (tránh nháy màu). Mặc định: sáng như thiết kế gốc.
const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");if(t==="dark"||t==="light")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      data-theme="light"
      // globals.css có scroll-behavior: smooth → báo Next.js tạm tắt khi chuyển trang (tránh trang trượt từ từ lên đầu).
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${playfair.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Chạy ngay khi trình duyệt đọc <head>, trước khi vẽ trang (next/script beforeInteractive chạy muộn hơn → nháy màu). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col">
        {children}
        {process.env.NEXT_PUBLIC_GA_ID && <GoogleAnalytics id={process.env.NEXT_PUBLIC_GA_ID} />}
        {/* Plausible Analytics (TechSpec): bật bằng NEXT_PUBLIC_PLAUSIBLE_DOMAIN; không đo khu vực quản trị/tài khoản/thanh toán. */}
        {process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN && (
          <Script
            defer
            strategy="afterInteractive"
            src="https://plausible.io/js/script.exclusions.js"
            data-domain={process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN}
            data-exclude="/admin/*, /tai-khoan/*, /thanh-toan/*, /thiep/*, /dang-nhap, /dang-ky"
          />
        )}
      </body>
    </html>
  );
}
