"use node";

import * as webpush from "web-push";
import { action, internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";

function configureVapid(): boolean {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? "mailto:reminders@kernel.local";
  if (!publicKey || !privateKey) {
    return false;
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return true;
}

async function deliverToDevice(
  device: {
    id: Id<"pushDevices">;
    platform: "web" | "ios";
    endpoint: string;
    p256dh?: string;
    auth?: string;
  },
  payload: { title: string; body: string; url: string },
  vapidReady: boolean,
): Promise<{ ok: boolean; stale?: boolean }> {
  if (device.platform === "web") {
    if (!vapidReady || !device.p256dh || !device.auth) {
      return { ok: false };
    }
    try {
      await webpush.sendNotification(
        {
          endpoint: device.endpoint,
          keys: {
            p256dh: device.p256dh,
            auth: device.auth,
          },
        },
        JSON.stringify(payload),
      );
      return { ok: true };
    } catch (error: unknown) {
      const statusCode =
        typeof error === "object" && error !== null && "statusCode" in error
          ? Number((error as { statusCode?: number }).statusCode)
          : 0;
      if (statusCode === 404 || statusCode === 410) {
        return { ok: false, stale: true };
      }
      return { ok: false };
    }
  }

  // iOS Expo push token support (ExponentPushToken[...])
  if (device.platform === "ios" && device.endpoint.startsWith("ExponentPushToken[")) {
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          to: device.endpoint,
          sound: "default",
          title: payload.title,
          body: payload.body,
          data: { url: payload.url },
        }),
      });
      return { ok: response.ok };
    } catch {
      return { ok: false };
    }
  }

  return { ok: false };
}

export const dispatchDueReminders = internalAction({
  args: {},
  handler: async (ctx): Promise<{ checked: number; sentUsers: number }> => {
    const vapidReady = configureVapid();
    const targets = await ctx.runQuery(internal.reminders.getDueReminderTargets, {
      now: Date.now(),
    });

    let sentUsers = 0;
    for (const target of targets) {
      let delivered = false;
      for (const device of target.devices) {
        const res = await deliverToDevice(
          device,
          { title: target.title, body: target.body, url: target.url },
          vapidReady,
        );
        if (res.ok) {
          delivered = true;
        } else if (res.stale) {
          await ctx.runMutation(internal.reminders.removeStalePushDevice, {
            deviceId: device.id,
          });
        }
      }

      if (delivered) {
        await ctx.runMutation(internal.reminders.markReminderSent, {
          settingsId: target.settingsId,
          kind: target.kind,
          localDay: target.localDay,
        });
        sentUsers += 1;
      }
    }

    return { checked: targets.length, sentUsers };
  },
});

export const sendTestReminder = action({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args): Promise<{ ok: boolean; sent: number }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Not authenticated");
    }
    const isServer =
      identity.subject === "nextjs-server" && identity.email === "server@kernel.local";
    if (!isServer && identity.subject !== args.userId) {
      throw new Error("Forbidden");
    }

    const vapidReady = configureVapid();
    const devices = await ctx.runQuery(internal.reminders.getUserDevicesInternal, {
      userId: args.userId,
    });

    if (devices.length === 0) {
      return { ok: false, sent: 0 };
    }

    let sent = 0;
    for (const device of devices) {
      const res = await deliverToDevice(
        {
          id: device._id,
          platform: device.platform,
          endpoint: device.endpoint,
          p256dh: device.p256dh,
          auth: device.auth,
        },
        {
          title: "Kernel reminder test",
          body: "Study reminders are active on this device.",
          url: "/dashboard/review",
        },
        vapidReady,
      );
      if (res.ok) {
        sent += 1;
      } else if (res.stale) {
        await ctx.runMutation(internal.reminders.removeStalePushDevice, {
          deviceId: device._id,
        });
      }
    }

    return { ok: sent > 0, sent };
  },
});
