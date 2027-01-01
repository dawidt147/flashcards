"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { FolderPlus, NotebookPen, Plus, PlusCircle, Search, SquareStack } from "lucide-react";
import { KernelMark } from "@/components/shell/kernel-mark";
import { ThemeToggle } from "@/components/shell/theme";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListRow } from "@/components/ui/list-row";
import { sectionKey } from "@/components/shell/model";

type ShellHeaderProps = {
  newItemOpen: boolean;
  onToggleNewItem: () => void;
  onOpenCommandPalette: () => void;
  onAddFlashcard: () => void;
  onCreateSet: () => void;
  onCreateNote: () => void;
  onCreateFolder: () => void;
};

export function ShellHeader({
  newItemOpen,
  onToggleNewItem,
  onOpenCommandPalette,
  onAddFlashcard,
  onCreateSet,
  onCreateNote,
  onCreateFolder,
}: ShellHeaderProps) {
  const pathname = usePathname();
  const t = useTranslations("Shell");
  const section = t(sectionKey(pathname));

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-bg/80 px-4 backdrop-blur sm:px-6 lg:px-8">
      <div className="flex items-center gap-2 lg:hidden">
        <KernelMark className="h-7 w-7 rounded-md" />
        <span className="font-semibold">{t("brand")}</span>
      </div>
      <div className="hidden items-center gap-2 font-mono text-xs text-faint lg:flex">
        <span>~</span>
        <span>/</span>
        <span className="text-ink">{section}</span>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="hidden h-9 w-72 items-center gap-3 rounded-md border border-line bg-surface px-3 text-left text-sm text-faint transition-colors hover:border-faint hover:text-muted md:flex"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="truncate">{t("searchPlaceholder")}</span>
          <span className="ml-auto rounded border border-line px-1.5 py-0.5 font-mono text-[10px]">
            ⌘K
          </span>
        </button>
        <Link
          href="/dashboard/search"
          aria-label={t("search")}
          className="inline-grid h-9 w-9 place-items-center rounded-md border border-line text-muted md:hidden"
        >
          <Search className="h-4 w-4" />
        </Link>
        <ThemeToggle variant="ghost" className="lg:hidden" />
        <div className="relative">
          <Button onClick={onToggleNewItem} aria-expanded={newItemOpen}>
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("newItem")}</span>
          </Button>
          {newItemOpen ? (
            <Card className="absolute right-0 z-30 mt-2 hidden w-60 overflow-hidden py-1 shadow-lg lg:block">
              <ListRow icon={<PlusCircle className="h-4 w-4 text-cyan" />} onClick={onAddFlashcard}>
                <span className="flex flex-1 items-center justify-between">
                  <span>Add flashcard</span>
                  <kbd className="rounded border border-line px-1 py-0.5 font-mono text-[10px] text-faint">
                    N
                  </kbd>
                </span>
              </ListRow>
              <ListRow icon={<SquareStack className="h-4 w-4" />} onClick={onCreateSet}>
                {t("newFlashcardSet")}
              </ListRow>
              <ListRow icon={<NotebookPen className="h-4 w-4" />} onClick={onCreateNote}>
                {t("newNote")}
              </ListRow>
              <ListRow icon={<FolderPlus className="h-4 w-4" />} onClick={onCreateFolder}>
                {t("newFolder")}
              </ListRow>
            </Card>
          ) : null}
        </div>
      </div>
    </header>
  );
}
