import { FloatBar } from "@/components/layout/float-bar";
import { Ticker } from "@/components/layout/ticker";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

/** Khung cho các trang công khai: menu · dòng chữ chạy · nội dung · footer · nút nổi. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <Ticker />
      <main className="flex flex-1 flex-col">{children}</main>
      <SiteFooter />
      <FloatBar />
    </>
  );
}
