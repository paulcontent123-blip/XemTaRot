import { after, NextResponse } from "next/server";
import { orderCodeFromMomo, verifyMomoIpn, type MomoIpn } from "@/lib/momo";
import { notifyGiftCard } from "@/lib/notify/gift";
import { notifyPaymentPaid } from "@/lib/notify/transactional";
import { serverSecret } from "@/lib/server-secret";
import { db } from "@/lib/supabase/server";

// Webhook (IPN) do MoMo gọi từ máy chủ MoMo: luôn dựng theo từng request, không cache.
export const dynamic = "force-dynamic";

/**
 * MoMo báo kết quả thanh toán. Chỉ tin dữ liệu khi chữ ký HMAC hợp lệ; thành công (resultCode = 0) thì xác nhận đơn (khớp số tiền, gọi lặp an toàn),
 * kích hoạt gói / lịch / voucher và — với quà tặng — gửi thiệp cho người nhận. Trả 204 khi đã xử lý xong để MoMo ngừng gửi lại.
 */
export async function POST(req: Request) {
  let body: MomoIpn;
  try {
    body = (await req.json()) as MomoIpn;
  } catch {
    return NextResponse.json({ message: "invalid json" }, { status: 400 });
  }
  if (!verifyMomoIpn(body)) return NextResponse.json({ message: "invalid signature" }, { status: 400 });

  // Khách hủy / thất bại: không đổi gì (đơn vẫn chờ, khách có thể thử lại hoặc chuyển sang VietQR).
  if (body.resultCode !== 0) return new NextResponse(null, { status: 204 });

  const code = orderCodeFromMomo(body.orderId);
  if (!code) return NextResponse.json({ message: "unknown order" }, { status: 400 });

  const { data, error } = await db().rpc("app_payment_momo_paid", {
    p_secret: serverSecret(),
    p_code: code,
    p_amount: Number(body.amount),
    p_trans: String(body.transId ?? ""),
  });
  if (error) {
    console.error("app_payment_momo_paid:", error.message);
    return NextResponse.json({ message: "server error" }, { status: 500 }); // MoMo sẽ gửi lại
  }
  const res = data as { ok?: boolean; error?: string; duplicate?: boolean; kind?: string; target_id?: string; payment_id?: string };
  if (!res.ok) {
    console.error("momo webhook rejected:", code, res.error);
    // Sai số tiền / sai phương thức / đơn đã hủy: không thể tự xử lý, đừng để MoMo gửi lại vô hạn.
    return NextResponse.json({ message: res.error ?? "rejected" }, { status: 400 });
  }

  if (!res.duplicate && res.kind === "gift" && res.target_id) await notifyGiftCard(res.target_id, { auto: true, system: true });
  const paymentId = res.payment_id;
  if (!res.duplicate && paymentId) after(() => notifyPaymentPaid(paymentId, { alsoAdmin: true })); // MoMo tự xác nhận: báo khách + báo admin
  return new NextResponse(null, { status: 204 });
}
