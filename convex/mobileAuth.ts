import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

export const upsertGoogleUser = internalMutation({
  args: {
    email: v.string(),
    picture: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const pictureUrl =
      args.picture && args.picture.trim().startsWith("https://")
        ? args.picture.trim()
        : null;

    const existing = await ctx.db
      .query("users")
      .withIndex("byEmail", (q) => q.eq("email", args.email))
      .first();

    if (existing) {
      if (existing.status === "pending") {
        return {
          ok: false as const,
          error: "This account is pending activation. Check your email first.",
        };
      }

      if (pictureUrl) {
        const existingGoogle = await ctx.db
          .query("userMeta")
          .withIndex("byUserMeta", (q) =>
            q.eq("userId", existing._id).eq("name", "googleAvatarUrl"),
          )
          .first();
        if (existingGoogle) {
          await ctx.db.patch("userMeta", existingGoogle._id, { value: pictureUrl });
        } else {
          await ctx.db.insert("userMeta", {
            userId: existing._id,
            name: "googleAvatarUrl",
            value: pictureUrl,
          });
        }

        const sourceMeta = await ctx.db
          .query("userMeta")
          .withIndex("byUserMeta", (q) =>
            q.eq("userId", existing._id).eq("name", "avatarSource"),
          )
          .first();
        if (sourceMeta?.value !== "custom" && sourceMeta?.value !== "initials") {
          const existingAvatar = await ctx.db
            .query("userMeta")
            .withIndex("byUserMeta", (q) =>
              q.eq("userId", existing._id).eq("name", "avatarUrl"),
            )
            .first();
          if (existingAvatar) {
            await ctx.db.patch("userMeta", existingAvatar._id, { value: pictureUrl });
          } else {
            await ctx.db.insert("userMeta", {
              userId: existing._id,
              name: "avatarUrl",
              value: pictureUrl,
            });
          }
          if (sourceMeta) {
            await ctx.db.patch("userMeta", sourceMeta._id, { value: "google" });
          } else {
            await ctx.db.insert("userMeta", {
              userId: existing._id,
              name: "avatarSource",
              value: "google",
            });
          }
        }
      }

      return {
        ok: true as const,
        userId: existing._id,
        email: existing.email,
        userName: existing.userName,
      };
    }

    const userId = await ctx.db.insert("users", {
      email: args.email,
      userName: args.email,
      password: `oauth-google:${crypto.randomUUID()}`,
      status: "active",
    });

    await ctx.db.insert("userMeta", {
      userId,
      name: "source",
      value: "google",
    });
    await ctx.db.insert("userMeta", {
      userId,
      name: "needsOnboarding",
      value: "1",
    });
    if (pictureUrl) {
      await ctx.db.insert("userMeta", {
        userId,
        name: "googleAvatarUrl",
        value: pictureUrl,
      });
      await ctx.db.insert("userMeta", {
        userId,
        name: "avatarUrl",
        value: pictureUrl,
      });
      await ctx.db.insert("userMeta", {
        userId,
        name: "avatarSource",
        value: "google",
      });
    }

    return {
      ok: true as const,
      userId,
      email: args.email,
      userName: args.email,
    };
  },
});
