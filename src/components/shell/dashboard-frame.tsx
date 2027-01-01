"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { isSessionPath, type ShellUser } from "@/components/shell/model";
import { ThemeProvider } from "@/components/shell/theme";
import Modals from "@/components/modals/modals";
import type { Folder } from "@/types/interfaces";

type DashboardFrameProps = {
  folders: Folder[];
  user: ShellUser;
  children: ReactNode;
};

export function DashboardFrame({ folders, user, children }: DashboardFrameProps) {
  const pathname = usePathname();

  if (isSessionPath(pathname)) {
    return (
      <ThemeProvider>
        <div className="min-h-dvh bg-bg text-ink">{children}</div>
      </ThemeProvider>
    );
  }

  return (
    <>
      <AppShell folders={folders} user={user}>
        {children}
      </AppShell>
      <Modals folders={folders} />
    </>
  );
}
