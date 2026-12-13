"use client";

import { ChevronRight, Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/ui/cn";
import type { HomeSet } from "./model";

export function FolderMark({ title, tone }: { title: string | null; tone: string }) {
  if (!title) {
    return null;
  }

  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted">
      <span className={cn("h-1.5 w-1.5 rounded-full", tone)} />
      {title}
    </span>
  );
}

export function ContinueCard({ set, tone }: { set: HomeSet; tone: string }) {
  const t = useTranslations("DashboardPage");

  return (
    <a
      href={`${set.href}/study`}
      className="flex items-center gap-4 rounded-xl border border-line bg-surface p-5 hover:bg-raised"
    >
      <div className="min-w-0 flex-1">
        <FolderMark title={set.folderTitle} tone={tone} />
        <p className="mt-2 truncate text-lg font-medium tracking-tight">{set.title}</p>
        {set.description ? (
          <p className="mt-1 line-clamp-2 text-sm text-muted">{set.description}</p>
        ) : null}
        <p className="mt-3 font-mono text-[11px] text-faint">
          {t("terms", { count: set.termCount })}
          {set.dueCount > 0 ? ` · ${t("dueOnSet", { count: set.dueCount })}` : ""}
        </p>
      </div>
      <span className="inline-flex h-9 shrink-0 items-center gap-2 rounded-md bg-cyan px-3 text-sm font-medium text-onaccent">
        <Play className="h-3.5 w-3.5" />
        {t("study")}
      </span>
    </a>
  );
}

export function RecentCard({ set, tone }: { set: HomeSet; tone: string }) {
  const t = useTranslations("DashboardPage");

  return (
    <a
      href={set.href}
      className="flex min-h-[148px] flex-col rounded-xl border border-line bg-surface p-5 hover:bg-raised"
    >
      <FolderMark title={set.folderTitle} tone={tone} />
      <p className="mt-3 truncate text-[16px] font-medium tracking-tight">{set.title}</p>
      {set.description ? (
        <p className="mt-1 line-clamp-2 text-sm text-muted">{set.description}</p>
      ) : null}
      <p className="mt-auto pt-4 font-mono text-[11px] text-faint">
        {t("terms", { count: set.termCount })}
        {set.dueCount > 0 ? ` · ${t("dueOnSet", { count: set.dueCount })}` : ""}
      </p>
    </a>
  );
}

export function SetRow({
  set,
  tone,
  href,
}: {
  set: HomeSet;
  tone: string;
  href?: string;
}) {
  const t = useTranslations("DashboardPage");
  const meta = [
    t("terms", { count: set.termCount }),
    set.dueCount > 0 ? t("dueOnSet", { count: set.dueCount }) : null,
    set.folderTitle,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <a href={href ?? set.href} className="flex items-center gap-3 py-3">
      <span className={cn("h-2 w-2 shrink-0 rounded-full", tone)} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{set.title}</span>
        <span className="mt-0.5 block truncate font-mono text-[11px] text-faint">{meta}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
    </a>
  );
}
