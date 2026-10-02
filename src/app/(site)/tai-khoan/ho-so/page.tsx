import { DashTopbar } from "@/components/account-shell";
import { ProfileForms } from "@/components/account/profile-forms";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Hồ sơ & mật khẩu" };

export default async function ProfilePage() {
  const session = await requireUser();
  return (
    <>
      <DashTopbar title="👤 Hồ sơ & mật khẩu" />
      <ProfileForms email={session.email} name={session.displayName ?? ""} />
    </>
  );
}
