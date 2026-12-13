"use client";

import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { useTheme, type ThemePreference } from "@/components/shell/theme";
import { SettingsSection } from "@/features/settings/settings-section";
import { cn } from "@/lib/ui/cn";

const options: ThemePreference[] = ["dark", "light", "system"];

export function AppearanceScreen() {
  const t = useTranslations("SettingsPage");
  const { preference, setTheme } = useTheme();

  return (
    <SettingsSection title={t("appearanceTitle")} body={t("appearanceBody")}>
      <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label={t("appearanceTitle")}>
        {options.map((option) => {
          const selected = preference === option;

          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setTheme(option)}
              className={cn(
                "overflow-hidden rounded-xl border text-left",
                selected ? "border-cyan" : "border-line",
              )}
            >
              <ThemePreview option={option} />
              <span className="flex items-center justify-between px-3 py-2 text-sm">
                {t(`themes.${option}`)}
                {selected ? <Check className="h-3.5 w-3.5 text-cyan" /> : <span className="h-3.5 w-3.5" />}
              </span>
            </button>
          );
        })}
      </div>
    </SettingsSection>
  );
}

function ThemePreview({ option }: { option: ThemePreference }) {
  if (option === "system") {
    return (
      <div className="flex h-20">
        <div className="flex-1 bg-[#f4f6fa] p-2.5">
          <div className="h-2 w-6 rounded bg-[#0684a8]" />
          <div className="mt-2 h-10 rounded-l-md border border-r-0 border-[#dce1eb] bg-white" />
        </div>
        <div className="flex-1 bg-[#090d17] py-2.5 pr-2.5">
          <div className="mt-4 h-10 rounded-r-md border border-l-0 border-[#222a40] bg-[#0e1320]" />
        </div>
      </div>
    );
  }

  const dark = option === "dark";

  return (
    <div className={cn("h-20 p-2.5", dark ? "bg-[#090d17]" : "bg-[#f4f6fa]")}>
      <div className={cn("h-2 w-10 rounded", dark ? "bg-[#5edcf0]" : "bg-[#0684a8]")} />
      <div
        className={cn(
          "mt-2 h-10 rounded-md border",
          dark ? "border-[#222a40] bg-[#0e1320]" : "border-[#dce1eb] bg-white",
        )}
      />
    </div>
  );
}
