"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { updateStudySettings } from "@/lib/actions/studySettings";
import type { StudySettingsValue } from "@/lib/convex/studySettings";
import { Button } from "@/components/ui/button";
import { SettingsSection } from "./settings-section";

const lessonSizes = [10, 15, 20, 30, 50];
const newCardBudgets = [0, 5, 10, 15, 20];
const retentionLevels = [
  { value: 0.85, key: "retention85" },
  { value: 0.9, key: "retention90" },
  { value: 0.95, key: "retention95" },
] as const;

export function StudySettingsScreen({
  initialSettings,
}: {
  initialSettings: StudySettingsValue;
}) {
  const t = useTranslations("SettingsPage.study");
  const router = useRouter();
  const [cardsPerLesson, setCardsPerLesson] = useState(initialSettings.cardsPerLesson);
  const [newCardsPerLesson, setNewCardsPerLesson] = useState(initialSettings.newCardsPerLesson);
  const [defaultPromptSide, setDefaultPromptSide] = useState<"term" | "definition">(
    initialSettings.defaultPromptSide,
  );
  const [showIntervalPreviews, setShowIntervalPreviews] = useState(
    initialSettings.showIntervalPreviews,
  );
  const [requeueAgain, setRequeueAgain] = useState(initialSettings.requeueAgain);
  const [targetRetention, setTargetRetention] = useState(initialSettings.targetRetention);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setStatus(null);
    setError(null);
    startTransition(async () => {
      const res = await updateStudySettings({
        cardsPerLesson,
        newCardsPerLesson: Math.min(newCardsPerLesson, cardsPerLesson),
        defaultPromptSide,
        showIntervalPreviews,
        requeueAgain,
        targetRetention,
      });
      if (res.ok) {
        setStatus(t("saved"));
        router.refresh();
      } else {
        setError(t("saveError"));
      }
    });
  }

  return (
    <SettingsSection title={t("title")} body={t("body")}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{t("cardsPerLesson")}</span>
            <select
              value={cardsPerLesson}
              onChange={(event) => {
                const next = Number(event.target.value);
                setCardsPerLesson(next);
                if (newCardsPerLesson > next) {
                  setNewCardsPerLesson(next);
                }
              }}
              className="bg-bg"
            >
              {lessonSizes.map((size) => (
                <option key={size} value={size}>
                  {t("cardsCount", { count: size })}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{t("newCardsPerLesson")}</span>
            <select
              value={Math.min(newCardsPerLesson, cardsPerLesson)}
              onChange={(event) => setNewCardsPerLesson(Number(event.target.value))}
              className="bg-bg"
            >
              {newCardBudgets
                .filter((n) => n <= cardsPerLesson)
                .map((count) => (
                  <option key={count} value={count}>
                    {count === 0 ? t("noNewCards") : t("newCardsCount", { count })}
                  </option>
                ))}
            </select>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{t("defaultPromptSide")}</span>
            <select
              value={defaultPromptSide}
              onChange={(event) =>
                setDefaultPromptSide(event.target.value as "term" | "definition")
              }
              className="bg-bg"
            >
              <option value="term">{t("termFirst")}</option>
              <option value="definition">{t("definitionFirst")}</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{t("targetRetention")}</span>
            <select
              value={targetRetention}
              onChange={(event) => setTargetRetention(Number(event.target.value))}
              className="bg-bg"
            >
              {retentionLevels.map((level) => (
                <option key={level.value} value={level.value}>
                  {t(level.key)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex items-center justify-between gap-4 rounded-lg border border-line bg-bg px-3.5 py-3">
          <div>
            <p className="text-sm font-medium">{t("showIntervalPreviews")}</p>
            <p className="text-xs text-muted">{t("showIntervalPreviewsHint")}</p>
          </div>
          <input
            type="checkbox"
            checked={showIntervalPreviews}
            onChange={(event) => setShowIntervalPreviews(event.target.checked)}
            className="h-4 w-4 accent-cyan"
          />
        </label>

        <label className="flex items-center justify-between gap-4 rounded-lg border border-line bg-bg px-3.5 py-3">
          <div>
            <p className="text-sm font-medium">{t("requeueAgain")}</p>
            <p className="text-xs text-muted">{t("requeueAgainHint")}</p>
          </div>
          <input
            type="checkbox"
            checked={requeueAgain}
            onChange={(event) => setRequeueAgain(event.target.checked)}
            className="h-4 w-4 accent-cyan"
          />
        </label>

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending}>
            {t("save")}
          </Button>
          {status ? <p className="text-sm text-mint">{status}</p> : null}
          {error ? <p className="text-sm text-rose">{error}</p> : null}
        </div>
      </form>
    </SettingsSection>
  );
}
