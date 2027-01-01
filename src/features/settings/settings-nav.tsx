"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Bell, BookOpen, Languages, Link2, SlidersHorizontal, User, UserRound } from "lucide-react";
import { cn } from "@/lib/ui/cn";

const sections = [
  { href: "/dashboard/settings/profile", key: "profile", icon: UserRound },
  { href: "/dashboard/settings/languages", key: "languages", icon: Languages },
  { href: "/dashboard/settings/study", key: "study", icon: BookOpen },
  { href: "/dashboard/settings/appearance", key: "appearance", icon: SlidersHorizontal },
  { href: "/dashboard/settings/reminders", key: "reminders", icon: Bell },
  { href: "/dashboard/settings/account", key: "account", icon: User },
  { href: "/dashboard/settings/connections", key: "connections", icon: Link2 },
] as const;

export function SettingsNav() {
  const pathname = usePathname();
  const t = useTranslations("SettingsPage");

  return (
    <nav
      aria-label={t("navLabel")}
      className="-mx-4 flex gap-1 overflow-x-auto px-4 text-sm md:sticky md:top-24 md:mx-0 md:flex-col md:self-start md:px-0"
    >
      {sections.map((section) => {
        const Icon = section.icon;
        const active = pathname === section.href;

        return (
          <a
            key={section.href}
            href={section.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2.5 rounded-md px-3 py-2",
              active ? "bg-raised font-medium text-ink" : "text-muted hover:text-ink",
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            {t(`nav.${section.key}`)}
          </a>
        );
      })}
    </nav>
  );
}
