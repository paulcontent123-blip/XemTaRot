import Link from "next/link";
import { notFound } from "next/navigation";
import { DashTopbar } from "@/components/account-shell";
import { ConfirmSubmitButton } from "@/components/admin/confirm-submit-button";
import { setUserPasswordAction, setUserPlanAction, updateUserAction } from "@/lib/actions/user-admin";
import { requireAdmin, ROLE_LABEL } from "@/lib/auth";
import { getUser } from "@/lib/data/admin-users";
import { getPlans } from "@/lib/data/home";
import { formatVnd } from "@/lib/format";

export const metadata = { title: "Chi tiết người dùng" };

const FLASH: Record<string, { text: string; err?: boolean }> = {
  created: { text: "Đã tạo tài khoản." },
  updated: { text: "Đã lưu thay đổi." },
  password: { text: "Đã đặt mật khẩu mới. Người dùng đã bị đăng xuất khỏi mọi thiết bị — hãy báo mật khẩu mới cho họ." },
  plan: { text: "Đã cấp gói." },
  self: { text: "Bạn không thể tự đổi vai trò hoặc tự khóa tài khoản của chính mình.", err: true },
  weak_password: { text: "Mật khẩu phải từ 8 đến 72 ký tự.", err: true },
  invalid: { text: "Thông tin chưa hợp lệ.", err: true },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};

const fmt = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
/** yyyy-mm-dd theo giờ Việt Nam (giá trị ô chọn ngày). */
const ymd = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });

export default async function UserDetailPage(props: PageProps<"/admin/nguoi-dung/[id]">) {
  const admin = await requireAdmin();
  const { id } = await props.params;
  const sp = await props.searchParams;
  const [u, plans] = await Promise.all([getUser(id), getPlans()]);
  if (!u) notFound();

  const self = u.id === admin.userId;
  const flash = FLASH[String(Array.isArray(sp.saved) ? sp.saved[0] : (sp.saved ?? ""))];

  return (
    <>
      <DashTopbar title={`👥 ${u.display_name ?? u.email}`}>
        <Link href="/admin/nguoi-dung" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 13 }}>
          ← Danh sách
        </Link>
      </DashTopbar>

      {flash && (
        <p role={flash.err ? "alert" : "status"} className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]" style={{ maxWidth: 1000 }}>
        <div className="form-box" style={{ margin: 0 }}>
          <dl className="grid gap-3 text-[13.5px]">
            <Row label="Email">
              {u.email}{" "}
              <span className="text-[11.5px] text-muted">{u.email_verified_at ? `· đã xác thực ${fmt(u.email_verified_at)}` : "· chưa xác thực (tài khoản cũ)"}</span>
            </Row>
            <Row label="Vai trò">{ROLE_LABEL[u.role]}</Row>
            <Row label="Trạng thái">{u.is_active ? "Đang hoạt động" : "Đã khóa"}</Row>
            <Row label="Gói hiện tại">
              {plans.find((p) => p.slug === u.plan_slug)?.name ?? u.plan_slug}
              {u.plan_expires_at && <span className="text-[11.5px] text-muted"> · hiệu lực đến {fmt(u.plan_expires_at)}</span>}
            </Row>
            <Row label="Lịch đã đặt">{u.bookings}</Row>
            <Row label="Đơn đã thanh toán">
              {u.paid_orders} đơn · {formatVnd(u.paid_total)}
            </Row>
            <Row label="Đang đăng nhập">{u.sessions} thiết bị</Row>
            <Row label="Đăng nhập gần nhất">{u.last_login_at ? fmt(u.last_login_at) : "—"}</Row>
            <Row label="Ngày tạo">{fmt(u.created_at)}</Row>
          </dl>
        </div>

        <div className="grid gap-4">
          <form action={updateUserAction} className="form-box" style={{ margin: 0 }}>
            <input type="hidden" name="id" value={u.id} />
            <div className="form-title">Thông tin & quyền</div>
            <div className="fg">
              <label htmlFor="d-name">Họ tên</label>
              <input id="d-name" name="name" defaultValue={u.display_name ?? ""} maxLength={100} />
            </div>
            <div className="fg">
              <label htmlFor="d-role">Vai trò</label>
              <select id="d-role" name="role" defaultValue={u.role} disabled={self}>
                <option value="user">{ROLE_LABEL.user}</option>
                <option value="editor">{ROLE_LABEL.editor}</option>
                <option value="admin">{ROLE_LABEL.admin}</option>
              </select>
              {/* Ô bị vô hiệu hóa không được gửi đi: gửi kèm giá trị hiện tại cho chính mình. */}
              {self && <input type="hidden" name="role" value={u.role} />}
            </div>
            <label className="mb-3 flex items-start gap-2 text-[12.5px] text-ink2">
              <input type="checkbox" name="is_active" defaultChecked={u.is_active} disabled={self} className="mt-[3px]" />
              <span>Tài khoản đang hoạt động (bỏ chọn để khóa — người dùng bị đăng xuất ngay)</span>
            </label>
            {self && (
              <>
                <input type="hidden" name="is_active" value="on" />
                <p className="mb-3 text-[11.5px] text-muted">Đây là tài khoản của bạn: không tự đổi vai trò hoặc tự khóa được.</p>
              </>
            )}
            <button className="btn-main" style={{ width: "100%" }}>
              Lưu
            </button>
          </form>

          <form action={setUserPlanAction} className="form-box" style={{ margin: 0 }}>
            <input type="hidden" name="id" value={u.id} />
            <div className="form-title">Cấp gói</div>
            <div className="fg">
              <label htmlFor="d-plan">Gói</label>
              <select id="d-plan" name="plan" defaultValue={u.plan_slug}>
                {plans.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="fg">
              <label htmlFor="d-exp">Hết hạn vào ngày (tùy chọn)</label>
              <input id="d-exp" name="expires" type="date" defaultValue={u.plan_expires_at ? ymd(u.plan_expires_at) : ""} />
              <span className="text-[11px] text-muted">Để trống = không hết hạn. Hết hạn thì tài khoản tự về gói mặc định.</span>
            </div>
            <button className="btn-main" style={{ width: "100%" }}>
              Cấp gói
            </button>
          </form>

          <form action={setUserPasswordAction} className="form-box" style={{ margin: 0 }}>
            <input type="hidden" name="id" value={u.id} />
            <div className="form-title">Đặt lại mật khẩu</div>
            <div className="fg">
              <label htmlFor="d-pw">Mật khẩu mới (tối thiểu 8 ký tự)</label>
              <input id="d-pw" name="password" type="text" minLength={8} maxLength={72} autoComplete="off" required />
              <span className="text-[11px] text-muted">Người dùng bị đăng xuất khỏi mọi thiết bị. Hãy báo mật khẩu mới qua kênh riêng.</span>
            </div>
            <ConfirmSubmitButton className="btn-main" message={`Đặt mật khẩu mới cho ${u.email}? Người dùng sẽ bị đăng xuất khỏi mọi thiết bị.`}>
              Đặt mật khẩu
            </ConfirmSubmitButton>
          </form>
        </div>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="break-words text-ink2">{children}</dd>
    </div>
  );
}
