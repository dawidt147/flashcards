"use client";

import { useState, type FormEvent } from "react";
import { signOut } from "next-auth/react";
import { useTranslations } from "next-intl";
import { changePassword } from "@/lib/actions/settings";
import { SettingsSection } from "@/features/settings/settings-section";
import { Button } from "@/components/ui/button";

export function AccountScreen({ email, source }: { email: string; source: string }) {
  const t = useTranslations("SettingsPage");
  const google = source === "google";
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await changePassword({ currentPassword, nextPassword });
    setPending(false);

    if (!result.ok) {
      setSaved(false);
      setError(t(`errors.${result.error}`));
      return;
    }

    setCurrentPassword("");
    setNextPassword("");
    setSaved(true);
  }

  return (
    <SettingsSection title={t("accountTitle")} body={t("accountBody")}>
      <div className="space-y-5">
        <div>
          <p className="text-sm font-medium">{t("email")}</p>
          <p className="mt-1 font-mono text-sm text-muted">{email}</p>
        </div>
        <div>
          <p className="text-sm font-medium">{t("signInMethod")}</p>
          <p className="mt-1 text-sm text-muted">{google ? t("signedInGoogle") : t("signedInPassword")}</p>
        </div>
        {google ? null : (
          <form onSubmit={onSubmit} className="space-y-3 border-t border-line pt-5">
            <p className="text-sm font-medium">{t("password")}</p>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm text-muted">{t("currentPassword")}</span>
              <input
                type="password"
                value={currentPassword}
                autoComplete="current-password"
                className="bg-bg"
                onChange={(event) => {
                  setSaved(false);
                  setCurrentPassword(event.target.value);
                }}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm text-muted">{t("nextPassword")}</span>
              <input
                type="password"
                value={nextPassword}
                autoComplete="new-password"
                className="bg-bg"
                onChange={(event) => {
                  setSaved(false);
                  setNextPassword(event.target.value);
                }}
              />
            </label>
            {error ? <p className="text-sm text-rose">{error}</p> : null}
            {saved ? <p className="text-sm text-mint">{t("passwordSaved")}</p> : null}
            <div className="flex justify-end">
              <Button type="submit" disabled={pending}>
                {pending ? t("saving") : t("updatePassword")}
              </Button>
            </div>
          </form>
        )}
        <div className="border-t border-line pt-5">
          <Button variant="secondary" onClick={() => signOut({ callbackUrl: "/" })}>
            {t("signOut")}
          </Button>
        </div>
      </div>
    </SettingsSection>
  );
}
