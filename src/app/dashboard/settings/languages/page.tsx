import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LanguagesScreen } from "@/features/settings/languages-screen";
import { getSettingsAccount } from "@/lib/actions/settings";

export default async function LanguageSettingsPage() {
  const account = await getSettingsAccount();

  if (!account) {
    redirect("/login");
  }

  const store = await cookies();
  const locale = store.get("locale")?.value === "pl" ? "pl" : "en";

  return (
    <LanguagesScreen
      appLocale={locale}
      nativeLanguage={account.nativeLanguage}
      learningLanguage={account.learningLanguage}
    />
  );
}
