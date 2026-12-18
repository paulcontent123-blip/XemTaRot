import type { NextConfig } from "next";

// Cho phép next/image tải ảnh từ Cloudinary (ảnh lá bài, ảnh bìa blog): chỉ đúng tài khoản của mình.
const cloudName = process.env.CLOUDINARY_CLOUD_NAME;

const nextConfig: NextConfig = {
  // Vietnix (cPanel Node.js, app.js -> server.js) chạy bản standalone: build với NEXT_OUTPUT=standalone. Vercel và dev không bị ảnh hưởng.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  // Trang đăng nhập cũ của admin đã gộp vào trang đăng nhập chung.
  async redirects() {
    return [{ source: "/admin/login", destination: "/dang-nhap", permanent: false }];
  },
  // Báo cho dashboard SEO (vea-seo) biết web đã cài gói nhận sửa đổi: nút "Kiểm tra cài đặt" đọc header này (thay đổi 014).
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "x-seo-crm", value: "1" }] }];
  },
  images: {
    remotePatterns: cloudName ? [{ protocol: "https", hostname: "res.cloudinary.com", pathname: `/${cloudName}/image/upload/**` }] : [],
  },
};

export default nextConfig;
