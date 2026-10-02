# XemTarot.com.vn

Web Tarot phục vụ SEO: bói bài theo chủ đề, trải bài, tra cứu ý nghĩa 78 lá, blog.
Stack: **Next.js 16 (App Router) + Supabase + Tailwind CSS 4**.

> `document/` là tài liệu được bàn giao (spec, script cũ, file HTML giao diện tham khảo) — không phải code chạy thật.

## Chạy local

```bash
npm install
cp .env.example .env         # điền SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY
npm run dev                  # http://localhost:3000
```

**Toàn bộ dữ liệu (lá bài, bộ bài, chủ đề, kiểu trải bài, lời giải, blog) nằm trong Supabase.** Thiếu biến môi trường Supabase thì web báo lỗi ngay.

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy môi trường dev |
| `npm run build` / `npm start` | Build và chạy bản production |
| `npm run lint` | ESLint |
| `npm run typecheck` | Sinh type cho route rồi kiểm tra TypeScript |

## Cài Supabase

1. Tạo project (nên chọn region Singapore).
2. Project Settings → API → copy URL và **publishable key** (hoặc anon key) vào `.env`.
   **Không** dùng service_role / secret key cho web.
3. Đẩy schema và 78 lá lên bằng Supabase CLI (đã cài sẵn trong devDependencies):

```bash
npm run db:login          # lần đầu: đăng nhập Supabase qua trình duyệt
npm run db:link           # lần đầu: chọn project, nhập mật khẩu database
npm run db:push:seed      # tạo bảng + nạp 78 lá
```

### Quy trình thay đổi database

Mọi thay đổi cấu trúc đều đi qua file migration trong `supabase/migrations/`, **không sửa bảng trực tiếp trên Dashboard**.

| Lệnh | Việc |
|---|---|
| `npm run db:new -- ten_thay_doi` | Tạo file migration mới (rỗng) để viết SQL |
| `npm run db:status` | So sánh migration local và trên server |
| `npm run db:push` | Chạy các migration chưa áp dụng lên server |
| `npm run db:push:seed` | Như trên, kèm chạy `seed.sql` |
| `npm run db:types` | Sinh TypeScript type từ schema trên server |

Không sửa file migration đã push — muốn đổi thì tạo migration mới.

`npm run db:query -- "select ..."` chạy SQL trực tiếp trên database đã link (dùng để xem dữ liệu, cấp quyền…).

## Đăng nhập & phân quyền

**Không dùng Supabase Authentication.** Tài khoản lưu ở bảng `public.users` (migration `custom_users_auth`):

- Mật khẩu mã hóa bcrypt (`pgcrypto`), không lưu mật khẩu gốc.
- Phiên đăng nhập: cookie httpOnly `xt_session` chứa token ngẫu nhiên; bảng `user_sessions` chỉ lưu SHA-256 của token. Phiên hết hạn sau 30 ngày.
- Bảng `users`, `user_sessions`, `login_attempts` bật RLS và **không có policy** → không đọc/ghi trực tiếp được bằng publishable key.
  Web chỉ gọi các hàm: `app_login`, `app_register`, `app_session`, `app_logout`, `admin_lead_count`.
- Sai mật khẩu quá 10 lần / 15 phút → tạm khóa đăng nhập email đó.

| Role | Trang | Ghi chú |
|---|---|---|
| `admin` | `/admin` | Toàn quyền, xem lead |
| `editor` | `/admin` | Nhập nội dung |
| `user` | `/tai-khoan` | Khách hàng. Đăng ký ở `/dang-ky` luôn là `user` |

- Đăng nhập chung tại `/dang-nhap`; xong mỗi role về trang của mình.
- `src/proxy.ts` chỉ kiểm tra có cookie phiên hay không cho `/admin`, `/tai-khoan`.
- **Mọi trang và Server Action cần đăng nhập phải gọi `requireStaff()` / `requireAdmin()` / `requireUser()`** (`src/lib/auth.ts`) — hàm này kiểm tra token với database.
- Mục menu có `soon: true` là chức năng chưa làm.

### Quản lý tài khoản bằng terminal

Tạo tài khoản (mật khẩu được mã hóa ngay trong database):

```bash
npm run db:query -- "insert into public.users (email, password_hash, role, display_name) values ('ten@example.com', public._hash_password('mat-khau'), 'editor', 'Tên hiển thị')"
```

Đổi role / đổi mật khẩu / khóa tài khoản:

```bash
npm run db:query -- "update public.users set role = 'admin' where email = 'ten@example.com'"
npm run db:query -- "update public.users set password_hash = public._hash_password('mat-khau-moi') where email = 'ten@example.com'"
npm run db:query -- "update public.users set is_active = false where email = 'ten@example.com'"
```

Khóa tài khoản sẽ vô hiệu mọi phiên đang mở của tài khoản đó ngay lập tức.

Xem danh sách: `npm run db:query -- "select email, role, is_active, last_login_at from public.users"`

## Cấu trúc

```
src/
  app/                        Route (mỗi thư mục = 1 URL)
    page.tsx                  /
    boi-bai-tarot/            /boi-bai-tarot, /boi-bai-tarot/[chu-de]
    trai-bai/                 /trai-bai, /trai-bai/[kieu]
    y-nghia-la-bai/           /y-nghia-la-bai, /y-nghia-la-bai/[slug]   (78 trang tĩnh)
    blog/                     /blog, /blog/[slug], /blog/danh-muc/[slug]
    ket-qua/[id]/             Kết quả chia sẻ (noindex)
    ai-tarot/, lien-he/
    sitemap.ts, robots.ts
  components/                 Header, footer, breadcrumb (+JSON-LD), công cụ rút bài…
  lib/
    tarot/draw.ts             Xáo bài Fisher–Yates bằng crypto, không rút trùng
    tarot/reading.ts          Ghép lá + vị trí + lời giải, thông điệp tổng hợp
    data/                     Đọc Supabase (cards, reference, posts, readings)
    supabase/                 Client + type sinh từ schema (database.types.ts)
    actions/                  Server Actions: rút bài, chia sẻ, form liên hệ
    seo.ts, site.ts           Metadata dùng chung, cấu hình site
supabase/
  migrations/                 Schema + RLS
  seed.sql                    78 lá cho database mới
```

## Quy tắc SEO đã áp dụng

- Mỗi trang một URL, title, description, canonical, một thẻ `h1`; link nội bộ dùng `<Link href>`.
- Trang lá bài và trang chủ đề được build sẵn thành HTML tĩnh.
- Trang lá bài **chưa có lời giải trong `card_meanings` sẽ tự noindex và không vào sitemap**, tránh nội dung mỏng.
  Viết xong nội dung → trang tự được index.
- `/ket-qua/[id]` luôn noindex.
- `robots.txt` chặn toàn bộ ở môi trường không phải production (preview / staging trên Vercel).
- JSON-LD: `WebSite`, `BreadcrumbList`, `Article` (blog), `FAQPage` (trang lá bài có nội dung).

## Việc còn lại

- [ ] Viết nội dung `card_meanings` cho 78 lá (và `summary` cho từng lá).
- [ ] Ảnh lá bài (`cards.image_url`) — Rider-Waite bản gốc 1909 hoặc thiết kế riêng.
- [ ] Nội dung dài cho các trang chủ đề `/boi-bai-tarot/[chu-de]`.
- [ ] Ảnh Open Graph (`opengraph-image.tsx`) cho trang lá bài và kết quả chia sẻ.
- [ ] AI Tarot: Route Handler gọi Claude API, giới hạn lượt hỏi phía server.
- [ ] Chốt có dùng lá ngược hay không (`TAROT_ENABLE_REVERSED`).
