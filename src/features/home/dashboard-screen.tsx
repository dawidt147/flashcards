"use client";

import { useLocale, useTranslations } from "next-intl";
import { EmptyState } from "@/components/ui/empty-state";
import { QueuePanel } from "./queue-panel";
import { ContinueCard, RecentCard } from "./set-card";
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

export function DashboardScreen({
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
    <div className="hidden lg:block">
      <header className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] tracking-wider text-faint uppercase">
            {now ? formatStamp(now, locale) : "\u00a0"}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            {now && name ? t(greetingKey(now), { name }) : name || t("today")}
          </h1>
        </div>
        {languagePair ? (
          <span className="rounded-full border border-line px-3 py-1 font-mono text-[11px] text-muted">
            {languagePair}
          </span>
        ) : null}
      </header>

      <QueuePanel dueCount={dueCount} dueByFolder={dueByFolder} />

      {sets.length === 0 ? (
        <div className="mt-8">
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
          <section className="mt-8">
            <h2 className="text-sm font-medium">{t("continue")}</h2>
            <div className="mt-3">
              {featured ? (
                <ContinueCard set={featured} tone={toneFor(featured)} />
              ) : (
                <EmptyState title={t("continueEmptyTitle")} body={t("continueEmptyBody")} />
              )}
            </div>
          </section>

          <section className="mt-8">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-medium">{t("recent")}</h2>
              <a href="/dashboard/library" className="text-sm text-muted hover:text-ink">
                {t("library")}
              </a>
            </div>
            {recent.length > 0 ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {recent.map((set) => (
                  <RecentCard key={set.id} set={set} tone={toneFor(set)} />
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">{t("recentRest")}</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
