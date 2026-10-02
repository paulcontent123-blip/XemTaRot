import Image from "next/image";
import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { ConfirmSubmitButton } from "@/components/admin/confirm-submit-button";
import { ImageUploadField } from "@/components/admin/image-upload-field";
import { requireAdmin } from "@/lib/auth";
import { deleteCourseAction, saveCourseAction } from "@/lib/actions/partnership-admin";
import { listAdminCourses } from "@/lib/data/partnership";
import { formatVnd } from "@/lib/format";

export const metadata = { title: "Khóa học Academy" };

const FLASH: Record<string, { text: string; err?: boolean }> = {
  added: { text: "Đã thêm khóa học." },
  updated: { text: "Đã cập nhật khóa học." },
  deleted: { text: "Đã xóa khóa học." },
  invalid: { text: "Thông tin không hợp lệ: tên 2–80 ký tự, giảng viên 2–60 ký tự, mô tả tối đa 400 ký tự, ảnh phải tải lên qua nút «Tải ảnh lên».", err: true },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};

/** Quản lý khóa học XemTarot Academy (hiện ở phần "Xem các khóa học" trang /hop-tac). Ảnh bìa lưu trên Cloudinary. */
export default async function CoursesAdminPage(props: PageProps<"/admin/khoa-hoc">) {
  await requireAdmin();
  const sp = await props.searchParams;
  const one = (k: string) => String(Array.isArray(sp[k]) ? sp[k][0] : (sp[k] ?? ""));
  const flash = FLASH[one("saved")];
  const courses = await listAdminCourses();
  const editing = courses.find((c) => c.id === one("sua")) ?? null;

  return (
    <>
      <DashTopbar title="🎓 Khóa học Academy" />
      {flash && (
        <p role={flash.err ? "alert" : "status"} className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]" style={{ maxWidth: 1080 }}>
        <div className="dt-wrap">
          <table className="dt">
            <thead>
              <tr>
                <th>Khóa học</th>
                <th>Giảng viên</th>
                <th>Học phí</th>
                <th>Trạng thái</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {courses.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center text-muted" style={{ padding: 28 }}>
                    Chưa có khóa học nào.
                  </td>
                </tr>
              )}
              {courses.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="relative flex h-10 w-14 items-center justify-center overflow-hidden rounded-md bg-bg2 text-xl">
                        {c.cover_url ? <Image src={c.cover_url} alt={c.name} fill sizes="56px" className="object-cover" /> : c.icon}
                      </div>
                      <div className="font-semibold text-ink">{c.name}</div>
                    </div>
                  </td>
                  <td className="text-[12.5px]">{c.teacher}</td>
                  <td className="whitespace-nowrap text-[12.5px]">{c.price === 0 ? "Miễn phí" : formatVnd(c.price)}</td>
                  <td>{c.is_active ? <span className="sp sp-done">Đang hiện</span> : <span className="sp sp-miss">Ẩn</span>}</td>
                  <td>
                    <div className="flex items-center justify-end gap-2">
                      <Link href={`/admin/khoa-hoc?sua=${c.id}`} className="act-btn">
                        Sửa
                      </Link>
                      <form action={deleteCourseAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <ConfirmSubmitButton className="act-btn act-del" message={`Xóa khóa học "${c.name}"?`}>
                          Xóa
                        </ConfirmSubmitButton>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form action={saveCourseAction} className="form-box" style={{ margin: 0 }} key={editing?.id ?? "new"}>
          <div className="form-title">{editing ? "Sửa khóa học" : "Thêm khóa học"}</div>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <ImageUploadField name="cover_url" label="Ảnh bìa khóa học" initialUrl={editing?.cover_url ?? ""} hint="Ảnh ngang (ví dụ 16:9), JPG/PNG/WebP tối đa 5MB, lưu trên Cloudinary. Không có ảnh thì hiện biểu tượng." />
          <div className="fg">
            <label htmlFor="name">Tên khóa học *</label>
            <input id="name" name="name" required maxLength={80} defaultValue={editing?.name ?? ""} placeholder="Tarot Nhập Môn" />
          </div>
          <div className="fg">
            <label htmlFor="teacher">Giảng viên *</label>
            <input id="teacher" name="teacher" required maxLength={60} defaultValue={editing?.teacher ?? ""} placeholder="Luna Nguyễn" />
          </div>
          <div className="fg">
            <label htmlFor="description">Mô tả</label>
            <textarea id="description" name="description" rows={3} maxLength={400} defaultValue={editing?.description ?? ""} />
          </div>
          <div className="fg2">
            <div className="fg">
              <label htmlFor="price">Học phí (VNĐ, 0 = miễn phí)</label>
              <input id="price" name="price" inputMode="numeric" defaultValue={editing?.price ?? 0} />
            </div>
            <div className="fg">
              <label htmlFor="icon">Biểu tượng</label>
              <input id="icon" name="icon" maxLength={8} defaultValue={editing?.icon ?? "🌱"} />
            </div>
          </div>
          <div className="fg2">
            <div className="fg">
              <label htmlFor="sort_order">Thứ tự hiển thị</label>
              <input id="sort_order" name="sort_order" type="number" defaultValue={editing?.sort_order ?? courses.length + 1} />
            </div>
            <label className="flex items-center gap-2 pt-6 text-[13px] text-ink2">
              <input type="checkbox" name="is_active" defaultChecked={editing?.is_active ?? true} /> Hiển thị
            </label>
          </div>
          <div className="flex gap-2">
            <button className="btn-main" style={{ padding: "10px 24px", fontSize: 13 }}>
              {editing ? "Lưu thay đổi" : "Thêm khóa học"}
            </button>
            {editing && (
              <Link href="/admin/khoa-hoc" className="btn-ghost" style={{ padding: "10px 20px", fontSize: 13 }}>
                Hủy sửa
              </Link>
            )}
          </div>
        </form>
      </div>
    </>
  );
}
