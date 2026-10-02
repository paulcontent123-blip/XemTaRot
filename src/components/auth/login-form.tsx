"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction, type LoginState } from "@/lib/actions/auth";

export function LoginForm({ next, resetDone }: { next?: string; resetDone?: boolean }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});

  return (
    <form action={action}>
      {resetDone && (
        <p role="status" className="mb-3 text-center text-[13px] text-muted">
          ✅ Đã đặt lại mật khẩu. Vui lòng đăng nhập bằng mật khẩu mới.
        </p>
      )}
      {next && <input type="hidden" name="next" value={next} />}
      <div className="fg">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required autoComplete="username" defaultValue={state.email} placeholder="email@gmail.com" />
      </div>
      <div className="fg" style={{ marginBottom: 14 }}>
        <label htmlFor="password">Mật khẩu</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" placeholder="••••••••" />
        <div className="mt-1 text-right text-[12.5px]">
          <Link href="/quen-mat-khau" className="text-ora underline">
            Quên mật khẩu?
          </Link>
        </div>
      </div>
      {state.error && (
        <p role="alert" className="form-alert">
          ❌ {state.error}
        </p>
      )}
      <button disabled={pending} className="submit-btn">
        {pending ? "Đang đăng nhập…" : "Đăng nhập →"}
      </button>
      <div className="auth-note">
        Chưa có tài khoản? <Link href="/dang-ky">Đăng ký miễn phí</Link>
      </div>
    </form>
  );
}
