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
  const [newItemOpen, setNewItemOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  useEffect(() => {
    setNewItemOpen(false);
    setAccountOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        router.push("/dashboard/search");
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  useEffect(() => {
    if (!newItemOpen && !accountOpen) {
      return;
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNewItemOpen(false);
        setAccountOpen(false);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newItemOpen, accountOpen]);

  function createSet() {
    setNewItemOpen(false);
    router.push("/dashboard/create-set");
  }

  function createNote() {
    setNewItemOpen(false);
    router.push("/dashboard/notes/new");
  }

  function createFolder() {
    setNewItemOpen(false);
    setAccountOpen(false);
    openModal("new-folder");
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
            onClick={() => {
              setNewItemOpen(false);
              setAccountOpen(false);
            }}
          />
        ) : null}
        <DesktopSidebar
          folders={folders}
          user={user}
          accountOpen={accountOpen}
          onToggleAccount={() => {
            setAccountOpen((open) => !open);
            setNewItemOpen(false);
          }}
          onCreateFolder={createFolder}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <ShellHeader
            newItemOpen={newItemOpen}
            onToggleNewItem={() => {
              setNewItemOpen((open) => !open);
              setAccountOpen(false);
            }}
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
          accountOpen={accountOpen}
          onToggleAccount={() => {
            setAccountOpen((open) => !open);
            setNewItemOpen(false);
          }}
        />
        <NewItemSheet
          open={newItemOpen}
          onClose={() => setNewItemOpen(false)}
          onCreateSet={createSet}
          onCreateNote={createNote}
          onCreateFolder={createFolder}
        />
        <AccountSheet
          open={accountOpen}
          user={user}
          onClose={() => setAccountOpen(false)}
        />
      </div>
    </ThemeProvider>
  );
}
