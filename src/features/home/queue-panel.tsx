"use client";

import { useEffect } from "react";
import { Play } from "lucide-react";
import { useTranslations } from "next-intl";
import type { DueFolder } from "./model";

export function ReviewHotkey({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled) {
      return;
    }

    function onKey(event: KeyboardEvent) {
      if (event.key !== "r" && event.key !== "R") {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target;
      if (target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      window.location.assign("/dashboard/review");
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);

  return null;
}

export function QueuePanel({
  dueCount,
  dueByFolder,
}: {
  dueCount: number;
  dueByFolder: DueFolder[];
}) {
  const t = useTranslations("DashboardPage");

  return (
    <section className="mt-5 rounded-2xl border border-line bg-surface p-5 lg:mt-6 lg:p-6">
      <p className="font-mono text-[11px] tracking-wider text-cyan uppercase">{t("queue")}</p>
      <p className="mt-3 flex items-baseline gap-3 lg:mt-4">
        <span className="text-5xl font-semibold tracking-tight">{dueCount}</span>
        <span className="text-base text-muted lg:text-lg">{t("dueLabel")}</span>
      </p>
      <p className="mt-3 max-w-lg text-sm text-muted">{dueCount > 0 ? t("dueReady") : t("dueBody")}</p>
      {dueByFolder.length > 0 ? (
        <ul className="mt-4 grid max-w-md grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
          {dueByFolder.map((folder) => (
            <li key={folder.title} className="flex items-center justify-between gap-3">
              <span className="truncate">{folder.title}</span>
              <span className="font-mono text-[11px] text-cyan">{t("dueOnSet", { count: folder.count })}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {dueCount > 0 ? (
        <a
          href="/dashboard/review"
          className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan text-base font-semibold text-onaccent hover:brightness-110 sm:w-auto sm:px-5"
        >
          <Play className="h-3.5 w-3.5" />
          {t("startReview")}
          <kbd className="hidden rounded bg-onaccent/15 px-1.5 py-0.5 font-mono text-[10px] font-medium lg:inline">R</kbd>
        </a>
      ) : null}
    </section>
  );
}
