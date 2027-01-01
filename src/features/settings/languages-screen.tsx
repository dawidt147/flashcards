"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { saveLanguages } from "@/lib/actions/settings";
import { setAppLocale } from "@/lib/actions/studySettings";
import { SettingsSection } from "@/features/settings/settings-section";
import { Button } from "@/components/ui/button";
import type { Language } from "@/types/interfaces";

export function LanguagesScreen({
  appLocale,
  nativeLanguage,
  learningLanguage,
}: {
  appLocale: "en" | "pl";
  nativeLanguage: Language;
  learningLanguage: Language;
}) {
  const t = useTranslations("SettingsPage");
  const languages = useTranslations("Common");
  const router = useRouter();
  const [locale, setLocale] = useState<"en" | "pl">(appLocale);
  const [localePending, startLocaleTransition] = useTransition();
  const [native, setNative] = useState<Language>(nativeLanguage);
  const [learning, setLearning] = useState<Language>(learningLanguage);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  function onLocaleChange(nextLocale: "en" | "pl") {
    setLocale(nextLocale);
    startLocaleTransition(async () => {
      await setAppLocale(nextLocale);
      router.refresh();
    });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await saveLanguages({ nativeLanguage: native, learningLanguage: learning });
    setPending(false);

    if (!result.ok) {
      setSaved(false);
      setError(t(`errors.${result.error}`));
      return;
    }

    setSaved(true);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <SettingsSection title={t("interfaceLanguageTitle")} body={t("interfaceLanguageBody")}>
        <div className="max-w-xs">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{t("interfaceLanguageLabel")}</span>
            <select
              value={locale}
              disabled={localePending}
              onChange={(event) => onLocaleChange(event.target.value as "en" | "pl")}
              className="bg-bg"
            >
              <option value="en">English</option>
              <option value="pl">Polski</option>
            </select>
          </label>
        </div>
      </SettingsSection>

      <SettingsSection title={t("languagesTitle")} body={t("languagesBody")}>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">{t("native")}</span>
              <LanguageSelect
                value={native}
                onChange={(value) => {
                  setSaved(false);
                  setNative(value);
                }}
                english={languages("language.english")}
                polish={languages("language.polish")}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">{t("learning")}</span>
              <LanguageSelect
                value={learning}
                onChange={(value) => {
                  setSaved(false);
                  setLearning(value);
                }}
                english={languages("language.english")}
                polish={languages("language.polish")}
              />
            </label>
          </div>
          {error ? <p className="text-sm text-rose">{error}</p> : null}
          {saved ? <p className="text-sm text-mint">{t("saved")}</p> : null}
          <div className="flex justify-end">
            <Button type="submit" disabled={pending}>
              {pending ? t("saving") : t("save")}
            </Button>
          </div>
        </form>
      </SettingsSection>
    </div>
  );
}

function LanguageSelect({
  value,
  onChange,
  english,
  polish,
}: {
  value: Language;
  onChange: (value: Language) => void;
  english: string;
  polish: string;
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value as Language)}
      className="bg-bg"
    >
      <option value="english">{english}</option>
      <option value="polish">{polish}</option>
    </select>
  );
}
