import { api } from "@/root/convex/_generated/api";
import type { Id } from "@/root/convex/_generated/dataModel";
import { getConvexClient } from "./client";

export type RegisteredPushDevice = {
  id: Id<"pushDevices">;
  platform: "web" | "ios";
  endpoint: string;
  label: string;
  updatedAt: number;
};

export type ReminderSettingsData = {
  enabled: boolean;
  reminderHour: number;
  timezone: string;
  streakSaver: boolean;
  devices: RegisteredPushDevice[];
};

export async function getReminderSettings(
  userId: Id<"users">,
): Promise<ReminderSettingsData> {
  return await getConvexClient().query(api.reminders.getReminderSettings, { userId });
}

export async function saveReminderSettings(input: {
  userId: Id<"users">;
  enabled: boolean;
  reminderHour: number;
  timezone: string;
  streakSaver: boolean;
}) {
  return await getConvexClient().mutation(api.reminders.saveReminderSettings, input);
}

export async function registerPushDevice(input: {
  userId: Id<"users">;
  platform: "web" | "ios";
  endpoint: string;
  p256dh?: string;
  auth?: string;
  label?: string;
}) {
  return await getConvexClient().mutation(api.reminders.registerPushDevice, input);
}

export async function unregisterPushDevice(input: {
  userId: Id<"users">;
  deviceId?: Id<"pushDevices">;
  endpoint?: string;
}) {
  return await getConvexClient().mutation(api.reminders.unregisterPushDevice, input);
}

export async function sendTestReminder(userId: Id<"users">) {
  return await getConvexClient().action(api.remindersNode.sendTestReminder, { userId });
}
