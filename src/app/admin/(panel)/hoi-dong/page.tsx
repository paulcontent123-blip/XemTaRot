import Image from "next/image";
import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { ConfirmSubmitButton } from "@/components/admin/confirm-submit-button";
import { ImageUploadField } from "@/components/admin/image-upload-field";
import { requireAdmin } from "@/lib/auth";
import { deleteAdvisorAction, saveAdvisorAction, saveCouncilStatsAction } from "@/lib/actions/partnership-admin";
import { listAdminAdvisors } from "@/lib/data/partnership";
import { db } from "@/lib/supabase/server";

export const metadata = { title: "Hội đồng Cố vấn" };

const FLASH: Record<string, { text: string; err?: boolean }> = {
  added: { text: "Đã thêm thành viên." },
  updated: { text: "Đã cập nhật thành viên." },
  deleted: { text: "Đã xóa thành viên." },
  stats: { text: "Đã lưu các chỉ số." },
  invalid: { text: "Thông tin không hợp lệ: tên 2–60 ký tự, màu dạng #RRGGBB, ảnh phải tải lên qua nút «Tải ảnh lên».", err: true },
  invalid_stat: { text: "Chỉ số không hợp lệ (giá trị 1–20 ký tự, nhãn 1–60 ký tự).", err: true },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};

/** Quản lý Hội đồng Cố vấn (TechSpec 3.2): thành viên hiển thị ở trang /hop-tac + 3 chỉ số. Ảnh đại diện lưu trên Cloudinary. */
export default async function CouncilAdminPage(props: PageProps<"/admin/hoi-dong">) {
  await requireAdmin();
  const sp = await props.searchParams;
  const one = (k: string) => String(Array.isArray(sp[k]) ? sp[k][0] : (sp[k] ?? ""));
  const flash = FLASH[one("saved")];
  const editId = one("sua");

  const [advisors, statsRes] = await Promise.all([listAdminAdvisors(), db().from("council_stats").select("id, value, label").order("sort_order")]);
  const stats = statsRes.data ?? [];
  const editing = advisors.find((a) => a.id === editId) ?? null;

  return (
    <>
      <DashTopbar title="🏛 Hội đồng Cố vấn">
        <Link href="/hop-tac" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 13 }} target="_blank">
          Xem trang Hợp tác ↗
        </Link>
      </DashTopbar>
      {flash && (
        <p role={flash.err ? "alert" : "status"} className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]" style={{ maxWidth: 1080 }}>
        <div>
          <div className="dt-wrap">
            <table className="dt">
              <thead>
                <tr>
                  <th>Thành viên</th>
                  <th>Vai trò</th>
                  <th>Trạng thái</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {advisors.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-center text-muted" style={{ padding: 28 }}>
                      Chưa có thành viên nào.
                    </td>
                  </tr>
                )}
                {advisors.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <div className="relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-full text-lg" style={{ background: `linear-gradient(135deg, ${a.color_from}, ${a.color_to})` }}>
                          {a.photo_url ? <Image src={a.photo_url} alt={a.name} fill sizes="40px" className="object-cover" /> : a.icon}
                        </div>
                        <div>
                          <div className="font-semibold text-ink">{a.name}</div>
                          <div className="text-[11.5px] text-muted">{a.cert}</div>
                        </div>
                      </div>
                    </td>
                    <td className="text-[12.5px]">
                      {a.role_title}
                      <div className="text-[11.5px] text-muted">{a.years} năm · {a.specialties}</div>
                    </td>
                    <td>{a.is_active ? <span className="sp sp-done">Đang hiện</span> : <span className="sp sp-miss">Ẩn</span>}</td>
                    <td>
                      <div className="flex items-center justify-end gap-2">
                        <Link href={`/admin/hoi-dong?sua=${a.id}`} className="act-btn">
                          Sửa
                        </Link>
                        <form action={deleteAdvisorAction}>
                          <input type="hidden" name="id" value={a.id} />
                          <ConfirmSubmitButton className="act-btn act-del" message={`Xóa ${a.name} khỏi Hội đồng Cố vấn?`}>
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

          <form action={saveCouncilStatsAction} className="form-box" style={{ margin: "20px 0 0" }}>
            <div className="form-title">Chỉ số của Hội đồng</div>
            {stats.map((s) => (
              <div key={s.id} className="fg2">
                <input type="hidden" name="stat_id" value={s.id} />
                <div className="fg">
                  <label>Giá trị</label>
                  <input name="stat_value" defaultValue={s.value} required maxLength={20} />
                </div>
                <div className="fg">
                  <label>Nhãn</label>
                  <input name="stat_label" defaultValue={s.label} required maxLength={60} />
                </div>
              </div>
            ))}
            <button className="btn-main" style={{ padding: "9px 22px", fontSize: 13 }}>
              Lưu chỉ số
            </button>
          </form>
        </div>

        <form action={saveAdvisorAction} className="form-box" style={{ margin: 0 }} key={editing?.id ?? "new"}>
          <div className="form-title">{editing ? "Sửa thành viên" : "Thêm thành viên"}</div>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <ImageUploadField name="photo_url" label="Ảnh đại diện" initialUrl={editing?.photo_url ?? ""} round hint="Ảnh vuông, JPG/PNG/WebP tối đa 5MB, lưu trên Cloudinary. Không có ảnh thì hiện biểu tượng." />
          <div className="fg">
            <label htmlFor="name">Họ tên *</label>
            <input id="name" name="name" required maxLength={60} defaultValue={editing?.name ?? ""} placeholder="Luna Nguyễn" />
          </div>
          <div className="fg">
            <label htmlFor="role_title">Vai trò</label>
            <input id="role_title" name="role_title" maxLength={80} defaultValue={editing?.role_title ?? ""} placeholder="Trưởng ban Sát hạch" />
          </div>
          <div className="fg2">
            <div className="fg">
              <label htmlFor="years">Số năm kinh nghiệm</label>
              <input id="years" name="years" type="number" min={0} max={80} defaultValue={editing?.years ?? 0} />
            </div>
            <div className="fg">
              <label htmlFor="icon">Biểu tượng</label>
              <input id="icon" name="icon" maxLength={8} defaultValue={editing?.icon ?? "🔮"} />
            </div>
          </div>
          <div className="fg">
            <label htmlFor="specialties">Chuyên môn</label>
            <input id="specialties" name="specialties" maxLength={200} defaultValue={editing?.specialties ?? ""} placeholder="Tình cảm · Thần số học · Rider-Waite" />
          </div>
          <div className="fg">
            <label htmlFor="cert">Chứng chỉ</label>
            <input id="cert" name="cert" maxLength={80} defaultValue={editing?.cert ?? ""} placeholder="Certified Master Reader" />
          </div>
          <div className="fg2">
            <div className="fg">
              <label htmlFor="color_from">Màu nền (từ)</label>
              <input id="color_from" name="color_from" type="color" defaultValue={editing?.color_from ?? "#6b4f8e"} style={{ height: 40, padding: 4 }} />
            </div>
            <div className="fg">
              <label htmlFor="color_to">Màu nền (đến)</label>
              <input id="color_to" name="color_to" type="color" defaultValue={editing?.color_to ?? "#9b6fbe"} style={{ height: 40, padding: 4 }} />
            </div>
          </div>
          <div className="fg2">
            <div className="fg">
              <label htmlFor="sort_order">Thứ tự hiển thị</label>
              <input id="sort_order" name="sort_order" type="number" defaultValue={editing?.sort_order ?? advisors.length + 1} />
            </div>
            <label className="flex items-center gap-2 pt-6 text-[13px] text-ink2">
              <input type="checkbox" name="is_active" defaultChecked={editing?.is_active ?? true} /> Hiển thị ở trang Hợp tác
            </label>
          </div>
          <div className="flex gap-2">
            <button className="btn-main" style={{ padding: "10px 24px", fontSize: 13 }}>
              {editing ? "Lưu thay đổi" : "Thêm thành viên"}
            </button>
            {editing && (
              <Link href="/admin/hoi-dong" className="btn-ghost" style={{ padding: "10px 20px", fontSize: 13 }}>
                Hủy sửa
              </Link>
            )}
          </div>
        </form>
      </div>
    </>
  );
}
