import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

export const upsertGoogleUser = internalMutation({
  args: {
    email: v.string(),
  },
  handler: async (ctx, args) => {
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

    return {
      ok: true as const,
      userId,
      email: args.email,
      userName: args.email,
    };
  },
});
