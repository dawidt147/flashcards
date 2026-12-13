import { redirect } from "next/navigation";
import { LanguagesScreen } from "@/features/settings/languages-screen";
import { getSettingsAccount } from "@/lib/actions/settings";

export default async function LanguageSettingsPage() {
  const account = await getSettingsAccount();

  if (!account) {
    redirect("/login");
  }

  return (
    <LanguagesScreen nativeLanguage={account.nativeLanguage} learningLanguage={account.learningLanguage} />
  );
}
