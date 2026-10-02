import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { trackAffiliateClick } from "@/lib/actions/partnership";

// Link affiliate riêng của Reader (xemtarot.com.vn/<slug>): mỗi lượt vào được đếm nên luôn dựng theo từng request; không index.
export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * /<slug-reader> → ghi 1 click rồi chuyển tới trang đặt lịch với Reader đó, kèm ?ref=<slug> để lịch đặt được gắn với link
 * (thống kê ở admin → Affiliate). Slug không phải Reader thì trả 404 như bình thường.
 */
export default async function AffiliateLinkPage(props: PageProps<"/[reader]">) {
  const { reader } = await props.params;
  if (!/^[a-z0-9-]{2,60}$/.test(reader) || !(await trackAffiliateClick(reader))) notFound();
  redirect(`/dat-lich?reader=${reader}&ref=${reader}`);
}
