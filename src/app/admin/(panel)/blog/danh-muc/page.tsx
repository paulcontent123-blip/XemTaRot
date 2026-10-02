import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { DeleteCategoryButton } from "@/components/admin/delete-category-button";
import { requireStaff } from "@/lib/auth";
import { saveCategoryAction } from "@/lib/actions/post-admin";
import { getCategories } from "@/lib/data/posts";

export const metadata = { title: "Danh mục blog" };

const FLASH: Record<string, { text: string; err?: boolean }> = {
  "1": { text: "Đã lưu danh mục." },
  deleted: { text: "Đã xóa danh mục (các bài thuộc danh mục này chuyển sang không có danh mục)." },
  invalid: { text: "Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang; tên từ 2 ký tự.", err: true },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};

export default async function CategoriesPage(props: PageProps<"/admin/blog/danh-muc">) {
  await requireStaff();
  const sp = await props.searchParams;
  const flash = FLASH[String(Array.isArray(sp.saved) ? sp.saved[0] : (sp.saved ?? ""))];
  const categories = await getCategories();

  return (
    <>
      <DashTopbar title="🗂️ Danh mục blog">
        <Link href="/admin/blog" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 13 }}>
          ← Bài viết
        </Link>
      </DashTopbar>
      {flash && (
        <p role="status" className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}

      <div className="grid gap-3" style={{ maxWidth: 760 }}>
        {categories.map((c) => (
          <div key={c.slug} className="form-box" style={{ margin: 0, padding: 14 }}>
            <form action={saveCategoryAction} className="grid items-end gap-3" style={{ gridTemplateColumns: "60px 1fr 1.4fr auto" }}>
              <input type="hidden" name="slug" value={c.slug} />
              <div className="fg" style={{ margin: 0 }}>
                <label>Icon</label>
                <input name="icon" defaultValue={c.icon} maxLength={8} />
              </div>
              <div className="fg" style={{ margin: 0 }}>
                <label>Tên ({c.slug})</label>
                <input name="name" defaultValue={c.name} required maxLength={60} />
              </div>
              <div className="fg" style={{ margin: 0 }}>
                <label>Mô tả</label>
                <input name="description" defaultValue={c.description ?? ""} maxLength={300} />
              </div>
              <button className="act-btn">Lưu</button>
            </form>
            <div className="mt-2 flex justify-end">
              <DeleteCategoryButton slug={c.slug} label={c.name} />
            </div>
          </div>
        ))}

        <form action={saveCategoryAction} className="form-box" style={{ margin: 0, padding: 14 }}>
          <div className="mb-2 text-[13px] font-bold text-ink">+ Thêm danh mục</div>
          <div className="grid items-end gap-3" style={{ gridTemplateColumns: "60px 1fr 1fr 1.4fr auto" }}>
            <div className="fg" style={{ margin: 0 }}>
              <label>Icon</label>
              <input name="icon" defaultValue="✨" maxLength={8} />
            </div>
            <div className="fg" style={{ margin: 0 }}>
              <label>Slug *</label>
              <input name="slug" required maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="tarot-chiem-tinh" />
            </div>
            <div className="fg" style={{ margin: 0 }}>
              <label>Tên *</label>
              <input name="name" required maxLength={60} />
            </div>
            <div className="fg" style={{ margin: 0 }}>
              <label>Mô tả</label>
              <input name="description" maxLength={300} />
            </div>
            <button className="btn-main" style={{ padding: "9px 18px", fontSize: 13 }}>
              Thêm
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
