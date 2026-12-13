import { getTranslations } from "next-intl/server";
import { SettingsNav } from "@/features/settings/settings-nav";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("SettingsPage");

  return (
    <div>
      <p className="mb-1.5 font-mono text-[11px] tracking-wider text-faint uppercase">{t("eyebrow")}</p>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{t("title")}</h1>
      <p className="mt-1 text-muted">{t("intro")}</p>
      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-[200px_minmax(0,1fr)] lg:gap-8">
        <SettingsNav />
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
