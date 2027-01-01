"use client";

import { useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { FolderPlus, LayoutGrid, List, Search, Trash2 } from "lucide-react";
import { deleteFolder, deleteSet, setSetInFolder } from "@/lib/actions/library";
import { deleteUserNote } from "@/lib/actions/notes";
import {
  descendantSlugs,
  flattenFolderTree,
  folderBreadcrumb,
} from "@/lib/folders/tree";
import type { LibraryFolder, LibrarySet } from "@/lib/convex/library";
import { useModal } from "@/providers/ModalProvider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SetCoverArt } from "@/features/editor/cover-picker";
import { stripRichText } from "@/lib/richtext/sanitize";
import { cn } from "@/lib/ui/cn";

type LibraryTab = "flashcards" | "notes" | "tests" | "folders";

type LibraryNote = {
  id: string;
  title: string;
  href: string;
  primaryLanguage: "english" | "polish";
  secondaryLanguage: "english" | "polish";
  paragraphCount: number;
  folderSlug?: string | null;
  readAt: number | null;
};
type SortKey = "recent" | "name";
type ViewKey = "grid" | "list";

const tones = [
  { dot: "bg-mint", chip: "border-mint/50 bg-mint/10 text-ink" },
  { dot: "bg-cyan", chip: "border-cyan/50 bg-cyan/10 text-ink" },
  { dot: "bg-violet", chip: "border-violet/50 bg-violet/10 text-ink" },
  { dot: "bg-amber", chip: "border-amber/50 bg-amber/10 text-ink" },
  { dot: "bg-rose", chip: "border-rose/50 bg-rose/10 text-ink" },
] as const;

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

const toneByKey = {
  mint: tones[0],
  cyan: tones[1],
  violet: tones[2],
  amber: tones[3],
  rose: tones[4],
} as const;

function toneFor(index: number, color?: keyof typeof toneByKey | null) {
  return (color && toneByKey[color]) || tones[index % tones.length];
}

export function LibraryScreen({
  folders,
  sets,
  notes,
}: {
  folders: LibraryFolder[];
  sets: LibrarySet[];
  notes: LibraryNote[];
}) {
  const t = useTranslations("LibraryPage");
  const { openModal } = useModal();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const folderSlug = params.get("folder");
  const activeFolder = folders.find((folder) => folder.slug === folderSlug) ?? null;
  const tabParam = params.get("tab");
  const tab: LibraryTab =
    tabParam === "notes" || tabParam === "tests" || tabParam === "folders" ? tabParam : "flashcards";
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("recent");
  const [view, setView] = useState<ViewKey>("grid");
  const [overrideState, setOverrideState] = useState<{
    sets: LibrarySet[];
    map: Record<string, boolean>;
  }>({ sets, map: {} });
  const overrides = overrideState.sets === sets ? overrideState.map : {};
  const [, startTransition] = useTransition();

  function selectFolder(slug: string | null) {
    const next = new URLSearchParams(params.toString());
    if (slug) {
      next.set("folder", slug);
    } else {
      next.delete("folder");
    }
    next.delete("tab");
    const search = next.toString();
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  }

  function selectTab(nextTab: LibraryTab) {
    const next = new URLSearchParams(params.toString());
    if (nextTab === "flashcards") {
      next.delete("tab");
    } else {
      next.set("tab", nextTab);
      next.delete("folder");
    }
    const search = next.toString();
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  }

  function isLinked(set: LibrarySet, slug: string) {
    const key = `${set.id}:${slug}`;
    if (key in overrides) {
      return overrides[key];
    }
    return set.folderSlugs.includes(slug);
  }

  function toggleFolder(set: LibrarySet, slug: string) {
    const nextLinked = !isLinked(set, slug);
    const key = `${set.id}:${slug}`;
    setOverrideState((current) => ({
      sets,
      map: { ...(current.sets === sets ? current.map : {}), [key]: nextLinked },
    }));
    startTransition(async () => {
      const result = await setSetInFolder(set.id, slug, nextLinked);
      if (!result.ok) {
        setOverrideState((current) => {
          if (current.sets !== sets) {
            return current;
          }
          const copy = { ...current.map };
          delete copy[key];
          return { sets, map: copy };
        });
        return;
      }
      router.refresh();
    });
  }

  const flatFolders = flattenFolderTree(folders);
  const pathBySlug = new Map(flatFolders.map((item) => [item.folder.slug, item.pathLabel]));
  const activeFolderSlugs = folderSlug ? descendantSlugs(folders, folderSlug) : null;
  const breadcrumb = folderSlug ? folderBreadcrumb(folders, folderSlug) : [];

  const needle = normalize(query.trim());
  const visibleSets = sets
    .filter((set) => {
      if (activeFolderSlugs) {
        const matchesFolder = [...activeFolderSlugs].some((slug) => isLinked(set, slug));
        if (!matchesFolder) {
          return false;
        }
      }
      if (!needle) {
        return true;
      }
      return normalize(`${set.title} ${set.description}`).includes(needle);
    })
    .sort((left, right) =>
      sort === "name"
        ? left.title.localeCompare(right.title)
        : right.creationTime - left.creationTime,
    );

  const groups = (
    activeFolder
      ? [
          ...flatFolders
            .filter((item) => activeFolderSlugs?.has(item.folder.slug))
            .map((item) => ({
              folder: item.folder,
              label: item.pathLabel,
              items: visibleSets.filter((set) => isLinked(set, item.folder.slug)),
            })),
        ]
      : [
          ...flatFolders.map((item) => ({
            folder: item.folder,
            label: item.pathLabel,
            items: visibleSets.filter((set) => isLinked(set, item.folder.slug)),
          })),
          {
            folder: null as LibraryFolder | null,
            label: null as string | null,
            items: visibleSets.filter(
              (set) => !folders.some((folder) => isLinked(set, folder.slug)),
            ),
          },
        ]
  ).filter((group) => group.items.length > 0);

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1.5 font-mono text-[11px] tracking-wider text-faint uppercase">
            {t("eyebrow")}
          </p>
          <h1 className="text-[34px] leading-tight font-bold tracking-tight lg:text-[28px] lg:font-semibold">
            {t("title")}
          </h1>
        </div>
        <div className="grid grid-cols-4 rounded-lg border border-line bg-surface p-1 text-xs font-medium sm:text-sm" role="tablist">
          {(["flashcards", "notes", "tests", "folders"] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tab === item}
              onClick={() => selectTab(item)}
              className={cn(
                "h-8 rounded-md px-1 text-[11px] sm:px-3 sm:text-sm",
                tab === item ? "bg-raised text-ink" : "text-muted hover:text-ink",
              )}
            >
              {t(`tabs.${item}`)}
            </button>
          ))}
        </div>
      </div>

      {tab === "notes" ? (
        <NotesList
          notes={notes}
          folders={folders}
          folderSlug={folderSlug}
          onSelectFolder={(slug) => {
            const next = new URLSearchParams(params.toString());
            if (slug) {
              next.set("folder", slug);
            } else {
              next.delete("folder");
            }
            next.set("tab", "notes");
            router.replace(`${pathname}?${next.toString()}`, { scroll: false });
          }}
          onDelete={(noteId) => {
            startTransition(async () => {
              const res = await deleteUserNote(noteId);
              if (res.ok) {
                router.refresh();
              }
            });
          }}
        />
      ) : null}

      {tab === "tests" ? (
        <div className="mt-6">
          <EmptyState title={t("emptyTestsTitle")} body={t("emptyTestsBody")} />
        </div>
      ) : null}

      {tab === "folders" ? (
        <FolderList
          folders={folders}
          sets={sets}
          isLinked={isLinked}
          onOpen={selectFolder}
          onCreate={(parentSlug) => openModal("new-folder", parentSlug ? { parentSlug } : undefined)}
          onDelete={(slug) => {
            startTransition(async () => {
              const res = await deleteFolder(slug);
              if (res.ok) {
                if (folderSlug === slug) {
                  selectFolder(null);
                }
                router.refresh();
              }
            });
          }}
        />
      ) : null}

      {tab === "flashcards" ? (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <label className="relative min-w-[220px] flex-1">
              <span className="sr-only">{t("searchLabel")}</span>
              <Search className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("searchPlaceholder")}
                className="h-10 w-full rounded-lg border border-line bg-bg pr-3 pl-8 text-sm outline-none placeholder:text-faint focus:border-cyan focus:ring-4 focus:ring-cyan/15"
              />
            </label>
            <label className="sr-only" htmlFor="library-sort">
              {t("sortLabel")}
            </label>
            <select
              id="library-sort"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              className="h-10 rounded-lg border border-line bg-bg px-3 text-sm text-muted outline-none focus:border-cyan"
            >
              <option value="recent">{t("sort.recent")}</option>
              <option value="name">{t("sort.name")}</option>
            </select>
            <div className="hidden h-10 rounded-lg border border-line p-0.5 lg:flex" role="group" aria-label={t("viewLabel")}>
              <ViewButton active={view === "grid"} label={t("viewGrid")} onClick={() => setView("grid")}>
                <LayoutGrid className="h-3.5 w-3.5" />
              </ViewButton>
              <ViewButton active={view === "list"} label={t("viewList")} onClick={() => setView("list")}>
                <List className="h-3.5 w-3.5" />
              </ViewButton>
            </div>
          </div>

          <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
            <FilterChip active={!folderSlug} onClick={() => selectFolder(null)}>
              {t("all")}
            </FilterChip>
            {flatFolders.map((item) => {
              const { folder, pathLabel } = item;
              const rawIndex = folders.findIndex((entry) => entry.slug === folder.slug);
              const tone = toneFor(rawIndex >= 0 ? rawIndex : 0, folder.color);
              const slugs = descendantSlugs(folders, folder.slug);
              const count = sets.filter((set) => [...slugs].some((slug) => isLinked(set, slug))).length;
              return (
                <FilterChip
                  key={folder.slug}
                  active={folder.slug === folderSlug}
                  tone={tone}
                  onClick={() => selectFolder(folder.slug)}
                >
                  <span className={cn("h-2 w-2 rounded-sm", tone.dot)} />
                  {pathLabel}
                  <span className="font-mono text-[11px] text-faint">{count}</span>
                </FilterChip>
              );
            })}
          </div>

          {breadcrumb.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <nav aria-label="Folder path" className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                <button
                  type="button"
                  onClick={() => selectFolder(null)}
                  className="hover:text-ink"
                >
                  {t("all")}
                </button>
                {breadcrumb.map((crumb) => (
                  <span key={crumb.slug} className="flex items-center gap-1.5">
                    <span className="text-faint">/</span>
                    <button
                      type="button"
                      onClick={() => selectFolder(crumb.slug)}
                      className={cn(
                        crumb.slug === folderSlug ? "font-medium text-ink" : "hover:text-ink",
                      )}
                    >
                      {crumb.title}
                    </button>
                  </span>
                ))}
              </nav>
              {activeFolder && breadcrumb.length < 5 ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="h-8 px-2.5 text-xs"
                  onClick={() => openModal("new-folder", { parentSlug: activeFolder.slug })}
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  {t("addSubfolder")}
                </Button>
              ) : null}
            </div>
          ) : null}

          <p className="mt-4 mb-3 font-mono text-[11px] text-faint">
            {activeFolder
              ? t("summaryInFolder", {
                  count: visibleSets.length,
                  folder: pathBySlug.get(activeFolder.slug) ?? activeFolder.title,
                })
              : t("sets", { count: visibleSets.length })}
          </p>

          {visibleSets.length === 0 ? (
            <EmptyState
              title={
                needle
                  ? t("emptySearch", { query: query.trim() })
                  : folderSlug
                    ? t("emptyFolder")
                    : t("empty")
              }
              body={folderSlug && !needle ? t("emptyFolderBody") : undefined}
              action={
                !folderSlug && !needle ? (
                  <a
                    href="/dashboard/create-set"
                    className="inline-flex h-9 items-center rounded-md border border-line bg-surface px-3 text-sm font-medium hover:bg-raised"
                  >
                    {t("newSet")}
                  </a>
                ) : needle ? (
                  <Button variant="secondary" onClick={() => setQuery("")}>
                    {t("clear")}
                  </Button>
                ) : null
              }
            />
          ) : (
            <div className="space-y-6">
              {groups.map((group) => {
                const index = group.folder
                  ? folders.findIndex((folder) => folder.slug === group.folder?.slug)
                  : -1;
                const tone = index >= 0 ? toneFor(index, group.folder?.color) : null;
                return (
                  <section key={group.folder?.slug ?? "unfiled"}>
                    <h2 className="mb-3 flex items-center gap-2 font-mono text-[11px] tracking-wider text-faint uppercase">
                      <span className={cn("h-2 w-2 rounded-sm", tone?.dot ?? "bg-faint")} />
                      {group.label ?? (group.folder ? group.folder.title : t("unfiled"))}
                      <span>{group.items.length}</span>
                    </h2>
                    <div
                      className={cn(
                        "max-lg:divide-y max-lg:rounded-2xl max-lg:border max-lg:border-line max-lg:bg-surface",
                        view === "grid"
                          ? "lg:grid lg:grid-cols-2 lg:gap-3 xl:grid-cols-3"
                          : "lg:divide-y lg:rounded-2xl lg:border lg:border-line lg:bg-surface",
                      )}
                    >
                      {group.items.map((set) => (
                        <SetCard
                          key={set.id}
                          set={set}
                          compact={view === "list"}
                          folders={folders}
                          isLinked={isLinked}
                          onToggle={toggleFolder}
                          onCreateFolder={() => openModal("new-folder")}
                          onDelete={(courseId) => {
                            startTransition(async () => {
                              const res = await deleteSet(courseId);
                              if (res.ok) {
                                router.refresh();
                              }
                            });
                          }}
                        />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

function ViewButton({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "grid w-9 place-items-center rounded-md",
        active ? "bg-raised text-ink" : "text-faint hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function FilterChip({
  active,
  tone,
  onClick,
  children,
}: {
  active: boolean;
  tone?: (typeof tones)[number];
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium",
        active ? (tone?.chip ?? "border-transparent bg-ink text-bg") : "border-line text-muted hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function FolderList({
  folders,
  sets,
  isLinked,
  onOpen,
  onCreate,
  onDelete,
}: {
  folders: LibraryFolder[];
  sets: LibrarySet[];
  isLinked: (set: LibrarySet, slug: string) => boolean;
  onOpen: (slug: string) => void;
  onCreate: (parentSlug?: string) => void;
  onDelete: (slug: string) => void;
}) {
  const t = useTranslations("LibraryPage");
  const flatFolders = flattenFolderTree(folders);

  if (flatFolders.length === 0) {
    return (
      <div className="mt-6">
        <EmptyState
          title={t("emptyFoldersTitle")}
          body={t("emptyFoldersBody")}
          action={
            <Button variant="secondary" onClick={() => onCreate()}>
              <FolderPlus className="h-3.5 w-3.5" />
              {t("newFolder")}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mt-5">
      <div className="mb-3 flex justify-end">
        <Button type="button" variant="secondary" className="h-9" onClick={() => onCreate()}>
          <FolderPlus className="h-3.5 w-3.5" />
          {t("newFolder")}
        </Button>
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {flatFolders.map((item) => {
          const { folder, depth } = item;
          const rawIndex = folders.findIndex((entry) => entry.slug === folder.slug);
          const slugs = descendantSlugs(folders, folder.slug);
          const count = sets.filter((set) => [...slugs].some((slug) => isLinked(set, slug))).length;
          return (
            <li key={folder.slug} className="flex items-center">
              <button
                type="button"
                onClick={() => onOpen(folder.slug)}
                style={{ paddingLeft: `${depth * 22 + 16}px` }}
                className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 pr-4 text-left hover:bg-raised/40"
              >
                <span
                  className={cn(
                    "h-2.5 w-2.5 shrink-0 rounded-sm",
                    toneFor(rawIndex >= 0 ? rawIndex : 0, folder.color).dot,
                  )}
                />
                <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{folder.title}</span>
                <span className="font-mono text-[11px] text-faint">{t("sets", { count })}</span>
              </button>
              {depth < 4 ? (
                <button
                  type="button"
                  aria-label={t("addSubfolder")}
                  title={t("addSubfolder")}
                  onClick={() => onCreate(folder.slug)}
                  className="mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-md text-faint hover:bg-raised hover:text-ink"
                >
                  <FolderPlus className="h-4 w-4" />
                </button>
              ) : null}
              <button
                type="button"
                aria-label={t("deleteFolder")}
                title={t("deleteFolder")}
                onClick={() => {
                  if (window.confirm(t("confirmDeleteFolder", { title: folder.title }))) {
                    onDelete(folder.slug);
                  }
                }}
                className="mr-3 grid h-9 w-9 shrink-0 place-items-center rounded-md text-faint hover:bg-rose/10 hover:text-rose"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SetCard({
  set,
  compact,
  folders,
  isLinked,
  onToggle,
  onCreateFolder,
  onDelete,
}: {
  set: LibrarySet;
  compact: boolean;
  folders: LibraryFolder[];
  isLinked: (set: LibrarySet, slug: string) => boolean;
  onToggle: (set: LibrarySet, slug: string) => void;
  onCreateFolder: () => void;
  onDelete: (courseId: LibrarySet["id"]) => void;
}) {
  const t = useTranslations("LibraryPage");
  const names = folders.filter((folder) => isLinked(set, folder.slug)).map((folder) => folder.title);

  const plainDescription = stripRichText(set.description);
  const tags = set.tags ?? [];

  return (
    <article
      className={cn(
        "bg-surface",
        compact
          ? "px-4 py-3 lg:bg-transparent"
          : "rounded-none border-0 p-4 max-lg:px-4 lg:flex lg:min-h-[168px] lg:flex-col lg:rounded-xl lg:border lg:border-line lg:p-5",
      )}
    >
      <a href={set.href} className={cn("block min-w-0", !compact && "lg:flex lg:flex-1 lg:flex-col")}>
        {!compact && (set.coverPreset || set.coverImageUrl) ? (
          <div className="mb-3 hidden h-20 overflow-hidden rounded-lg border border-line lg:block">
            <SetCoverArt preset={set.coverPreset ?? "grid"} imageUrl={set.coverImageUrl} />
          </div>
        ) : null}
        <h3 className="truncate text-[16px] font-medium tracking-tight">{set.title}</h3>
        {plainDescription ? (
          <p className={cn("mt-1 text-sm text-muted", compact ? "truncate" : "line-clamp-2")}>
            {plainDescription}
          </p>
        ) : null}
        {tags.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1">
            {tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-raised px-2 py-0.5 font-mono text-[10px] text-faint"
              >
                #{tag}
              </span>
            ))}
          </div>
        ) : null}
        <p className={cn("font-mono text-[11px] text-faint", compact ? "mt-1" : "mt-3 lg:mt-auto lg:pt-4")}>
          {t("terms", { count: set.termCount })}
          {names.length > 0 ? ` · ${names.join(", ")}` : ""}
        </p>
      </a>
      <div className="mt-2 flex items-center justify-between gap-2">
        <FolderAssign
          set={set}
          folders={folders}
          isLinked={isLinked}
          onToggle={onToggle}
          onCreateFolder={onCreateFolder}
        />
        <button
          type="button"
          aria-label={t("deleteSet")}
          title={t("deleteSet")}
          onClick={() => {
            if (window.confirm(t("confirmDeleteSet", { title: set.title }))) {
              onDelete(set.id);
            }
          }}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-faint hover:bg-rose/10 hover:text-rose"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </article>
  );
}

function NotesList({
  notes,
  folders,
  folderSlug,
  onSelectFolder,
  onDelete,
}: {
  notes: LibraryNote[];
  folders: LibraryFolder[];
  folderSlug: string | null;
  onSelectFolder: (slug: string | null) => void;
  onDelete: (noteId: string) => void;
}) {
  const t = useTranslations("LibraryPage");
  const languages = useTranslations("Common");
  const folderBySlug = new Map(folders.map((folder) => [folder.slug, folder]));
  const allowedSlugs = folderSlug ? descendantSlugs(folders, folderSlug) : null;
  const filtered = allowedSlugs
    ? notes.filter((note) => Boolean(note.folderSlug && allowedSlugs.has(note.folderSlug)))
    : notes;
  const ordered = [...filtered].sort((left, right) => left.title.localeCompare(right.title));

  if (notes.length === 0) {
    return (
      <div className="mt-6">
        <EmptyState
          title={t("emptyNotesTitle")}
          body={t("emptyNotesBody")}
          action={
            <Link href="/dashboard/notes/new" className="inline-flex h-9 items-center rounded-md bg-cyan px-3 text-sm font-medium text-onaccent">
              {t("newNote")}
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {folders.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectFolder(null)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition",
                !folderSlug
                  ? "border-ink bg-ink text-bg"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              {t("all")}
            </button>
            {folders.map((folder, index) => {
              const active = folder.slug === folderSlug;
              const tone = toneFor(index, folder.color);
              return (
                <button
                  key={folder.slug}
                  type="button"
                  onClick={() => onSelectFolder(folder.slug)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
                    active ? tone.chip : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  <span className={cn("h-2 w-2 rounded-sm", tone.dot)} />
                  {folder.title}
                </button>
              );
            })}
          </div>
        ) : <div />}
        <Link href="/dashboard/notes/new" className="text-sm text-cyan">
          {t("newNote")}
        </Link>
      </div>
      {ordered.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title={t("emptyNotesTitle")}
            body={t("emptyNotesBody")}
            action={
              <button
                type="button"
                onClick={() => onSelectFolder(null)}
                className="inline-flex h-9 items-center rounded-md bg-cyan px-3 text-sm font-medium text-onaccent"
              >
                {t("all")}
              </button>
            }
          />
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {ordered.map((note) => {
            const folder = note.folderSlug ? folderBySlug.get(note.folderSlug) : null;
            return (
              <li key={note.id} className="flex items-center">
                <a href={note.href} className="block min-w-0 flex-1 px-4 py-3 hover:bg-raised">
                  <p className="truncate font-medium">{note.title}</p>
                  <p className="mt-1 font-mono text-[11px] text-muted">
                    {languages(`language.${note.primaryLanguage}`)}
                    {" → "}
                    {languages(`language.${note.secondaryLanguage}`)}
                    {" · "}
                    {t("paragraphs", { count: note.paragraphCount })}
                    {folder ? ` · ${folder.title}` : ""}
                    {note.readAt ? ` · ${t("read")}` : ""}
                  </p>
                </a>
                <button
                  type="button"
                  aria-label={t("deleteNote")}
                  title={t("deleteNote")}
                  onClick={() => {
                    if (window.confirm(t("confirmDeleteNote", { title: note.title }))) {
                      onDelete(note.id);
                    }
                  }}
                  className="mr-3 grid h-9 w-9 shrink-0 place-items-center rounded-md text-faint hover:bg-rose/10 hover:text-rose"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function FolderAssign({
  set,
  folders,
  isLinked,
  onToggle,
  onCreateFolder,
}: {
  set: LibrarySet;
  folders: LibraryFolder[];
  isLinked: (set: LibrarySet, slug: string) => boolean;
  onToggle: (set: LibrarySet, slug: string) => void;
  onCreateFolder: () => void;
}) {
  const t = useTranslations("LibraryPage");

  if (folders.length === 0) {
    return (
      <button type="button" onClick={onCreateFolder} className="mt-2 text-left text-xs text-muted hover:text-ink">
        {t("noFoldersYet")}
      </button>
    );
  }

  const flatFolders = flattenFolderTree(folders);

  return (
    <details className="relative mt-2">
      <summary className="cursor-pointer text-xs text-muted hover:text-ink">{t("foldersMenu")}</summary>
      <div className="absolute z-20 mt-1 w-60 rounded-lg border border-line bg-surface p-1 shadow-lg">
        {flatFolders.map((item) => (
          <label
            key={item.folder.slug}
            className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-raised"
          >
            <input
              type="checkbox"
              checked={isLinked(set, item.folder.slug)}
              onChange={() => onToggle(set, item.folder.slug)}
            />
            <span className="truncate">{item.pathLabel}</span>
          </label>
        ))}
      </div>
    </details>
  );
}
