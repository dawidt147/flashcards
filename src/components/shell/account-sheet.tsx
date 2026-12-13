"use client";

import { signOut } from "next-auth/react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { displayName, initial, type ShellUser } from "@/components/shell/model";
import { useIsMobile } from "@/components/shell/use-is-mobile";

type AccountSheetProps = {
  open: boolean;
  user: ShellUser;
  onClose: () => void;
};

export function AccountSheet({ open, user, onClose }: AccountSheetProps) {
  const t = useTranslations("Shell");
  const name = displayName(user);
  const isMobile = useIsMobile();

  if (!isMobile) {
    return null;
  }

  return (
    <div className="lg:hidden">
      <Modal
        open={open}
        placement="sheet"
        title={t("account")}
        closeLabel={t("close")}
        onClose={onClose}
      >
        <div className="flex items-center gap-3 px-4 pb-4">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-raised text-sm font-semibold">
            {initial(user)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium">{name}</p>
            {user.subtitle ? (
              <p className="truncate font-mono text-[11px] text-mint">{user.subtitle}</p>
            ) : null}
            <p className="truncate font-mono text-[11px] text-faint">{user.email}</p>
          </div>
        </div>
        <div className="space-y-2 px-4 pb-2">
          <a
            href="/dashboard/settings"
            className="flex h-[52px] items-center justify-center rounded-md border border-line text-[17px] font-medium hover:bg-raised"
          >
            {t("settings")}
          </a>
          <Button
            variant="secondary"
            className="h-[52px] w-full text-[17px]"
            onClick={() => signOut({ callbackUrl: "/" })}
          >
            {t("signOut")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
