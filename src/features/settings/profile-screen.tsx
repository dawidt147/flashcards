"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { saveProfile } from "@/lib/actions/settings";
import { SettingsSection } from "@/features/settings/settings-section";
import { Button } from "@/components/ui/button";

export function ProfileScreen({
  displayName,
  userName,
  email,
}: {
  displayName: string;
  userName: string;
  email: string;
}) {
  const t = useTranslations("SettingsPage");
  const router = useRouter();
  const [name, setName] = useState(displayName);
  const [username, setUsername] = useState(userName);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await saveProfile({ displayName: name, userName: username });
    setPending(false);

    if (!result.ok) {
      setSaved(false);
      setError(t(`errors.${result.error}`));
      return;
    }

    setSaved(true);
    router.refresh();
  }

  return (
    <SettingsSection title={t("profileTitle")} body={t("profileBody")}>
      <form onSubmit={onSubmit} className="space-y-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{t("displayName")}</span>
          <input
            value={name}
            onChange={(event) => {
              setSaved(false);
              setName(event.target.value);
            }}
            autoComplete="name"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{t("username")}</span>
          <input
            value={username}
            onChange={(event) => {
              setSaved(false);
              setUsername(event.target.value);
            }}
            autoComplete="username"
            className="font-mono"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{t("email")}</span>
          <input value={email} readOnly className="text-muted" />
        </label>
        {error ? <p className="text-sm text-rose">{error}</p> : null}
        {saved ? <p className="text-sm text-mint">{t("saved")}</p> : null}
        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>
            {pending ? t("saving") : t("save")}
          </Button>
        </div>
      </form>
    </SettingsSection>
  );
}
