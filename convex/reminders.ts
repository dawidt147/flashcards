import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { requireAuth, requireServerOrUser } from "./authHelpers";

const DEFAULT_REMINDER_HOUR = 19;
const DEFAULT_TIMEZONE = "UTC";
const STREAK_SAVER_HOUR = 20;

function localDayAndHour(ms: number, timezone: string): { day: string; hour: number } {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(ms));
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    const day = `${get("year")}-${get("month")}-${get("day")}`;
    const hour = Number.parseInt(get("hour"), 10);
    return { day, hour: Number.isNaN(hour) ? 0 : hour };
  } catch {
    const d = new Date(ms);
    const day = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
    return { day, hour: d.getUTCHours() };
  }
}

async function computeUserReminderSnapshot(
  ctx: QueryCtx,
  userId: Id<"users">,
  timezone: string,
  now: number,
) {
  const [dueStates, allStates, reviews] = await Promise.all([
    ctx.db
      .query("cardStates")
      .withIndex("byUserIdAndDueAt", (q) => q.eq("userId", userId).lte("dueAt", now))
      .collect(),
    ctx.db
      .query("cardStates")
      .withIndex("byUserIdAndDueAt", (q) => q.eq("userId", userId))
      .collect(),
    ctx.db
      .query("reviews")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .collect(),
  ]);

  const { day: todayKey } = localDayAndHour(now, timezone);
  const reviewDays = new Set(
    reviews.map((review) => localDayAndHour(review._creationTime, timezone).day),
  );
  const reviewedToday = reviewDays.has(todayKey);

  // Compute local-timezone streak
  let streakDays = 0;
  const DAY = 24 * 60 * 60 * 1000;
  let cursor = reviewedToday
    ? now
    : reviewDays.has(localDayAndHour(now - DAY, timezone).day)
      ? now - DAY
      : 0;
  while (cursor > 0 && reviewDays.has(localDayAndHour(cursor, timezone).day)) {
    streakDays += 1;
    cursor -= DAY;
  }

  const upcoming = allStates
    .filter((state) => state.dueAt > now)
    .sort((a, b) => a.dueAt - b.dueAt)[0];

  return {
    dueCount: dueStates.length,
    nextDueAt: upcoming ? upcoming.dueAt : null,
    reviewedToday,
    streakDays,
  };
}

export const getReminderSettings = query({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    const [settings, devices] = await Promise.all([
      ctx.db
        .query("reminderSettings")
        .withIndex("byUserId", (q) => q.eq("userId", args.userId))
        .first(),
      ctx.db
        .query("pushDevices")
        .withIndex("byUserId", (q) => q.eq("userId", args.userId))
        .collect(),
    ]);

    return {
      enabled: settings?.enabled ?? false,
      reminderHour: settings?.reminderHour ?? DEFAULT_REMINDER_HOUR,
      timezone: settings?.timezone ?? DEFAULT_TIMEZONE,
      streakSaver: settings?.streakSaver ?? true,
      devices: devices.map((device) => ({
        id: device._id,
        platform: device.platform,
        endpoint: device.endpoint,
        label: device.label ?? (device.platform === "ios" ? "iPhone" : "Browser"),
        updatedAt: device.updatedAt,
      })),
    };
  },
});

export const saveReminderSettings = mutation({
  args: {
    userId: v.id("users"),
    enabled: v.boolean(),
    reminderHour: v.number(),
    timezone: v.string(),
    streakSaver: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    const hour = Math.max(0, Math.min(23, Math.floor(args.reminderHour)));
    const timezone = args.timezone.trim() || DEFAULT_TIMEZONE;
    const now = Date.now();

    const existing = await ctx.db
      .query("reminderSettings")
      .withIndex("byUserId", (q) => q.eq("userId", args.userId))
      .first();

    if (existing) {
      await ctx.db.patch("reminderSettings", existing._id, {
        enabled: args.enabled,
        reminderHour: hour,
        timezone,
        streakSaver: args.streakSaver,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("reminderSettings", {
        userId: args.userId,
        enabled: args.enabled,
        reminderHour: hour,
        timezone,
        streakSaver: args.streakSaver,
        updatedAt: now,
      });
    }

    return { ok: true };
  },
});

async function upsertDevice(
  ctx: MutationCtx,
  args: {
    userId: Id<"users">;
    platform: "web" | "ios";
    endpoint: string;
    p256dh?: string;
    auth?: string;
    label?: string;
  },
) {
  const existing = await ctx.db
    .query("pushDevices")
    .withIndex("byUserIdAndEndpoint", (q) =>
      q.eq("userId", args.userId).eq("endpoint", args.endpoint),
    )
    .first();

  const now = Date.now();
  if (existing) {
    await ctx.db.patch("pushDevices", existing._id, {
      platform: args.platform,
      p256dh: args.p256dh,
      auth: args.auth,
      label: args.label,
      updatedAt: now,
    });
    return existing._id;
  }

  return await ctx.db.insert("pushDevices", {
    userId: args.userId,
    platform: args.platform,
    endpoint: args.endpoint,
    p256dh: args.p256dh,
    auth: args.auth,
    label: args.label,
    updatedAt: now,
  });
}

export const registerPushDevice = mutation({
  args: {
    userId: v.id("users"),
    platform: v.union(v.literal("web"), v.literal("ios")),
    endpoint: v.string(),
    p256dh: v.optional(v.string()),
    auth: v.optional(v.string()),
    label: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    const id = await upsertDevice(ctx, args);
    return { ok: true, id };
  },
});

export const unregisterPushDevice = mutation({
  args: {
    userId: v.id("users"),
    deviceId: v.optional(v.id("pushDevices")),
    endpoint: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);

    if (args.deviceId) {
      const device = await ctx.db.get("pushDevices", args.deviceId);
      if (device && device.userId === args.userId) {
        await ctx.db.delete("pushDevices", device._id);
      }
      return { ok: true };
    }

    if (args.endpoint) {
      const device = await ctx.db
        .query("pushDevices")
        .withIndex("byUserIdAndEndpoint", (q) =>
          q.eq("userId", args.userId).eq("endpoint", args.endpoint!),
        )
        .first();
      if (device) {
        await ctx.db.delete("pushDevices", device._id);
      }
    }

    return { ok: true };
  },
});

/**
 * Mobile (iPhone) sync endpoint: returns reminder preferences + live due/streak
 * snapshot so the iOS app can schedule offline UNUserNotificationCenter reminders.
 */
export const getMobileReminderSync = query({
  args: {},
  handler: async (ctx) => {
    const identity = await requireAuth(ctx);
    const userId = identity.subject as Id<"users">;
    const settings = await ctx.db
      .query("reminderSettings")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .first();

    const timezone = settings?.timezone ?? DEFAULT_TIMEZONE;
    const snapshot = await computeUserReminderSnapshot(ctx, userId, timezone, Date.now());

    return {
      enabled: settings?.enabled ?? false,
      reminderHour: settings?.reminderHour ?? DEFAULT_REMINDER_HOUR,
      timezone,
      streakSaver: settings?.streakSaver ?? true,
      ...snapshot,
    };
  },
});

export const registerMobilePushDevice = mutation({
  args: {
    endpoint: v.string(),
    label: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await requireAuth(ctx);
    const userId = identity.subject as Id<"users">;
    const id = await upsertDevice(ctx, {
      userId,
      platform: "ios",
      endpoint: args.endpoint,
      label: args.label ?? "iPhone",
    });
    return { ok: true, id };
  },
});

export const getUserDevicesInternal = internalQuery({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("pushDevices")
      .withIndex("byUserId", (q) => q.eq("userId", args.userId))
      .collect();
  },
});

export const getDueReminderTargets = internalQuery({
  args: {
    now: v.number(),
  },
  handler: async (ctx, args) => {
    const enabledSettings = await ctx.db
      .query("reminderSettings")
      .withIndex("byEnabled", (q) => q.eq("enabled", true))
      .collect();

    const targets: Array<{
      settingsId: Id<"reminderSettings">;
      userId: Id<"users">;
      kind: "daily" | "streak";
      localDay: string;
      title: string;
      body: string;
      url: string;
      devices: Array<{
        id: Id<"pushDevices">;
        platform: "web" | "ios";
        endpoint: string;
        p256dh?: string;
        auth?: string;
      }>;
    }> = [];

    for (const setting of enabledSettings) {
      const { day: localDay, hour } = localDayAndHour(args.now, setting.timezone);
      const wantDaily =
        hour === setting.reminderHour && setting.lastNotifiedDay !== localDay;
      const wantStreak =
        setting.streakSaver &&
        hour === STREAK_SAVER_HOUR &&
        setting.lastStreakNotifiedDay !== localDay;

      if (!wantDaily && !wantStreak) {
        continue;
      }

      const devices = await ctx.db
        .query("pushDevices")
        .withIndex("byUserId", (q) => q.eq("userId", setting.userId))
        .collect();
      if (devices.length === 0) {
        continue;
      }

      const snapshot = await computeUserReminderSnapshot(
        ctx,
        setting.userId,
        setting.timezone,
        args.now,
      );

      if (snapshot.reviewedToday) {
        continue;
      }

      const devicePayload = devices.map((d) => ({
        id: d._id,
        platform: d.platform,
        endpoint: d.endpoint,
        p256dh: d.p256dh,
        auth: d.auth,
      }));

      if (wantDaily && snapshot.dueCount > 0) {
        targets.push({
          settingsId: setting._id,
          userId: setting.userId,
          kind: "daily",
          localDay,
          title: "Time for your Kernel lesson",
          body: `${snapshot.dueCount} ${snapshot.dueCount === 1 ? "card is" : "cards are"} due for review.`,
          url: "/dashboard/review",
          devices: devicePayload,
        });
      } else if (wantStreak && snapshot.streakDays >= 3) {
        targets.push({
          settingsId: setting._id,
          userId: setting.userId,
          kind: "streak",
          localDay,
          title: `Keep your ${snapshot.streakDays}-day streak alive`,
          body: "Complete a quick review before midnight to protect your streak.",
          url: "/dashboard/review",
          devices: devicePayload,
        });
      }
    }

    return targets;
  },
});

export const markReminderSent = internalMutation({
  args: {
    settingsId: v.id("reminderSettings"),
    kind: v.union(v.literal("daily"), v.literal("streak")),
    localDay: v.string(),
  },
  handler: async (ctx, args) => {
    if (args.kind === "daily") {
      await ctx.db.patch("reminderSettings", args.settingsId, {
        lastNotifiedDay: args.localDay,
      });
    } else {
      await ctx.db.patch("reminderSettings", args.settingsId, {
        lastStreakNotifiedDay: args.localDay,
      });
    }
  },
});

export const removeStalePushDevice = internalMutation({
  args: {
    deviceId: v.id("pushDevices"),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get("pushDevices", args.deviceId);
    if (existing) {
      await ctx.db.delete("pushDevices", args.deviceId);
    }
  },
});
