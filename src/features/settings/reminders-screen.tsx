"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Bell, Laptop, Smartphone, Trash2 } from "lucide-react";
import {
  removePushDevice,
  subscribePushDevice,
  triggerTestReminder,
  updateReminderSettings,
} from "@/lib/actions/reminders";
import type { ReminderSettingsData } from "@/lib/convex/reminders";
import { Button } from "@/components/ui/button";
import { SettingsSection } from "./settings-section";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function detectDeviceLabel() {
  const ua = navigator.userAgent;
  const os = /Mac OS X|Macintosh/.test(ua)
    ? "Mac"
    : /iPhone|iPad/.test(ua)
      ? "iPhone"
      : /Windows/.test(ua)
        ? "Windows"
        : /Linux/.test(ua)
          ? "Linux"
          : "Device";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  return `${os} · ${browser}`;
}

const hours = Array.from({ length: 17 }, (_, i) => i + 7); // 07:00 .. 23:00

export function RemindersScreen({
  initialSettings,
  vapidPublicKey,
}: {
  initialSettings: ReminderSettingsData;
  vapidPublicKey: string;
}) {
  const t = useTranslations("SettingsPage.reminders");
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialSettings.enabled);
  const [reminderHour, setReminderHour] = useState(initialSettings.reminderHour);
  const [timezone, setTimezone] = useState(() => {
    if (initialSettings.timezone && initialSettings.timezone !== "UTC") {
      return initialSettings.timezone;
    }
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  });
  const [streakSaver, setStreakSaver] = useState(initialSettings.streakSaver);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setStatus(null);
    setError(null);
    startTransition(async () => {
      const res = await updateReminderSettings({
        enabled,
        reminderHour,
        timezone,
        streakSaver,
      });
      if (res.ok) {
        setStatus(t("saved"));
        router.refresh();
      } else {
        setError(t("saveError"));
      }
    });
  }

  async function handleEnableBrowserPush() {
    setStatus(null);
    setError(null);

    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      setError(t("unsupported"));
      return;
    }

    if (!vapidPublicKey) {
      setError(t("missingKey"));
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setError(t("denied"));
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        setError(t("subscribeError"));
        return;
      }

      startTransition(async () => {
        const subRes = await subscribePushDevice({
          endpoint: json.endpoint!,
          p256dh: json.keys!.p256dh,
          auth: json.keys!.auth,
          label: detectDeviceLabel(),
        });

        if (subRes.ok) {
          if (!enabled) {
            setEnabled(true);
            await updateReminderSettings({
              enabled: true,
              reminderHour,
              timezone,
              streakSaver,
            });
          }
          setStatus(t("deviceEnabled"));
          router.refresh();
        } else {
          setError(t("subscribeError"));
        }
      });
    } catch {
      setError(t("subscribeError"));
    }
  }

  function handleSendTest() {
    setStatus(null);
    setError(null);
    startTransition(async () => {
      const res = await triggerTestReminder();
      if (res.ok) {
        setStatus(t("testSent", { count: res.sent }));
      } else {
        setError(t("testFailed"));
      }
    });
  }

  function handleRemoveDevice(deviceId: string) {
    setStatus(null);
    setError(null);
    startTransition(async () => {
      await removePushDevice(deviceId);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <SettingsSection title={t("title")} body={t("body")}>
        <form onSubmit={handleSave} className="space-y-4">
          <label className="flex items-center justify-between gap-4 rounded-lg border border-line bg-bg px-3.5 py-3">
            <div>
              <p className="text-sm font-medium">{t("enableLabel")}</p>
              <p className="text-xs text-muted">{t("enableHint")}</p>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
              className="h-4 w-4 accent-cyan"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-sm text-muted">{t("timeLabel")}</span>
              <select
                value={reminderHour}
                onChange={(event) => setReminderHour(Number(event.target.value))}
                className="bg-bg"
              >
                {hours.map((hour) => (
                  <option key={hour} value={hour}>
                    {`${String(hour).padStart(2, "0")}:00`}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm text-muted">{t("timezoneLabel")}</span>
              <input
                type="text"
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
                className="bg-bg"
              />
            </label>
          </div>

          <label className="flex items-center justify-between gap-4 rounded-lg border border-line bg-bg px-3.5 py-3">
            <div>
              <p className="text-sm font-medium">{t("streakSaverLabel")}</p>
              <p className="text-xs text-muted">{t("streakSaverHint")}</p>
            </div>
            <input
              type="checkbox"
              checked={streakSaver}
              onChange={(event) => setStreakSaver(event.target.checked)}
              className="h-4 w-4 accent-cyan"
            />
          </label>

          <div className="flex items-center gap-3">
            <Button type="submit" disabled={pending}>
              {t("save")}
            </Button>
            {status ? <p className="text-sm text-mint">{status}</p> : null}
            {error ? <p className="text-sm text-rose">{error}</p> : null}
          </div>
        </form>
      </SettingsSection>

      <SettingsSection title={t("devicesTitle")} body={t("devicesBody")}>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" disabled={pending} onClick={handleEnableBrowserPush}>
            <Bell className="h-4 w-4" />
            {t("enableThisDevice")}
          </Button>
          {initialSettings.devices.length > 0 ? (
            <Button type="button" variant="ghost" disabled={pending} onClick={handleSendTest}>
              {t("sendTest")}
            </Button>
          ) : null}
        </div>

        {initialSettings.devices.length === 0 ? (
          <p className="mt-4 text-sm text-muted">{t("noDevices")}</p>
        ) : (
          <ul className="mt-4 divide-y divide-line overflow-hidden rounded-lg border border-line bg-bg">
            {initialSettings.devices.map((device) => (
              <li key={device.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  {device.platform === "ios" ? (
                    <Smartphone className="h-4 w-4 shrink-0 text-muted" />
                  ) : (
                    <Laptop className="h-4 w-4 shrink-0 text-muted" />
                  )}
                  <span className="truncate text-sm">{device.label}</span>
                </div>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => handleRemoveDevice(device.id)}
                  aria-label={t("removeDevice")}
                  className="inline-grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted hover:bg-raised hover:text-rose"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </SettingsSection>
    </div>
  );
}
