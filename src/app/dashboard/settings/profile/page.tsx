import { redirect } from "next/navigation";
import { ProfileScreen } from "@/features/settings/profile-screen";
import { getSettingsAccount } from "@/lib/actions/settings";

export default async function ProfileSettingsPage() {
  const account = await getSettingsAccount();

  if (!account) {
    redirect("/login");
  }

  return (
    <ProfileScreen
      displayName={account.displayName}
      userName={account.userName}
      email={account.email}
      avatarUrl={account.avatarUrl}
      googleAvatarUrl={account.googleAvatarUrl}
    />
  );
}
