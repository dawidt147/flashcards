"use client";

import { useMemo, useSyncExternalStore } from "react";

export type HomeSet = {
  id: string;
  title: string;
  description: string;
  termCount: number;
  dueCount: number;
  href: string;
  folderTitle: string | null;
};

export type DueFolder = {
  title: string;
  count: number;
};

export const setTones = ["bg-mint", "bg-cyan", "bg-violet", "bg-amber", "bg-rose"] as const;

export function continueSet(sets: HomeSet[]) {
  return sets.find((set) => set.termCount > 0) ?? null;
}

export function recentSets(sets: HomeSet[], featured: HomeSet | null) {
  if (!featured) {
    return sets;
  }

  return sets.filter((set) => set.id !== featured.id);
}

const emptySubscribe = () => () => {};

export function useLocalNow() {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  return useMemo(() => (mounted ? new Date() : null), [mounted]);
}

export function greetingKey(date: Date) {
  const hour = date.getHours();

  if (hour < 12) {
    return "greetingMorning" as const;
  }

  if (hour < 18) {
    return "greetingAfternoon" as const;
  }

  return "greetingEvening" as const;
}

export function formatStamp(date: Date, locale: string) {
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short" }).format(date);
  const day = new Intl.DateTimeFormat(locale, { day: "numeric" }).format(date);
  const month = new Intl.DateTimeFormat(locale, { month: "short" }).format(date);
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(date);

  return `${weekday} · ${day} ${month} · ${time}`;
}
