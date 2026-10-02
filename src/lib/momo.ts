import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * [KHÔNG CÒN DÙNG TRONG LUỒNG THANH TOÁN] Tích hợp cổng MoMo API v2 (captureWallet) bằng khóa MOMO_* trong .env.
 * Thanh toán MoMo hiện chạy theo ví cá nhân (quét mã QR, khách báo đã chuyển, admin duyệt) — xem bảng momo_wallets.
 * Giữ lại để bật lại cổng tự động sau này; webhook /api/momo-webhook vẫn dùng verifyMomoIpn.
 */
export function momoConfigured() {
  return !!(process.env.MOMO_PARTNER_CODE && process.env.MOMO_ACCESS_KEY && process.env.MOMO_SECRET_KEY && process.env.MOMO_IPN_URL);
}

const sign = (raw: string) => createHmac("sha256", process.env.MOMO_SECRET_KEY as string).update(raw).digest("hex");

export type MomoLink = { ok: true; payUrl: string } | { ok: false; error: string };

/**
 * Tạo giao dịch MoMo cho một đơn. `orderId` của MoMo phải duy nhất cho mỗi lần tạo nên gắn thêm hậu tố thời gian: "<mã đơn>-<base36>";
 * webhook tách lại mã đơn bằng cách cắt ở dấu "-".
 */
export async function createMomoLink(opts: { code: string; amount: number; title: string; redirectUrl: string }): Promise<MomoLink> {
  if (!momoConfigured()) return { ok: false, error: "MoMo chưa được cấu hình." };
  const partnerCode = process.env.MOMO_PARTNER_CODE as string;
  const accessKey = process.env.MOMO_ACCESS_KEY as string;
  const ipnUrl = process.env.MOMO_IPN_URL as string;
  const requestId = `${opts.code}-${Date.now().toString(36)}`;
  const orderId = requestId;
  const orderInfo = `Thanh toan ${opts.code} - ${opts.title}`.slice(0, 200);
  const requestType = "captureWallet";
  const extraData = "";
  const fields = { accessKey, amount: opts.amount, extraData, ipnUrl, orderId, orderInfo, partnerCode, redirectUrl: opts.redirectUrl, requestId, requestType };
  // Chuỗi ký: các trường sắp theo thứ tự chữ cái, dạng key=value nối bằng &.
  const signature = sign(
    Object.entries(fields)
      .map(([k, v]) => `${k}=${v}`)
      .join("&"),
  );

  const base = (process.env.MOMO_API_URL || "https://payment.momo.vn").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/v2/gateway/api/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify({
        partnerCode,
        partnerName: "XemTarot",
        storeId: "XemTarot",
        requestId,
        amount: opts.amount,
        orderId,
        orderInfo,
        redirectUrl: opts.redirectUrl,
        ipnUrl,
        lang: "vi",
        requestType,
        autoCapture: true,
        extraData,
        signature,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => ({}))) as { resultCode?: number; message?: string; payUrl?: string };
    if (!res.ok || data.resultCode !== 0 || !data.payUrl) return { ok: false, error: `MoMo: ${data.message ?? `HTTP ${res.status}`} (mã ${data.resultCode ?? res.status})` };
    return { ok: true, payUrl: data.payUrl };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? `Không gọi được MoMo: ${e.message}` : "Không gọi được MoMo." };
  }
}

/** Nội dung IPN MoMo gửi về (các trường dùng để ký + xử lý). */
export type MomoIpn = {
  partnerCode: string;
  orderId: string;
  requestId: string;
  amount: number;
  orderInfo: string;
  orderType: string;
  transId: number | string;
  resultCode: number;
  message: string;
  payType: string;
  responseTime: number | string;
  extraData: string;
  signature: string;
};

/** Kiểm tra chữ ký IPN (HMAC-SHA256 bằng secretKey, so sánh thời gian không đổi). */
export function verifyMomoIpn(b: MomoIpn): boolean {

  if (!momoConfigured() || typeof b.signature !== "string") return false;
  const raw = [
    `accessKey=${process.env.MOMO_ACCESS_KEY}`,
    `amount=${b.amount}`,
    `extraData=${b.extraData ?? ""}`,
    `message=${b.message}`,
    `orderId=${b.orderId}`,
    `orderInfo=${b.orderInfo}`,
    `orderType=${b.orderType}`,
    `partnerCode=${b.partnerCode}`,
    `payType=${b.payType}`,
    `requestId=${b.requestId}`,
    `responseTime=${b.responseTime}`,
    `resultCode=${b.resultCode}`,
    `transId=${b.transId}`,
  ].join("&");
  const expected = Buffer.from(sign(raw), "utf8");
  const given = Buffer.from(b.signature, "utf8");
  return b.partnerCode === process.env.MOMO_PARTNER_CODE && expected.length === given.length && timingSafeEqual(expected, given);
}

/** Tách mã đơn (XT + 6 ký tự) khỏi orderId "<mã đơn>-<hậu tố>". */
export function orderCodeFromMomo(orderId: string) {
  const code = String(orderId ?? "").split("-")[0];
  return /^XT[A-Z0-9]{6}$/.test(code) ? code : null;
}
