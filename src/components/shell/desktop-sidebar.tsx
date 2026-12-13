"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ChartLine,
  Layers,
  LayoutDashboard,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { signOut } from "next-auth/react";
import { KernelMark } from "@/components/shell/kernel-mark";
import { ThemeToggle } from "@/components/shell/theme";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import {
  displayName,
  initial,
  subjectColors,
  type ShellUser,
} from "@/components/shell/model";
import { cn } from "@/lib/ui/cn";
import type { Folder } from "@/types/interfaces";

type DesktopSidebarProps = {
  folders: Folder[];
  user: ShellUser;
  accountOpen: boolean;
  onToggleAccount: () => void;
  onCreateFolder: () => void;
};

export function DesktopSidebar({
  folders,
  user,
  accountOpen,
  onToggleAccount,
  onCreateFolder,
}: DesktopSidebarProps) {
  const pathname = usePathname();
  const folderSlug = useSearchParams().get("folder");
  const t = useTranslations("Shell");
  const name = displayName(user);
  const homeActive = pathname === "/dashboard";
  const libraryActive = pathname.startsWith("/dashboard/library");
  const searchActive = pathname.startsWith("/dashboard/search");
  const progressActive = pathname.startsWith("/dashboard/progress");

  return (
    <aside className="sticky top-0 z-30 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
      <div className="flex h-16 items-center gap-3 border-b border-line px-5">
        <KernelMark />
        <div>
          <div className="leading-none font-semibold tracking-tight">{t("brand")}</div>
          <div className="mt-1 font-mono text-[10px] tracking-wider text-faint uppercase">
            {t("brandTagline")}
          </div>
        </div>
      </div>

      <nav className="space-y-0.5 px-3 pt-4 text-sm">
        <Link
          href="/dashboard"
          aria-current={homeActive ? "page" : undefined}
          className={navClass(homeActive)}
        >
          <LayoutDashboard className={cn("h-4 w-4", homeActive && "text-cyan")} />
          {t("home")}
        </Link>
        <Link
          href="/dashboard/library"
          aria-current={libraryActive ? "page" : undefined}
          className={navClass(libraryActive)}
        >
          <Layers className="h-4 w-4" />
          {t("library")}
        </Link>
        <Link
          href="/dashboard/search"
          aria-current={searchActive ? "page" : undefined}
          className={navClass(searchActive)}
        >
          <Search className={cn("h-4 w-4", searchActive && "text-cyan")} />
          {t("search")}
        </Link>
        <Link
          href="/dashboard/progress"
          aria-current={progressActive ? "page" : undefined}
          className={navClass(progressActive)}
        >
          <ChartLine className={cn("h-4 w-4", progressActive && "text-cyan")} />
          {t("progress")}
        </Link>
        <Link
          href="/dashboard/settings"
          aria-current={pathname.startsWith("/dashboard/settings") ? "page" : undefined}
          className={navClass(pathname.startsWith("/dashboard/settings"))}
        >
          <SlidersHorizontal className={cn("h-4 w-4", pathname.startsWith("/dashboard/settings") && "text-cyan")} />
          {t("settings")}
        </Link>
      </nav>

      <div className="mt-7 flex min-h-0 flex-1 flex-col px-3">
        <div className="mb-2 flex items-center justify-between px-3">
          <span className="font-mono text-[10px] tracking-wider text-faint uppercase">
            {t("subjects")}
          </span>
          <IconButton
            aria-label={t("newSubject")}
            onClick={onCreateFolder}
            className="h-7 w-7 border-transparent"
          >
            <Plus className="h-3.5 w-3.5" />
          </IconButton>
        </div>
        {folders.length === 0 ? (
          <EmptyState
            title={t("noSubjects")}
            body={t("noSubjectsBody")}
            action={
              <Button variant="secondary" onClick={onCreateFolder}>
                {t("newFolder")}
              </Button>
            }
          />
        ) : (
          <ul className="space-y-0.5 overflow-y-auto text-sm">
            {folders.map((folder, index) => (
              <li key={folder.slug}>
                <Link
                  href={`/dashboard/library?folder=${encodeURIComponent(folder.slug)}`}
                  aria-current={
                    pathname.startsWith("/dashboard/library") && folderSlug === folder.slug
                      ? "page"
                      : undefined
                  }
                  className={cn(
                    "flex items-center gap-3 rounded-md px-3 py-1.5 hover:bg-raised/70 hover:text-ink",
                    pathname.startsWith("/dashboard/library") && folderSlug === folder.slug
                      ? "bg-raised font-medium text-ink"
                      : "text-muted",
                  )}
                >
                  <span
                    className={cn(
                      "h-2 w-2 rounded-sm",
                      subjectColors[index % subjectColors.length],
                    )}
                  />
                  <span className="truncate">{folder.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="relative border-t border-line p-3">
        {accountOpen ? (
          <Card className="absolute right-3 bottom-full left-3 z-30 mb-2 overflow-hidden p-3 shadow-lg">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="truncate font-mono text-[10px] text-faint">{user.email}</p>
            <Link
              href="/dashboard/settings"
              className="mt-3 flex h-9 items-center justify-center rounded-md border border-line text-sm font-medium hover:bg-raised"
            >
              {t("settings")}
            </Link>
            <Button
              variant="secondary"
              className="mt-3 w-full"
              onClick={() => signOut({ callbackUrl: "/" })}
            >
              {t("signOut")}
            </Button>
          </Card>
        ) : null}
        <div className="flex items-center gap-3 px-2 py-2">
          <button
            type="button"
            onClick={onToggleAccount}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
            aria-expanded={accountOpen}
            aria-label={t("account")}
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-raised text-xs font-semibold">
              {initial(user)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{name}</span>
              <span className="block truncate font-mono text-[10px] text-faint">
                {user.subtitle ?? user.email}
              </span>
            </span>
          </button>
          <ThemeToggle />
        </div>
      </div>
    </aside>
  );
}

function navClass(active: boolean) {
  return cn(
    "flex items-center gap-3 rounded-md px-3 py-2",
    active
      ? "bg-raised font-medium text-ink"
      : "text-muted hover:bg-raised/70 hover:text-ink",
  );
}
