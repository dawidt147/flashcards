"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChartLine, Layers, LayoutDashboard, Search } from "lucide-react";
import { cn } from "@/lib/ui/cn";
import { UserAvatar } from "@/components/ui/user-avatar";

type MobileTabBarProps = {
  monogram: string;
  avatarUrl?: string | null;
  accountOpen: boolean;
  onToggleAccount: () => void;
};

export function MobileTabBar({
  monogram,
  avatarUrl,
  accountOpen,
  onToggleAccount,
}: MobileTabBarProps) {
  const pathname = usePathname();
  const t = useTranslations("Shell");
  const homeActive = pathname === "/dashboard";
  const libraryActive = pathname.startsWith("/dashboard/library");
  const searchActive = pathname.startsWith("/dashboard/search");
  const progressActive = pathname.startsWith("/dashboard/progress");

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      <div className="grid h-[52px] grid-cols-5 text-[10px] font-medium">
        <TabLink href="/dashboard" active={homeActive} label={t("today")} icon={<LayoutDashboard className="h-[19px] w-[19px]" />} />
        <TabLink href="/dashboard/library" active={libraryActive} label={t("library")} icon={<Layers className="h-[19px] w-[19px]" />} />
        <TabLink href="/dashboard/search" active={searchActive} label={t("search")} icon={<Search className="h-[19px] w-[19px]" />} />
        <TabLink href="/dashboard/progress" active={progressActive} label={t("progress")} icon={<ChartLine className="h-[19px] w-[19px]" />} />
        <button
          type="button"
          onClick={onToggleAccount}
          aria-expanded={accountOpen}
          className={cn(
            "flex flex-col items-center justify-center gap-1",
            accountOpen ? "text-cyan" : "text-faint",
          )}
        >
          <UserAvatar src={avatarUrl} monogram={monogram} size="xs" />
          {t("profile")}
        </button>
      </div>
    </nav>
  );
}

function TabLink({
  href,
  active,
  label,
  icon,
}: {
  href: string;
  active: boolean;
  label: string;
  icon: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex flex-col items-center justify-center gap-1",
        active ? "text-cyan" : "text-faint",
      )}
    >
      {icon}
      {label}
    </Link>
  );
}
