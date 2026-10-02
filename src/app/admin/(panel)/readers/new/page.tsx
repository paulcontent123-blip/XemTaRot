import { DashTopbar } from "@/components/account-shell";
import { ReaderForm } from "@/components/admin/reader-form";
import { requireAdmin } from "@/lib/auth";
import { readerPrefill } from "@/lib/data/admin-partner";
import { getLead } from "@/lib/data/admin-leads";

export const metadata = { title: "Thêm Reader" };

export default async function NewReaderPage(props: PageProps<"/admin/readers/new">) {
  await requireAdmin();
  const sp = await props.searchParams;
  const bad = sp.saved === "invalid" || sp.saved === "error";
  // Tạo từ đơn ứng tuyển: /admin/readers/new?tu-don=<id lead> điền sẵn tên, kinh nghiệm, chuyên môn…
  const fromId = String(Array.isArray(sp["tu-don"]) ? sp["tu-don"][0] : (sp["tu-don"] ?? ""));
  const lead = fromId ? await getLead(fromId) : null;
  return (
    <>
      <DashTopbar title="🧑‍🎤 Thêm Reader" />
      {bad && (
        <p role="alert" className="dash-flash err">
          Thông tin chưa hợp lệ hoặc lưu không thành công. Vui lòng kiểm tra lại (họ tên, kinh nghiệm, điểm 0-5).
        </p>
      )}
      {lead && (
        <p role="status" className="dash-flash">
          Đã điền sẵn từ đơn ứng tuyển của <strong>{readerPrefill(lead).name}</strong>. Kiểm tra và chỉnh lại trước khi lưu.
        </p>
      )}
      <ReaderForm prefill={lead ? readerPrefill(lead) : undefined} />
    </>
  );
}
