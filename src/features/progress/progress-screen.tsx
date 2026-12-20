"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { EmptyState } from "@/components/ui/empty-state";

export type ProgressSession = {
  id: string;
  title: string;
  href: string;
  at: number;
  elapsedMs: number;
  cardCount: number;
  again: number;
  hard: number;
  good: number;
  easy: number;
};

const gradeKeys = ["again", "hard", "good", "easy"] as const;

function dateKey(time: number) {
  const date = new Date(time);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function activityDays(sessions: ProgressSession[]) {
  const counts = new Map<string, number>();

  for (const session of sessions) {
    const key = dateKey(session.at);
    counts.set(key, (counts.get(key) ?? 0) + session.cardCount);
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(today.getDate() - today.getDay() - 15 * 7);

  const days: Array<{ key: string; count: number; label: string }> = [];
  for (const cursor = new Date(start); cursor <= today; cursor.setDate(cursor.getDate() + 1)) {
    const key = dateKey(cursor.getTime());
    days.push({
      key,
      count: counts.get(key) ?? 0,
      label: cursor.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }),
    });
  }

  return days;
}

function level(count: number) {
  if (count <= 0) {
    return "bg-raised";
  }
  if (count === 1) {
    return "bg-cyan/35";
  }
  if (count < 5) {
    return "bg-cyan/70";
  }
  return "bg-cyan";
}

function formatDuration(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    return `${hours}h ${minutes % 60}m`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

const emptySubscribe = () => () => {};

export function ProgressScreen({ sessions }: { sessions: ProgressSession[] }) {
  const t = useTranslations("ProgressPage");
  const locale = useLocale();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const days = useMemo(() => (mounted ? activityDays(sessions) : []), [mounted, sessions]);
  const cards = sessions.reduce((sum, session) => sum + session.cardCount, 0);
  const elapsed = sessions.reduce((sum, session) => sum + session.elapsedMs, 0);
  const activeDays = mounted ? new Set(sessions.map((session) => dateKey(session.at))).size : null;

  return (
    <div>
      <p className="font-mono text-[11px] tracking-wider text-faint uppercase">{t("eyebrow")}</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight lg:text-[28px]">{t("title")}</h1>

      {sessions.length === 0 ? (
        <div className="mt-6">
          <EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
        </div>
      ) : (
        <>
          <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={t("sessions")} value={String(sessions.length)} />
            <Stat label={t("cards")} value={String(cards)} />
            <Stat label={t("time")} value={formatDuration(elapsed)} />
            <Stat label={t("days")} value={activeDays === null ? "–" : String(activeDays)} />
          </section>

          <section className="mt-6 rounded-xl border border-line bg-surface p-4 sm:p-5">
            <h2 className="font-semibold tracking-tight">{t("activity")}</h2>
            <p className="mt-1 text-sm text-muted">{t("activityBody")}</p>
            <div className="mt-4 overflow-x-auto">
              <div
                className="grid w-max grid-flow-col grid-rows-7 gap-[3px]"
                role="grid"
                aria-label={t("activity")}
              >
                {days.map((day) => (
                  <span
                    key={day.key}
                    title={t("dayCount", { date: day.label, count: day.count })}
                    className={`h-[11px] w-[11px] rounded-[3px] ${level(day.count)}`}
                  />
                ))}
              </div>
            </div>
            <p className="mt-3 flex items-center justify-end gap-1.5 font-mono text-[10px] text-faint">
              {t("less")}
              <span className="h-[11px] w-[11px] rounded-[3px] bg-raised" />
              <span className="h-[11px] w-[11px] rounded-[3px] bg-cyan/35" />
              <span className="h-[11px] w-[11px] rounded-[3px] bg-cyan/70" />
              <span className="h-[11px] w-[11px] rounded-[3px] bg-cyan" />
              {t("more")}
            </p>
          </section>

          <section className="mt-6">
            <h2 className="font-semibold tracking-tight">{t("recent")}</h2>
            <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
              {sessions.map((session) => (
                <li key={session.id}>
                  <a href={session.href} className="block px-4 py-3 hover:bg-raised">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="truncate font-medium">{session.title}</p>
                      <p className="shrink-0 font-mono text-[11px] text-faint">
                        {mounted
                          ? new Date(session.at).toLocaleString(locale, {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : ""}
                      </p>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-muted">
                      {t("cardsCount", { count: session.cardCount })}
                      {" · "}
                      {formatDuration(session.elapsedMs)}
                      {" · "}
                      {gradeKeys
                        .filter((grade) => session[grade] > 0)
                        .map((grade) => `${t(grade)} ${session[grade]}`)
                        .join(" · ")}
                    </p>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-4">
      <p className="font-mono text-[10px] tracking-wider text-faint uppercase">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}
