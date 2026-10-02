import type { NextConfig } from "next";

// Cho phép next/image tải ảnh từ Cloudinary (ảnh lá bài, ảnh bìa blog): chỉ đúng tài khoản của mình.
const cloudName = process.env.CLOUDINARY_CLOUD_NAME;

const nextConfig: NextConfig = {
  // Trang đăng nhập cũ của admin đã gộp vào trang đăng nhập chung.
  async redirects() {
    return [{ source: "/admin/login", destination: "/dang-nhap", permanent: false }];
  },
  images: {
    remotePatterns: cloudName ? [{ protocol: "https", hostname: "res.cloudinary.com", pathname: `/${cloudName}/image/upload/**` }] : [],
  },
};

export default nextConfig;
