#!/bin/bash
# ============================================================
# XemTarot.com.vn — Deploy & Setup Script
# Usage: bash XemTarot_CMD.sh [deploy|secrets|dns|schema|health]
# ============================================================
set -e
GREEN='\033[0;32m'; YELLOW='\033[1;33m'; BLUE='\033[0;34m'; BOLD='\033[1m'; NC='\033[0m'
log()  { echo -e "${GREEN}[✓] $1${NC}"; }
info() { echo -e "${BLUE}[→] $1${NC}"; }
warn() { echo -e "${YELLOW}[!] $1${NC}"; }
head() { echo -e "\n${BOLD}$1${NC}"; echo "$(printf '─%.0s' {1..50})"; }

HTML_FILE="${HTML_FILE:-./xemtarot_v2.html}"
PROJECT_DIR="/tmp/deploy_xemtarot"
VERCEL_PROJECT="xemtarot-comvn"
DOMAIN="xemtarot.com.vn"

cmd_deploy() {
  head "DEPLOY: XemTarot.com.vn"
  node -v >/dev/null 2>&1 || { warn "Node.js not found"; exit 1; }
  command -v vercel >/dev/null 2>&1 || npm i -g vercel
  log "node $(node -v)"

  rm -rf "$PROJECT_DIR" && mkdir -p "$PROJECT_DIR/api"
  cp "$HTML_FILE" "$PROJECT_DIR/index.html"
  log "Copied: $(du -sh "$PROJECT_DIR/index.html" | cut -f1)"

  # vercel.json
  cat > "$PROJECT_DIR/vercel.json" << 'VJEOF'
{
  "version": 2,
  "name": "xemtarot-comvn",
  "builds": [
    { "src": "index.html",  "use": "@vercel/static" },
    { "src": "api/*.js",    "use": "@vercel/node"   }
  ],
  "routes": [
    { "src": "/api/(.*)", "dest": "/api/$1"     },
    { "src": "/(.*)",     "dest": "/index.html" }
  ],
  "headers": [{
    "source": "/(.*)",
    "headers": [
      { "key": "X-Content-Type-Options", "value": "nosniff" },
      { "key": "Cache-Control", "value": "public, max-age=1800" }
    ]
  }]
}
VJEOF

  # API: AI Tarot
  cat > "$PROJECT_DIR/api/ai-tarot.js" << 'AIEOF'
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { messages, systemPrompt } = req.body;
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 800,
        system: systemPrompt || 'Bạn là chuyên gia Tarot huyền bí và ấm áp. Đọc bài bằng tiếng Việt. Thông điệp sâu sắc, thực tế, không phán xét. Luôn kết thúc bằng lời khuyên hành động tích cực.',
        messages
      })
    });
    const data = await r.json();
    res.json({ reply: data.content?.[0]?.text || 'Năng lượng đang kết nối...' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
AIEOF

  # API: Booking confirm → Zalo OA
  cat > "$PROJECT_DIR/api/booking-confirm.js" << 'BCEOF'
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { phone, readerName, date, time, plan } = req.body;
  try {
    await fetch('https://openapi.zalo.me/v2.0/oa/message', {
      method: 'POST',
      headers: {
        'access_token': process.env.ZALO_OA_TOKEN,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        recipient: { user_id: phone },
        message: {
          text: `✅ XemTarot.com.vn\n📅 Xác nhận lịch xem bài!\n\n👤 Reader: ${readerName}\n🗓 ${date} · ⏰ ${time}\n💫 Gói: ${plan}\n\nReader sẽ liên hệ trước 15 phút. 🔮\nChúc bạn buổi xem bài ý nghĩa!`
        }
      })
    });
    res.json({ success: true });
  } catch (e) {
    console.error('Zalo notify error:', e);
    res.json({ success: false, error: e.message });
  }
}
BCEOF

  # API: Momo webhook
  cat > "$PROJECT_DIR/api/momo-webhook.js" << 'MWEOF'
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { orderId, resultCode, amount, orderInfo } = req.body;
  if (resultCode === 0) {
    // Payment OK — log and update Supabase
    console.log(`[Momo OK] orderId=${orderId} amount=${amount} info=${orderInfo}`);
    // TODO: supabase.from('payments').update({status:'success'}).eq('reference', orderId)
    // TODO: supabase.from('ai_usage').upsert({user_id, plan:'premium'})
  }
  res.json({ message: 'received' });
}
MWEOF

  cd "$PROJECT_DIR"
  vercel --prod --yes --name "$VERCEL_PROJECT"
  log "Deployed!"
  vercel domains add "$DOMAIN" --yes 2>/dev/null || warn "DNS update needed → bash XemTarot_CMD.sh dns"
  cd - >/dev/null
}

cmd_secrets() {
  head "ENV SECRETS: XemTarot.com.vn"
  warn "Chạy lần lượt và điền giá trị thật:"
  echo ""
  echo "# AI"
  echo "vercel env add ANTHROPIC_API_KEY production"
  echo "# → sk-ant-api03-xxx (từ console.anthropic.com)"
  echo ""
  echo "# Supabase"
  echo "vercel env add SUPABASE_URL production"
  echo "vercel env add SUPABASE_ANON_KEY production"
  echo ""
  echo "# Payment"
  echo "vercel env add MOMO_PARTNER_CODE production"
  echo "vercel env add MOMO_ACCESS_KEY production"
  echo "vercel env add MOMO_SECRET_KEY production"
  echo ""
  echo "# Zalo OA"
  echo "vercel env add ZALO_OA_TOKEN production"
  echo "# → Lấy từ: zalo.me/developers → Zalo OA → Access Token"
  echo ""
  echo "vercel env ls   # kiểm tra"
}

cmd_dns() {
  head "DNS SETUP: xemtarot.com.vn"
  echo ""
  echo "1. Đổi NS tại nhà đăng ký .vn → Cloudflare nameservers"
  echo "2. Cloudflare DNS Records:"
  echo ""
  echo "  ┌─────────────────────────────────────────────────────────┐"
  echo "  │ Type  │ Name │ Content              │ Proxy             │"
  echo "  │ CNAME │ @    │ cname.vercel-dns.com │ ✓ ON             │"
  echo "  │ CNAME │ www  │ cname.vercel-dns.com │ ✓ ON             │"
  echo "  └─────────────────────────────────────────────────────────┘"
  echo ""
  echo "3. SSL/TLS → Full (Strict) · Always HTTPS: ON"
  echo "4. Speed → Auto Minify: HTML/CSS/JS ON · Brotli ON"
}

cmd_schema() {
  head "SUPABASE SCHEMA: XemTarot.com.vn"
  cat << 'SQLEOF'
-- Paste vào Supabase SQL Editor

CREATE TABLE readings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users,
  spread_type text, cards jsonb, question text,
  interpretation text, is_ai bool DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE readers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, specialty text[], cert text,
  price int, rating numeric DEFAULT 5.0,
  revenue_share numeric DEFAULT 0.70, available bool DEFAULT true
);

CREATE TABLE booked_slots (
  reader_id uuid REFERENCES readers(id),
  slot_date date NOT NULL, slot_time text NOT NULL,
  user_id uuid REFERENCES auth.users, booking_id uuid,
  PRIMARY KEY (reader_id, slot_date, slot_time)
);

CREATE TABLE bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users, reader_id uuid REFERENCES readers(id),
  plan text, amount int, session_date date, session_time text,
  zalo_phone text, status text DEFAULT 'pending',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE ai_usage (
  user_id uuid REFERENCES auth.users,
  usage_date date NOT NULL, count int DEFAULT 0, plan text DEFAULT 'free',
  PRIMARY KEY (user_id, usage_date)
);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users, type text, plan text,
  amount int, method text, reference text, status text DEFAULT 'pending',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE readings     ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings     ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_usage     ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments     ENABLE ROW LEVEL SECURITY;
ALTER TABLE booked_slots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own" ON readings     FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "own" ON bookings     FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "own" ON ai_usage     FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "own" ON payments     FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "public" ON readers   FOR SELECT USING (true);
SQLEOF
}

cmd_health() {
  head "HEALTH CHECK: xemtarot.com.vn"
  for url in "https://xemtarot.com.vn" "https://xemtarot.com.vn/api/ai-tarot"; do
    code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$url" 2>/dev/null || echo "ERR")
    [ "$code" = "200" ] && log "$url → $code ✓" || warn "$url → $code"
  done
}

echo ""
echo "╔══════════════════════════════════════╗"
echo "║   XemTarot.com.vn — Deploy CMD      ║"
echo "╚══════════════════════════════════════╝"
case "${1:-help}" in
  deploy)  cmd_deploy  ;;
  secrets) cmd_secrets ;;
  dns)     cmd_dns     ;;
  schema)  cmd_schema  ;;
  health)  cmd_health  ;;
  all)     cmd_deploy && cmd_dns && cmd_secrets && cmd_schema ;;
  *)
    echo ""
    echo "Commands:"
    echo "  bash XemTarot_CMD.sh deploy   → Deploy lên Vercel + API routes"
    echo "  bash XemTarot_CMD.sh secrets  → Add ENV: Anthropic, Supabase, Momo, Zalo"
    echo "  bash XemTarot_CMD.sh dns      → Cloudflare DNS guide"
    echo "  bash XemTarot_CMD.sh schema   → Supabase SQL schema"
    echo "  bash XemTarot_CMD.sh health   → Ping + API check"
    echo "  bash XemTarot_CMD.sh all      → Chạy tất cả"
    ;;
esac
