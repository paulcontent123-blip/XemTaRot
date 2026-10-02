import { DashTopbar } from "@/components/account-shell";
import { MeaningImportForm } from "@/components/admin/meaning-import-form";
import { requireStaff } from "@/lib/auth";

export const metadata = { title: "Nhập lời giải từ Excel/CSV" };

export default async function ImportMeaningsPage() {
  await requireStaff();
  return (
    <>
      <DashTopbar title="📥 Nhập lời giải từ Excel/CSV" />
      <div className="dcard mb-5" style={{ maxWidth: 760 }}>
        <div className="mb-2 text-[13px] font-bold text-ink">Cách làm</div>
        <ol className="list-decimal space-y-1 pl-5 text-[13px] text-muted">
          <li>
            Tải file mẫu: {/* Liên kết tải file (route handler), không phải điều hướng trang. */}
            <a className="text-ora underline" href="/admin/loi-giai/mau?loai=mau" download>file mẫu</a> hoặc{" "}
            <a className="text-ora underline" href="/admin/loi-giai/mau?loai=thieu" download>danh sách các đoạn còn thiếu</a> (điền sẵn lá, chủ đề, chiều — bạn chỉ điền cột lời giải).
          </li>
          <li>
            Bốn cột: <strong>card</strong> (tên lá tiếng Anh/Việt hoặc slug), <strong>topic</strong> (Tình yêu, Công việc, Tài chính, Sức khỏe, Hôm nay…),{" "}
            <strong>orientation</strong> (Xuôi/Ngược, để trống = Xuôi), <strong>content</strong> (20–5000 ký tự).
          </li>
          <li>Lưu thành .xlsx (chỉ đọc sheet đầu tiên) hoặc .csv UTF-8, tối đa 2000 dòng và 2MB. Dòng lỗi sẽ bị bỏ qua và được liệt kê để bạn sửa.</li>
        </ol>
      </div>
      <MeaningImportForm />
    </>
  );
}
