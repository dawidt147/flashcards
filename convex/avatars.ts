import { mutation, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { requireAuth, requireServerOrUser } from "./authHelpers";

async function setMeta(ctx: MutationCtx, userId: Id<"users">, name: string, value: string) {
  const existing = await ctx.db
    .query("userMeta")
    .withIndex("byUserMeta", (q) => q.eq("userId", userId).eq("name", name))
    .first();

  if (existing) {
    await ctx.db.patch("userMeta", existing._id, { value });
    return;
  }

  await ctx.db.insert("userMeta", { userId, name, value });
}

async function getMetaValue(ctx: MutationCtx, userId: Id<"users">, name: string) {
  const existing = await ctx.db
    .query("userMeta")
    .withIndex("byUserMeta", (q) => q.eq("userId", userId).eq("name", name))
    .first();
  return existing?.value ?? null;
}

async function deleteMeta(ctx: MutationCtx, userId: Id<"users">, name: string) {
  const existing = await ctx.db
    .query("userMeta")
    .withIndex("byUserMeta", (q) => q.eq("userId", userId).eq("name", name))
    .first();
  if (existing) {
    await ctx.db.delete("userMeta", existing._id);
  }
}

async function cleanupStoredAvatar(ctx: MutationCtx, userId: Id<"users">) {
  const storageId = await getMetaValue(ctx, userId, "avatarStorageId");
  if (storageId) {
    try {
      await ctx.storage.delete(storageId as Id<"_storage">);
    } catch {
      // Ignore already-deleted storage objects.
    }
    await deleteMeta(ctx, userId, "avatarStorageId");
  }
}

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireAuth(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const saveUploadedAvatar = mutation({
  args: {
    userId: v.id("users"),
    storageId: v.id("_storage"),
  },
  returns: v.object({
    url: v.string(),
  }),
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    const url = await ctx.storage.getUrl(args.storageId);
    if (!url) {
      throw new Error("Uploaded avatar could not be resolved.");
    }

    await cleanupStoredAvatar(ctx, args.userId);
    await setMeta(ctx, args.userId, "avatarStorageId", args.storageId);
    await setMeta(ctx, args.userId, "avatarUrl", url);
    await setMeta(ctx, args.userId, "avatarSource", "custom");

    return { url };
  },
});

export const syncGoogleAvatar = mutation({
  args: {
    userId: v.id("users"),
    pictureUrl: v.string(),
  },
  returns: v.object({
    url: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    const pictureUrl = args.pictureUrl.trim();
    if (!pictureUrl.startsWith("https://")) {
      return { url: await getMetaValue(ctx, args.userId, "avatarUrl") };
    }

    await setMeta(ctx, args.userId, "googleAvatarUrl", pictureUrl);

    const currentSource = await getMetaValue(ctx, args.userId, "avatarSource");
    if (currentSource !== "custom" && currentSource !== "initials") {
      await setMeta(ctx, args.userId, "avatarUrl", pictureUrl);
      await setMeta(ctx, args.userId, "avatarSource", "google");
      return { url: pictureUrl };
    }

    return { url: await getMetaValue(ctx, args.userId, "avatarUrl") };
  },
});

export const resetAvatar = mutation({
  args: {
    userId: v.id("users"),
    mode: v.union(v.literal("google"), v.literal("initials")),
  },
  returns: v.object({
    url: v.union(v.string(), v.null()),
    source: v.string(),
  }),
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    await cleanupStoredAvatar(ctx, args.userId);

    if (args.mode === "google") {
      const googleUrl = await getMetaValue(ctx, args.userId, "googleAvatarUrl");
      if (googleUrl) {
        await setMeta(ctx, args.userId, "avatarUrl", googleUrl);
        await setMeta(ctx, args.userId, "avatarSource", "google");
        return { url: googleUrl, source: "google" };
      }
    }

    await deleteMeta(ctx, args.userId, "avatarUrl");
    await setMeta(ctx, args.userId, "avatarSource", "initials");
    return { url: null, source: "initials" };
  },
});
