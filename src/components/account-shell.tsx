import { DashNav, type DashNavItem } from "@/components/account/dash-nav";
import { logoutAction } from "@/lib/actions/auth";
import { ROLE_LABEL, type Role, type Session } from "@/lib/auth";

export type { DashNavItem as NavItem };

const AVATAR: Record<Role, string> = { admin: "⚙️", editor: "✍️", user: "🔮" };

/** Khung dashboard theo thiết kế gốc: sidebar tối (avatar · tên · menu · đăng xuất) + vùng nội dung. */
export function AccountShell({
  session,
  nav,
  children,
}: {
  session: Session & { role: Role };
  nav: DashNavItem[];
  children: React.ReactNode;
}) {
  return (
    <div className="dash-wrap">
      <aside className="dash-sidebar">
        <div className="dash-sidebar-user">
          <div className="dash-avatar">{AVATAR[session.role]}</div>
          <div className="min-w-0">
            <div className="dash-uname">{session.displayName ?? session.email}</div>
            <div className="dash-urole">
              {ROLE_LABEL[session.role]} · {session.email}
            </div>
          </div>
        </div>
        <DashNav items={nav} />
        <form action={logoutAction} className="contents">
          <button className="dash-logout">↩ Đăng xuất</button>
        </form>
      </aside>
      <div className="dash-main">{children}</div>
    </div>
  );
}

/** Thanh tiêu đề đầu mỗi trang dashboard. */
export function DashTopbar({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="dash-topbar">
      <h1 className="dash-title">{title}</h1>
      {children}
    </div>
  );
}

/** Ô thống kê (thiết kế gốc: .dcard). */
export function StatCard({ icon, label, value, sub, color }: { icon: string; label: string; value: React.ReactNode; sub?: React.ReactNode; color?: string }) {
  return (
    <div className="dcard">
      <div className="dcard-ico">{icon}</div>
      <div className="dcard-l">{label}</div>
      <div className="dcard-v" style={color ? { color } : undefined}>
        {value}
      </div>
      {sub && <div className="dcard-sub">{sub}</div>}
    </div>
  );
}
