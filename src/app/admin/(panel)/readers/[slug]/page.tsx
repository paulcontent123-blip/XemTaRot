import { notFound } from "next/navigation";
import { DashTopbar } from "@/components/account-shell";
import { ReaderForm } from "@/components/admin/reader-form";
import { requireAdmin } from "@/lib/auth";
import { listAdminReaders } from "@/lib/data/admin-readers";

export const metadata = { title: "Sửa Reader" };

export default async function EditReaderPage(props: PageProps<"/admin/readers/[slug]">) {
  await requireAdmin();
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const reader = (await listAdminReaders()).find((r) => r.slug === slug);
  if (!reader) notFound();
  const bad = sp.saved === "invalid" || sp.saved === "error";

  return (
    <>
      <DashTopbar title={`🧑‍🎤 ${reader.name}`} />
      {bad && (
        <p role="alert" className="dash-flash err">
          Thông tin chưa hợp lệ hoặc lưu không thành công. Vui lòng kiểm tra lại (họ tên, kinh nghiệm, điểm 0-5).
        </p>
      )}
      <ReaderForm reader={reader} />
    </>
  );
}
