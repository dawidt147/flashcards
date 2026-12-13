import { redirect } from "next/navigation";
import { AccountScreen } from "@/features/settings/account-screen";
import { getSettingsAccount } from "@/lib/actions/settings";

export default async function AccountSettingsPage() {
  const account = await getSettingsAccount();

  if (!account) {
    redirect("/login");
  }

  return <AccountScreen email={account.email} source={account.source} />;
}
