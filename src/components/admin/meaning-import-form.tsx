"use client";

import Link from "next/link";
import { useActionState } from "react";
import { importMeaningsAction, type ImportState } from "@/lib/actions/meaning-import";

export function MeaningImportForm() {
  const [s, action, pending] = useActionState(importMeaningsAction, {} as ImportState);

  return (
    <div style={{ maxWidth: 760 }}>
      <form action={action} className="form-box">
        <div className="fg">
          <label htmlFor="file">File Excel (.xlsx) hoặc CSV</label>
          <input id="file" type="file" name="file" accept=".csv,.xlsx,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required />
        </div>
        <label className="mb-2 flex items-start gap-2 text-[13px] text-ink2">
          <input type="checkbox" name="overwrite" className="mt-1" />
          <span>Ghi đè lời giải đã có (mặc định: bỏ qua các đoạn đã tồn tại)</span>
        </label>
        <label className="mb-4 flex items-start gap-2 text-[13px] text-ink2">
          <input type="checkbox" name="dryRun" className="mt-1" />
          <span>Chỉ kiểm tra file, chưa lưu vào database</span>
        </label>
        <div className="flex items-center gap-3">
          <button className="btn-main" disabled={pending}>
            {pending ? "Đang xử lý…" : "Tải lên và nhập"}
          </button>
          <Link href="/admin/loi-giai" className="btn-ghost">
            Quay lại
          </Link>
        </div>
      </form>

      {s.status && (
        <div role="status" className={`dash-flash${s.status === "error" ? " err" : ""}`} style={{ marginTop: 16 }}>
          {s.message && <p className="font-semibold">{s.message}</p>}
          {s.status === "done" && (
            <p className="font-semibold">
              Đã nhập xong: thêm mới {s.inserted}, cập nhật {s.updated}, bỏ qua {s.skipped} (đã có).
            </p>
          )}
          {s.status === "preview" && <p className="font-semibold">Kiểm tra xong, chưa lưu gì. Bỏ chọn “Chỉ kiểm tra” rồi tải lên lại để nhập.</p>}
          {s.total != null && (
            <p>
              {s.total} dòng dữ liệu: {s.valid} hợp lệ, {s.errorCount} lỗi{s.errorCount ? " (các dòng lỗi bị bỏ qua)" : ""}.
            </p>
          )}
          {!!s.errors?.length && (
            <ul className="mt-2 list-disc pl-5">
              {s.errors.map((e, i) => (
                <li key={i}>
                  Dòng {e.row}: {e.message}
                </li>
              ))}
              {(s.errorCount ?? 0) > s.errors.length && <li>… và {(s.errorCount ?? 0) - s.errors.length} lỗi khác.</li>}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
