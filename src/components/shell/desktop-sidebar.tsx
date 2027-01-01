"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ChartLine,
  ChevronDown,
  ChevronRight,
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
import { UserAvatar } from "@/components/ui/user-avatar";
import {
  displayName,
  folderColors,
  initial,
  type ShellUser,
} from "@/components/shell/model";
import { buildFolderTree, type FolderTreeNode } from "@/lib/folders/tree";
import { cn } from "@/lib/ui/cn";
import type { Folder } from "@/types/interfaces";

type DesktopSidebarProps = {
  folders: Folder[];
  user: ShellUser;
  accountOpen: boolean;
  onToggleAccount: () => void;
  onCreateFolder: () => void;
  onCreateSubfolder: (parentSlug: string) => void;
};

export function DesktopSidebar({
  folders,
  user,
  accountOpen,
  onToggleAccount,
  onCreateFolder,
  onCreateSubfolder,
}: DesktopSidebarProps) {
  const pathname = usePathname();
  const folderSlug = useSearchParams().get("folder");
  const t = useTranslations("Shell");
  const name = displayName(user);
  const homeActive = pathname === "/dashboard";
  const libraryActive = pathname.startsWith("/dashboard/library");
  const searchActive = pathname.startsWith("/dashboard/search");
  const progressActive = pathname.startsWith("/dashboard/progress");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const folderTree = buildFolderTree(folders);
  const colorClassByKey: Record<string, string> = {
    mint: "bg-mint",
    cyan: "bg-cyan",
    violet: "bg-violet",
    amber: "bg-amber",
    rose: "bg-rose",
  };
  const colorBySlug = new Map(
    folders.map((folder, index) => [
      folder.slug,
      (folder.color && colorClassByKey[folder.color]) ||
        folderColors[index % folderColors.length],
    ]),
  );

  function toggleCollapse(slug: string) {
    setCollapsed((current) => ({ ...current, [slug]: !current[slug] }));
  }

  function renderTree(nodes: FolderTreeNode<Folder>[]) {
    return nodes.map((node) => {
      const { folder, depth, children } = node;
      const active = pathname.startsWith("/dashboard/library") && folderSlug === folder.slug;
      const isCollapsed = Boolean(collapsed[folder.slug]);
      const hasChildren = children.length > 0;

      return (
        <li key={folder.slug}>
          <div
            className={cn(
              "group flex items-center gap-1 rounded-md pr-1 hover:bg-raised/70",
              active ? "bg-raised font-medium text-ink" : "text-muted hover:text-ink",
            )}
            style={{ paddingLeft: `${depth * 14 + 6}px` }}
          >
            {hasChildren ? (
              <button
                type="button"
                aria-label={isCollapsed ? "Expand" : "Collapse"}
                aria-expanded={!isCollapsed}
                onClick={() => toggleCollapse(folder.slug)}
                className="grid h-6 w-5 shrink-0 place-items-center rounded text-faint hover:text-ink"
              >
                {isCollapsed ? (
                  <ChevronRight className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            ) : (
              <span className="w-5 shrink-0" />
            )}
            <Link
              href={`/dashboard/library?folder=${encodeURIComponent(folder.slug)}`}
              aria-current={active ? "page" : undefined}
              className="flex min-w-0 flex-1 items-center gap-2.5 py-1.5"
            >
              <span
                className={cn(
                  "h-2 w-2 shrink-0 rounded-sm",
                  colorBySlug.get(folder.slug) ?? folderColors[0],
                )}
              />
              <span className="truncate">{folder.title}</span>
            </Link>
            {depth < 4 ? (
              <button
                type="button"
                aria-label={t("addSubfolder")}
                title={t("addSubfolder")}
                onClick={() => onCreateSubfolder(folder.slug)}
                className="grid h-6 w-6 shrink-0 place-items-center rounded text-faint opacity-0 transition group-hover:opacity-100 hover:bg-raised hover:text-ink focus-visible:opacity-100"
              >
                <Plus className="h-3 w-3" />
              </button>
            ) : null}
          </div>
          {hasChildren && !isCollapsed ? (
            <ul className="mt-0.5 space-y-0.5">{renderTree(children)}</ul>
          ) : null}
        </li>
      );
    });
  }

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
            {t("folders")}
          </span>
          <IconButton
            aria-label={t("newFolder")}
            onClick={onCreateFolder}
            className="h-7 w-7 border-transparent"
          >
            <Plus className="h-3.5 w-3.5" />
          </IconButton>
        </div>
        {folders.length === 0 ? (
          <EmptyState
            title={t("noFolders")}
            body={t("noFoldersBody")}
            action={
              <Button variant="secondary" onClick={onCreateFolder}>
                {t("newFolder")}
              </Button>
            }
          />
        ) : (
          <ul className="space-y-0.5 overflow-y-auto text-sm">
            {renderTree(folderTree)}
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
            <UserAvatar src={user.avatarUrl} monogram={initial(user)} alt={name} size="sm" />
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
