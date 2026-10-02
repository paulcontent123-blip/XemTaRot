import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/page-head";
import { PaymentDetail } from "@/components/payment/payment-detail";
import { getPaymentOrder } from "@/lib/actions/payment";

// Trang riêng theo mã đơn: không index.
export const metadata: Metadata = { title: "Thông tin thanh toán", robots: { index: false, follow: false } };

// Trạng thái đơn thay đổi theo từng lần xem.
export const dynamic = "force-dynamic";

export default async function PaymentPage(props: PageProps<"/thanh-toan/[code]">) {
  const order = await getPaymentOrder((await props.params).code.toUpperCase());
  if (!order) notFound();

  return (
    <>
      <PageHead crumbs={[{ name: "Thanh toán", href: `/thanh-toan/${order.code}` }]} label="💳 Thanh toán" title="Đơn" accent={order.code} intro="Quét mã VietQR hoặc chuyển khoản thủ công, ghi đúng nội dung chuyển khoản." />
      <section className="sec">
        <div className="form-box" style={{ maxWidth: 480, margin: "0 auto" }}>
          <PaymentDetail initial={order} />
          <p className="mt-4 text-center text-[12.5px] text-muted">
            Cần hỗ trợ?{" "}
            <Link href="/lien-he" className="text-ora underline">
              Liên hệ
            </Link>{" "}
            kèm mã đơn {order.code}.
          </p>
        </div>
      </section>
    </>
  );
}
