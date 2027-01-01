"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ThemeProvider } from "@/components/shell/theme";
import { DesktopSidebar } from "@/components/shell/desktop-sidebar";
import { ShellHeader } from "@/components/shell/shell-header";
import { MobileTabBar } from "@/components/shell/mobile-tab-bar";
import { NewItemSheet } from "@/components/shell/new-item-sheet";
import { AccountSheet } from "@/components/shell/account-sheet";
import { useModal } from "@/providers/ModalProvider";
import type { Folder } from "@/types/interfaces";
import { initial, type ShellUser } from "@/components/shell/model";

type AppShellProps = {
  folders: Folder[];
  user: ShellUser;
  children: ReactNode;
};

export function AppShell({ folders, user, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("Shell");
  const { openModal } = useModal();
  const [openMenu, setOpenMenu] = useState<{
    kind: "new" | "account";
    pathname: string;
  } | null>(null);
  const newItemOpen = openMenu?.kind === "new" && openMenu.pathname === pathname;
  const accountOpen = openMenu?.kind === "account" && openMenu.pathname === pathname;

  useEffect(() => {
    let chordG = false;
    let chordTimer: ReturnType<typeof setTimeout> | null = null;

    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openModal("command-palette");
        return;
      }

      const target = event.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (isTyping || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (event.key === "?") {
        event.preventDefault();
        openModal("shortcuts");
        return;
      }

      if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        openModal("add-flashcard");
        return;
      }

      if (chordG) {
        chordG = false;
        if (chordTimer) clearTimeout(chordTimer);
        if (event.key.toLowerCase() === "d") {
          event.preventDefault();
          router.push("/dashboard");
        } else if (event.key.toLowerCase() === "l") {
          event.preventDefault();
          router.push("/dashboard/library");
        }
        return;
      }

      if (event.key.toLowerCase() === "g") {
        chordG = true;
        chordTimer = setTimeout(() => {
          chordG = false;
        }, 900);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (chordTimer) clearTimeout(chordTimer);
    };
  }, [router, openModal]);

  useEffect(() => {
    if (!newItemOpen && !accountOpen) {
      return;
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenu(null);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newItemOpen, accountOpen]);

  function addFlashcard() {
    setOpenMenu(null);
    openModal("add-flashcard");
  }

  function createSet() {
    setOpenMenu(null);
    router.push("/dashboard/create-set");
  }

  function createNote() {
    setOpenMenu(null);
    router.push("/dashboard/notes/new");
  }

  function createFolder() {
    setOpenMenu(null);
    openModal("new-folder");
  }

  function createSubfolder(parentSlug: string) {
    setOpenMenu(null);
    openModal("new-folder", { parentSlug });
  }

  const menuOpen = newItemOpen || accountOpen;

  return (
    <ThemeProvider>
      <div className="flex min-h-dvh bg-bg text-ink">
        {menuOpen ? (
          <button
            type="button"
            aria-label={t("close")}
            className="fixed inset-0 z-20 hidden cursor-default bg-transparent lg:block"
            onClick={() => setOpenMenu(null)}
          />
        ) : null}
        <DesktopSidebar
          folders={folders}
          user={user}
          accountOpen={accountOpen}
          onToggleAccount={() =>
            setOpenMenu((current) =>
              current?.kind === "account" && current.pathname === pathname
                ? null
                : { kind: "account", pathname },
            )
          }
          onCreateFolder={createFolder}
          onCreateSubfolder={createSubfolder}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <ShellHeader
            newItemOpen={newItemOpen}
            onToggleNewItem={() =>
              setOpenMenu((current) =>
                current?.kind === "new" && current.pathname === pathname
                  ? null
                  : { kind: "new", pathname },
              )
            }
            onOpenCommandPalette={() => openModal("command-palette")}
            onAddFlashcard={addFlashcard}
            onCreateSet={createSet}
            onCreateNote={createNote}
            onCreateFolder={createFolder}
          />
          <div className="mx-auto w-full max-w-[1180px] flex-1 px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pt-8 lg:pb-8">
            {children}
          </div>
        </div>
        <MobileTabBar
          monogram={initial(user)}
          avatarUrl={user.avatarUrl}
          accountOpen={accountOpen}
          onToggleAccount={() =>
            setOpenMenu((current) =>
              current?.kind === "account" && current.pathname === pathname
                ? null
                : { kind: "account", pathname },
            )
          }
        />
        <NewItemSheet
          open={newItemOpen}
          onClose={() => setOpenMenu(null)}
          onAddFlashcard={addFlashcard}
          onCreateSet={createSet}
          onCreateNote={createNote}
          onCreateFolder={createFolder}
        />
        <AccountSheet
          open={accountOpen}
          user={user}
          onClose={() => setOpenMenu(null)}
        />
      </div>
    </ThemeProvider>
  );
}
