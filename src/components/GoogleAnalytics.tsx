"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";

// Khu vực không đo (giống cấu hình Plausible ở layout).
const EXCLUDED = ["/admin", "/tai-khoan", "/thanh-toan", "/thiep", "/dang-nhap", "/dang-ky"];

// Google Analytics 4: bật bằng NEXT_PUBLIC_GA_ID (dạng G-XXXXXXXXXX). Bỏ trống = tắt.
// GA4 tự ghi nhận chuyển trang (history change) nên không cần gửi page_view thủ công.
export default function GoogleAnalytics({ id }: { id: string }) {
  const pathname = usePathname() ?? "";
  if (EXCLUDED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;

  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" />
      <Script id="ga4-init" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${id}');`}
      </Script>
    </>
  );
}
