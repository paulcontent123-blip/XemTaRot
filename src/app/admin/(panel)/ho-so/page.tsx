import { DashTopbar } from "@/components/account-shell";
import { ProfileForms } from "@/components/account/profile-forms";
import { requireStaff } from "@/lib/auth";

export const metadata = { title: "Hồ sơ & mật khẩu" };

/** Admin và biên tập viên tự đổi tên / mật khẩu của mình. */
export default async function AdminProfilePage() {
  const session = await requireStaff();
  return (
    <>
      <DashTopbar title="👤 Hồ sơ & mật khẩu" />
      <ProfileForms email={session.email} name={session.displayName ?? ""} />
    </>
  );
}
