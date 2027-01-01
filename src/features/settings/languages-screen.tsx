"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { saveLanguages } from "@/lib/actions/settings";
import { SettingsSection } from "@/features/settings/settings-section";
import { Button } from "@/components/ui/button";
import type { Language } from "@/types/interfaces";

export function LanguagesScreen({
  nativeLanguage,
  learningLanguage,
}: {
  nativeLanguage: Language;
  learningLanguage: Language;
}) {
  const t = useTranslations("SettingsPage");
  const languages = useTranslations("Common");
  const router = useRouter();
  const [native, setNative] = useState<Language>(nativeLanguage);
  const [learning, setLearning] = useState<Language>(learningLanguage);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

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
