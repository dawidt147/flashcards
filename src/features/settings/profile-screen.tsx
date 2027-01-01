"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { resetUserAvatar, saveProfile, uploadAvatar } from "@/lib/actions/settings";
import { SettingsSection } from "@/features/settings/settings-section";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/ui/user-avatar";
import { initial } from "@/components/shell/model";

export function ProfileScreen({
  displayName,
  userName,
  email,
  avatarUrl: initialAvatarUrl,
  googleAvatarUrl,
}: {
  displayName: string;
  userName: string;
  email: string;
  avatarUrl: string | null;
  googleAvatarUrl: string | null;
}) {
  const t = useTranslations("SettingsPage");
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(displayName);
  const [username, setUsername] = useState(userName);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [avatarPending, setAvatarPending] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarSaved, setAvatarSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  const monogram = initial({ name: name || displayName, email });

  async function onAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setAvatarPending(true);
    setAvatarError(null);
    setAvatarSaved(false);

    const formData = new FormData();
    formData.set("avatar", file);
    const result = await uploadAvatar(formData);
    setAvatarPending(false);

    if (!result.ok) {
      setAvatarError(t(`errors.${result.error}`));
      return;
    }

    setAvatarUrl(result.avatarUrl);
    setAvatarSaved(true);
    router.refresh();
  }

  async function onAvatarReset(mode: "google" | "initials") {
    setAvatarPending(true);
    setAvatarError(null);
    setAvatarSaved(false);

    const result = await resetUserAvatar(mode);
    setAvatarPending(false);

    if (!result.ok) {
      setAvatarError(t(`errors.${result.error}`));
      return;
    }

    setAvatarUrl(result.avatarUrl);
    setAvatarSaved(true);
    router.refresh();
  }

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
    <div className="space-y-6">
      <SettingsSection title={t("avatarTitle")} body={t("avatarBody")}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <UserAvatar
            src={avatarUrl}
            monogram={monogram}
            alt={name || email}
            size="lg"
          />
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={onAvatarChange}
                className="sr-only"
                aria-label={t("avatarUpload")}
              />
              <Button
                type="button"
                variant="secondary"
                disabled={avatarPending}
                onClick={() => fileInputRef.current?.click()}
              >
                {avatarPending ? t("saving") : t("avatarUpload")}
              </Button>
              {googleAvatarUrl && avatarUrl !== googleAvatarUrl ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={avatarPending}
                  onClick={() => void onAvatarReset("google")}
                >
                  {t("avatarUseGoogle")}
                </Button>
              ) : null}
              {avatarUrl ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={avatarPending}
                  onClick={() => void onAvatarReset("initials")}
                >
                  {t("avatarRemove")}
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-faint">{t("avatarHint")}</p>
            {avatarError ? <p className="text-sm text-rose">{avatarError}</p> : null}
            {avatarSaved ? <p className="text-sm text-mint">{t("saved")}</p> : null}
          </div>
        </div>
      </SettingsSection>

      <SettingsSection title={t("profileTitle")} body={t("profileBody")}>
        <form onSubmit={onSubmit} className="space-y-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{t("displayName")}</span>
            <input
              type="text"
              value={name}
              onChange={(event) => {
                setSaved(false);
                setName(event.target.value);
              }}
              autoComplete="name"
              className="bg-bg"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{t("username")}</span>
            <input
              type="text"
              value={username}
              onChange={(event) => {
                setSaved(false);
                setUsername(event.target.value);
              }}
              autoComplete="username"
              className="bg-bg font-mono"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{t("email")}</span>
            <input type="email" value={email} readOnly className="bg-raised/60 text-muted" />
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
    </div>
  );
}
