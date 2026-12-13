"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { completeOnboarding, skipOnboarding } from "@/lib/actions/onboarding";
import { ThemeToggle } from "@/components/shell/theme";
import { KernelMark } from "@/components/shell/kernel-mark";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/ui/cn";
import type { Language } from "@/types/interfaces";

const languages = ["english", "polish"] as const;

export function OnboardingScreen() {
  const t = useTranslations("Onboarding");
  const common = useTranslations("Common");
  const [nativeLanguage, setNativeLanguage] = useState<Language>("english");
  const [learningLanguage, setLearningLanguage] = useState<Language>("polish");
  const [state, formAction, isPending] = useActionState(completeOnboarding, undefined);
  const sameLanguage = nativeLanguage === learningLanguage;

  return (
    <div className="relative flex min-h-dvh flex-col bg-bg text-ink">
      <header className="relative z-10 flex h-16 items-center gap-4 border-b border-line bg-bg/80 px-4 backdrop-blur sm:px-6">
        <div className="flex shrink-0 items-center gap-2.5">
          <KernelMark className="h-8 w-8" />
          <span className="hidden font-semibold tracking-tight sm:inline">{t("brand")}</span>
        </div>
        <p className="flex-1 text-center font-mono text-[11px] tracking-wider text-faint uppercase">
          {t("step")}
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <form action={skipOnboarding}>
            <button type="submit" className="text-sm text-muted hover:text-ink">
              {t("skip")}
            </button>
          </form>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[880px] flex-1 px-4 pt-10 pb-10 sm:px-6 sm:pt-12">
        <p className="font-mono text-[11px] tracking-wider text-cyan uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-[34px]">{t("title")}</h1>
        <p className="mt-2 max-w-xl text-[15px] text-muted">{t("body")}</p>

        <form action={formAction} className="mt-8 space-y-7">
          <div>
            <label htmlFor="displayName" className="text-sm font-medium">
              {t("nameLabel")}
            </label>
            <input
              id="displayName"
              name="displayName"
              required
              maxLength={80}
              placeholder={t("namePlaceholder")}
              className="mt-1.5 h-11 w-full max-w-md rounded-lg border border-line bg-bg px-3.5 text-sm outline-none placeholder:text-faint focus:border-cyan focus:ring-4 focus:ring-cyan/15"
            />
          </div>

          <LanguageGroup
            legend={t("speak")}
            name="nativeLanguage"
            value={nativeLanguage}
            onChange={setNativeLanguage}
            labelFor={(language) => common(`language.${language}`)}
          />
          <LanguageGroup
            legend={t("learning")}
            name="learningLanguage"
            value={learningLanguage}
            onChange={setLearningLanguage}
            labelFor={(language) => common(`language.${language}`)}
          />

          {sameLanguage || state?.error ? (
            <p className="text-sm text-rose" role="alert">
              {sameLanguage ? t("errors.sameLanguage") : t(`errors.${state?.error ?? "name"}`)}
            </p>
          ) : null}

          <div className="flex justify-end border-t border-line pt-6">
            <Button type="submit" disabled={isPending || sameLanguage} className="h-11 rounded-lg px-5 font-semibold">
              {t("continue")}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
}

function LanguageGroup({
  legend,
  name,
  value,
  onChange,
  labelFor,
}: {
  legend: string;
  name: string;
  value: Language;
  onChange: (language: Language) => void;
  labelFor: (language: Language) => string;
}) {
  return (
    <fieldset>
      <legend className="mb-3 text-sm font-medium">{legend}</legend>
      <div className="grid grid-cols-2 gap-2 sm:max-w-md" role="radiogroup" aria-label={legend}>
        {languages.map((language) => {
          const selected = value === language;
          return (
            <button
              key={language}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(language)}
              className={cn(
                "flex h-14 items-center gap-3 rounded-xl border px-4 text-left",
                selected
                  ? "border-cyan/60 bg-cyan/10"
                  : "border-line bg-surface hover:border-faint",
              )}
            >
              <span
                className={cn(
                  "grid h-7 w-9 place-items-center rounded-md border font-mono text-[11px]",
                  selected ? "border-cyan/50 text-cyan" : "border-line text-muted",
                )}
              >
                {language === "english" ? "EN" : "PL"}
              </span>
              <span className={cn("text-sm", selected ? "font-medium" : "text-muted")}>
                {labelFor(language)}
              </span>
            </button>
          );
        })}
      </div>
      <input type="hidden" name={name} value={value} />
    </fieldset>
  );
}
