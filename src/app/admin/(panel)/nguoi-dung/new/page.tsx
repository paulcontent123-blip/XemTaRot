import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { createUserAction } from "@/lib/actions/user-admin";
import { requireAdmin, ROLE_LABEL } from "@/lib/auth";

export const metadata = { title: "Thêm người dùng" };

const ERRORS: Record<string, string> = {
  invalid: "Email hoặc vai trò chưa hợp lệ.",
  weak_password: "Mật khẩu phải từ 8 đến 72 ký tự.",
  exists: "Email này đã có tài khoản.",
  error: "Tạo không thành công, vui lòng thử lại.",
};

export default async function NewUserPage(props: PageProps<"/admin/nguoi-dung/new">) {
  await requireAdmin();
  const sp = await props.searchParams;
  const error = ERRORS[String(Array.isArray(sp.saved) ? sp.saved[0] : (sp.saved ?? ""))];

  return (
    <>
      <DashTopbar title="👥 Thêm người dùng">
        <Link href="/admin/nguoi-dung" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 13 }}>
          ← Danh sách
        </Link>
      </DashTopbar>
      {error && (
        <p role="alert" className="dash-flash err">
          {error}
        </p>
      )}
      <form action={createUserAction} className="form-box" style={{ margin: 0, maxWidth: 520 }}>
        <div className="fg">
          <label htmlFor="u-email">Email đăng nhập *</label>
          <input id="u-email" name="email" type="email" required autoComplete="off" placeholder="email@congty.com" />
        </div>
        <div className="fg">
          <label htmlFor="u-name">Họ tên</label>
          <input id="u-name" name="name" maxLength={100} autoComplete="off" />
        </div>
        <div className="fg">
          <label htmlFor="u-role">Vai trò *</label>
          <select id="u-role" name="role" defaultValue="editor">
            <option value="editor">{ROLE_LABEL.editor} — sửa lời giải, ảnh lá bài, blog</option>
            <option value="admin">{ROLE_LABEL.admin} — toàn quyền, xem dữ liệu khách hàng</option>
            <option value="user">{ROLE_LABEL.user} — tài khoản khách</option>
          </select>
        </div>
        <div className="fg">
          <label htmlFor="u-pw">Mật khẩu tạm * (tối thiểu 8 ký tự)</label>
          <input id="u-pw" name="password" type="text" required minLength={8} maxLength={72} autoComplete="off" />
          <span className="text-[11px] text-muted">Hãy báo mật khẩu này cho người dùng qua kênh riêng và nhắc họ đổi ngay ở mục «Hồ sơ &amp; mật khẩu».</span>
        </div>
        <button className="btn-main" style={{ width: "100%" }}>
          Tạo tài khoản
        </button>
      </form>
    </>
  );
}
