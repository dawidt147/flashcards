"use client";

import { useLocale, useTranslations } from "next-intl";
import { EmptyState } from "@/components/ui/empty-state";
import { QueuePanel } from "./queue-panel";
import { SetRow } from "./set-card";
import {
  continueSet,
  formatStamp,
  greetingKey,
  recentSets,
  setTones,
  useLocalNow,
  type DueFolder,
  type HomeSet,
} from "./model";

export function TodayScreen({
  name,
  languagePair,
  dueCount,
  dueByFolder,
  sets,
}: {
  name: string;
  languagePair: string | null;
  dueCount: number;
  dueByFolder: DueFolder[];
  sets: HomeSet[];
}) {
  const t = useTranslations("DashboardPage");
  const locale = useLocale();
  const now = useLocalNow();
  const featured = continueSet(sets);
  const recent = recentSets(sets, featured);
  const toneFor = (set: HomeSet) => setTones[sets.findIndex((item) => item.id === set.id) % setTones.length];

  return (
    <div className="lg:hidden">
      <p className="font-mono text-[11px] tracking-wider text-faint uppercase">
        {now ? formatStamp(now, locale) : "\u00a0"}
      </p>
      <div className="mt-2 flex items-end justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">{t("today")}</h1>
        {languagePair ? (
          <span className="mb-1 shrink-0 rounded-full border border-line px-2.5 py-1 font-mono text-[11px] text-muted">
            {languagePair}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-muted">
        {now && name ? t(greetingKey(now), { name }) : name}
      </p>

      <QueuePanel dueCount={dueCount} dueByFolder={dueByFolder} />

      {sets.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title={t("noSetsTitle")}
            body={t("noSetsBody")}
            action={
              <a
                href="/dashboard/create-set"
                className="inline-flex h-9 items-center rounded-md bg-cyan px-3 text-sm font-medium text-onaccent"
              >
                {t("newSet")}
              </a>
            }
          />
        </div>
      ) : (
        <>
          <section className="mt-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-medium">{t("continue")}</h2>
              <a href="/dashboard/library" className="text-sm text-cyan">
                {t("seeAll")}
              </a>
            </div>
            <div className="mt-2">
              {featured ? (
                <SetRow set={featured} tone={toneFor(featured)} href={`${featured.href}/study`} />
              ) : (
                <EmptyState title={t("continueEmptyTitle")} body={t("continueEmptyBody")} />
              )}
            </div>
          </section>

          <section className="mt-4">
            <h2 className="text-sm font-medium">{t("recent")}</h2>
            {recent.length > 0 ? (
              <div className="mt-1 divide-y divide-line">
                {recent.map((set) => (
                  <SetRow key={set.id} set={set} tone={toneFor(set)} />
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted">{t("recentRest")}</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
