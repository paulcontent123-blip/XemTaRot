# XemTarot.com.vn — Technical Specification
**Product:** Nền tảng Tarot online — AI + Reader 1-1  
**Owner:** Paul — CEO VEA Media / VEA Group  
**Version:** 1.0 | **Date:** Sep 2026  
**Status:** Prototype complete → Ready for production

---

## 1. PRODUCT OVERVIEW

| Item | Detail |
|------|--------|
| Domain | xemtarot.com.vn |
| Loại sản phẩm | Tarot SaaS — AI chat + marketplace Reader 1-1 |
| Target user | Nữ 20-35 tuổi quan tâm tâm linh / healing / định hướng |
| Revenue model | AI subscription · Reader sessions · Gift sets · Affiliate Reader · B2B Events |
| MVP file | xemtarot_v2.html (single-file SPA, ~179KB) |
| Tông màu | Deep purple / Amber gold / Dark (#0D0517) |

---

## 2. TECH STACK

| Layer | Technology | Notes |
|-------|-----------|-------|
| Frontend | Vanilla HTML5 / CSS3 / JS (ES5) | Single-file SPA, dark theme |
| Fonts | Playfair Display + Inter (Google Fonts) | Huyền bí + legible |
| AI Engine | Anthropic Claude (claude-sonnet-4-6) | AI Tarot chat responses |
| TTS (optional) | ElevenLabs / Web Speech API | Reader voice simulation |
| Hosting | Vercel (static + serverless) | API routes cho AI |
| DNS/CDN | Cloudflare | SSL, DDoS, cache |
| Database | Supabase (PostgreSQL) | Users, bookings, readings |
| Auth | Supabase Auth | Email/pass + Zalo OAuth (future) |
| Payment | VietQR + Momo | 49k/99k-350k/1.5tr |
| Zalo OA | Zalo OpenAPI | Booking confirm notifications |
| PDF Export | Browser Print API (window.print) | Nhật ký Năng lượng |
| Analytics | Plausible.io | — |

---

## 3. PAGES & FEATURES

### 3.1 Public Pages
| Page | Key Features |
|------|-------------|
| Home | Hero dark + Breath UX → card arc → flip animation · Reader grid · Testimonials · Partnership hub preview |
| Xem Bài Free | Spread selector (1/3/5 lá + Celtic Cross 10 lá) · Dynamic button ("Rút 1 lá ngay" thay đổi theo chọn) · Card slot frames tự sinh · Draw từ POOL 78 lá · Kết quả real + thông điệp · PDF export sang trọng |
| AI Tarot 24/7 | Chat UI · Quick chips ẩn sau khi gửi Q · 3 lá ảo trong bubble chat · 1 free/day gate · Auto-popup upgrade 49k/tháng |
| Đặt Lịch Reader | Pricing cards 4 tiers · Reader grid · **Time-slot Calendar** (7 ngày × 12 slots) · Slot lock sau confirm · Booking confirm → Zalo |
| Quà Tặng | 3 gift tiers (199k / 350k / 499k) · E-voucher delivery Zalo/Email |
| Hợp Tác | **Advisory Council** (3 Reader kỳ cựu + stats sát hạch) · 4 Partnership hub cards · Banner slot |
| Blog | Articles về Tarot / chiêm tinh / healing |
| Liên Hệ | Form liên hệ |

### 3.2 Advisory Council (Trust Builder)
- Luna Nguyễn — 8 năm · Certified Master Reader · Trưởng ban Sát hạch
- Stella Trần — 6 năm · Certified Healing Reader · Phó ban Chuyên môn
- Mystara — 5 năm · Certified Astro Reader · Giám khảo Năng lượng
- Stats: **3 vòng** sát hạch · **48+ Reader** chứng nhận · **100%** có chứng chỉ XemTarot Academy

### 3.3 PDF Nhật Ký Năng Lượng
- Nền gradient đen-tím huyền bí
- Font Playfair Display vàng kim (#F0C020)
- 80 ngôi sao nhấp nháy (JS-generated)
- User info box (ngày / spread type / số lá)
- Grid lá bài: icon + tên EN (Playfair) + tên VI + lời luận giải
- Thông điệp tổng hợp box viền vàng
- Inspirational quote
- Footer: VEA Media + bản quyền
- Trigger: `window.print()` → save as PDF

### 3.4 Admin Dashboard (Sidebar)
**Login:** admin@xemtarot.com.vn / Admin@2025

| Tab | Content |
|-----|---------|
| Tổng quan | 4 stats + Lead mới + Lịch hôm nay |
| Lead & Booking | Bảng đầy đủ + nút liên hệ |
| **Thanh toán** | 4 stats (doanh thu / AI subs / VIP / Test) + Bảng giao dịch |
| Quản lý Reader | Stats + Grid Reader + Xem lịch |
| Blog CMS | Bảng bài + Tạo mới |
| Affiliate | 4 stats + Top Reader links |
| Cài đặt | Email OA / Zalo / Cổng TT / AI Model |

### 3.5 User Dashboard (Sidebar)
**Login:** user@xemtarot.com.vn / User@2025

| Tab | Content |
|-----|---------|
| Tổng quan | 3 stats + Banner upsell 49k + Activity feed |
| Lịch sử xem bài | Bảng: ngày / loại / chủ đề / lá bài + Xuất PDF |
| Lịch đã đặt | Buổi đã đặt Reader + Đặt mới |
| **Gói & Thanh toán** | 3 plan cards: Free / AI Premium 49k / VIP Reader 199k |

---

## 4. DATA MODELS

```sql
-- Supabase PostgreSQL

CREATE TABLE readings (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid REFERENCES auth.users,
  spread_type  text,                     -- 1-la | 3-la | 5-la | celtic
  cards        jsonb,                    -- [{name, vi, ico, position, meaning}]
  question     text,
  interpretation text,
  is_ai        bool DEFAULT false,
  reader_id    uuid,
  created_at   timestamptz DEFAULT now()
);

CREATE TABLE readers (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  specialty    text[],
  cert         text,
  bio          text,
  price        int,                      -- VND per session
  rating       numeric DEFAULT 5.0,
  review_count int DEFAULT 0,
  affiliate_link text,
  revenue_share numeric DEFAULT 0.70,   -- Reader nhận 70%
  available    bool DEFAULT true,
  created_at   timestamptz DEFAULT now()
);

CREATE TABLE booked_slots (
  reader_id    uuid REFERENCES readers(id),
  slot_date    date NOT NULL,
  slot_time    text NOT NULL,            -- "20:30"
  user_id      uuid REFERENCES auth.users,
  booking_id   uuid,
  PRIMARY KEY (reader_id, slot_date, slot_time)
);

CREATE TABLE bookings (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid REFERENCES auth.users,
  reader_id    uuid REFERENCES readers(id),
  plan         text,                     -- co-ban | tieu-chuan | healing | vip-nam
  amount       int,
  session_date date,
  session_time text,
  zalo_phone   text,
  notes        text,
  status       text DEFAULT 'pending',   -- pending | confirmed | done | cancelled
  created_at   timestamptz DEFAULT now()
);

CREATE TABLE ai_usage (
  user_id      uuid REFERENCES auth.users,
  usage_date   date NOT NULL,
  count        int DEFAULT 0,
  plan         text DEFAULT 'free',      -- free | premium
  PRIMARY KEY (user_id, usage_date)
);

CREATE TABLE gifts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_name  text,
  sender_phone text,
  recipient_zalo text,
  recipient_email text,
  tier         text,                     -- co-ban | healing | vip
  amount       int,
  message      text,
  voucher_code text UNIQUE,
  status       text DEFAULT 'pending',   -- pending | sent | redeemed
  created_at   timestamptz DEFAULT now()
);

CREATE TABLE payments (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid REFERENCES auth.users,
  type         text,                     -- ai-premium | reader-session | gift
  plan         text,
  amount       int,
  method       text,                     -- vietqr | momo | ck
  reference    text,
  status       text DEFAULT 'pending',
  created_at   timestamptz DEFAULT now()
);

-- RLS
ALTER TABLE readings     ENABLE ROW LEVEL SECURITY;
ALTER TABLE booked_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings     ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_usage     ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments     ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own" ON readings     FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "own" ON bookings     FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "own" ON ai_usage     FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "own" ON payments     FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "public read" ON readers FOR SELECT USING (true);
```

---

## 5. ENV VARIABLES

```env
# AI
ANTHROPIC_API_KEY=sk-ant-api03-xxx

# Supabase
SUPABASE_URL=https://xxxxxxxx.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiJ9.xxx

# Payment
VIETQR_BANK=MB
VIETQR_ACCOUNT=1234567890
VIETQR_ACCOUNT_NAME=VEA+MEDIA

MOMO_PARTNER_CODE=MOMOXXXX
MOMO_ACCESS_KEY=xxxxxxxx
MOMO_SECRET_KEY=xxxxxxxx
MOMO_IPN_URL=https://xemtarot.com.vn/api/momo-webhook

# Zalo OA
ZALO_OA_ID=xxxxxxxx
ZALO_OA_TOKEN=xxxxxxxxxxxxxxxx

# TTS (optional)
ELEVENLABS_API_KEY=xxx

# Email
RESEND_API_KEY=re_xxxxxxxxxx
```

---

## 6. REVENUE MODEL

| Stream | How | Est. Rate |
|--------|-----|-----------|
| AI Tarot Premium | 49k/tháng subscription | Recurring |
| Reader sessions | Cơ bản 99k / Tiêu chuẩn 199k / Healing 350k / VIP năm 1.5tr | Per session (30% fee) |
| Quà Tặng | 199k / 350k / 499k gift sets | Per purchase |
| Affiliate Reader | Reader link riêng, 70/30 split | Per booking |
| B2B Mystic Events | Corporate team building, events | Quoted |
| Banner Ads | 120k lượt xem/tháng | 3-8tr/tháng/slot |

---

## 7. PHASE ROADMAP

| Phase | Timeline | Deliverables |
|-------|----------|-------------|
| **0 — Deploy** | Tuần 1 | Static deploy · Domain · SSL |
| **1 — Auth + DB** | Tuần 2-3 | Real auth · Booking → DB · Zalo confirm |
| **2 — Payment** | Tuần 3-4 | VietQR · Momo · Slot locking thật |
| **3 — AI Real** | Tuần 4-5 | Connect Anthropic API thật · Daily limit enforcement · History lưu DB |
| **4 — Reader Onboard** | Month 2 | Onboard 5 Reader thật · Academy cert process · Affiliate links |
| **5 — Growth** | Month 2+ | TikTok content từ readings · SEO blog tâm linh · KOL collab |

---

*XemTarot.com.vn TechSpec v1.0 — VEA Media / VEA Group · Sep 2026*
