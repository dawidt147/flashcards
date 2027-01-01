"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/root/auth";
import type { Id } from "@/root/convex/_generated/dataModel";
import {
  registerPushDevice,
  saveReminderSettings,
  sendTestReminder,
  unregisterPushDevice,
} from "@/lib/convex/reminders";
import { getUserByEmail } from "@/lib/convex/users";

async function currentUserId(): Promise<Id<"users"> | null> {
  const session = await auth();
  const email = session?.user?.email ?? "";
  if (!email) return null;
  const user = await getUserByEmail(email);
  return user?._id ?? null;
}

export async function updateReminderSettings(input: {
  enabled: boolean;
  reminderHour: number;
  timezone: string;
  streakSaver: boolean;
}): Promise<{ ok: boolean }> {
  const userId = await currentUserId();
  if (!userId) return { ok: false };

  await saveReminderSettings({
    userId,
    enabled: Boolean(input.enabled),
    reminderHour: Math.max(0, Math.min(23, Math.floor(input.reminderHour))),
    timezone: input.timezone.slice(0, 100) || "UTC",
    streakSaver: Boolean(input.streakSaver),
  });

  revalidatePath("/dashboard/settings/reminders");
  return { ok: true };
}

export async function subscribePushDevice(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  label?: string;
}): Promise<{ ok: boolean }> {
  const userId = await currentUserId();
  if (!userId || !input.endpoint || !input.p256dh || !input.auth) {
    return { ok: false };
  }

  await registerPushDevice({
    userId,
    platform: "web",
    endpoint: input.endpoint,
    p256dh: input.p256dh,
    auth: input.auth,
    label: input.label?.slice(0, 80) || "Browser",
  });

  revalidatePath("/dashboard/settings/reminders");
  return { ok: true };
}

export async function removePushDevice(deviceId: string): Promise<{ ok: boolean }> {
  const userId = await currentUserId();
  if (!userId || !deviceId) return { ok: false };

  await unregisterPushDevice({
    userId,
    deviceId: deviceId as Id<"pushDevices">,
  });

  revalidatePath("/dashboard/settings/reminders");
  return { ok: true };
}

export async function triggerTestReminder(): Promise<{ ok: boolean; sent: number }> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, sent: 0 };

  return await sendTestReminder(userId);
}
