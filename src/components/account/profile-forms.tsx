"use client";

import { useActionState } from "react";
import { changePasswordAction, updateProfileAction, type AccountFormState } from "@/lib/actions/account";

/** Hồ sơ (tên hiển thị) + đổi mật khẩu. Dùng chung cho khu khách hàng (/tai-khoan/ho-so) và khu quản trị (/admin/ho-so). */
export function ProfileForms({ email, name }: { email: string; name: string }) {
  return (
    <div className="grid items-start gap-5 md:grid-cols-2" style={{ maxWidth: 900 }}>
      <ProfileForm email={email} name={name} />
      <PasswordForm />
    </div>
  );
}

function Flash({ state }: { state: AccountFormState }) {
  if (state.ok) return <p role="status" className="dash-flash">{state.message}</p>;
  if (state.error) return <p role="alert" className="dash-flash err">{state.error}</p>;
  return null;
}

function ProfileForm({ email, name }: { email: string; name: string }) {
  const [state, action, pending] = useActionState<AccountFormState, FormData>(updateProfileAction, {});
  const err = state.fieldErrors ?? {};
  return (
    <form action={action} className="form-box" style={{ margin: 0 }} noValidate>
      <div className="form-title">👤 Thông tin cá nhân</div>
      <Flash state={state} />
      <div className="fg">
        <label htmlFor="pf-email">Email đăng nhập</label>
        <input id="pf-email" value={email} readOnly disabled />
        <span className="text-[11px] text-muted">Email là tên đăng nhập nên không đổi được. Cần đổi email? Vui lòng liên hệ hỗ trợ.</span>
      </div>
      <div className="fg">
        <label htmlFor="pf-name">Họ tên hiển thị</label>
        <input id="pf-name" name="name" defaultValue={state.values?.name ?? name} maxLength={100} autoComplete="name" aria-invalid={Boolean(err.name)} />
        {err.name && <span className="fg-err">{err.name}</span>}
      </div>
      <button className="btn-main" disabled={pending} style={{ width: "100%" }}>
        {pending ? "Đang lưu…" : "Lưu thay đổi"}
      </button>
    </form>
  );
}

function PasswordForm() {
  const [state, action, pending] = useActionState<AccountFormState, FormData>(changePasswordAction, {});
  const err = state.fieldErrors ?? {};
  return (
    <form action={action} className="form-box" style={{ margin: 0 }} noValidate>
      <div className="form-title">🔑 Đổi mật khẩu</div>
      <Flash state={state} />
      <div className="fg">
        <label htmlFor="pw-old">Mật khẩu hiện tại</label>
        <input id="pw-old" name="old" type="password" autoComplete="current-password" aria-invalid={Boolean(err.old)} />
        {err.old && <span className="fg-err">{err.old}</span>}
      </div>
      <div className="fg">
        <label htmlFor="pw-new">Mật khẩu mới (tối thiểu 8 ký tự)</label>
        <input id="pw-new" name="password" type="password" autoComplete="new-password" aria-invalid={Boolean(err.password)} />
        {err.password && <span className="fg-err">{err.password}</span>}
      </div>
      <div className="fg">
        <label htmlFor="pw-confirm">Nhập lại mật khẩu mới</label>
        <input id="pw-confirm" name="confirm" type="password" autoComplete="new-password" aria-invalid={Boolean(err.confirm)} />
        {err.confirm && <span className="fg-err">{err.confirm}</span>}
      </div>
      <button className="btn-main" disabled={pending} style={{ width: "100%" }}>
        {pending ? "Đang đổi…" : "Đổi mật khẩu"}
      </button>
      <p className="mt-3 text-[11.5px] text-muted">Đổi mật khẩu xong, các thiết bị khác sẽ bị đăng xuất; thiết bị này giữ nguyên.</p>
    </form>
  );
}
