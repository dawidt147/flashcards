import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireServer, requireServerOrUser } from "./authHelpers";

export const addUserMeta = mutation({
  args: {
    userId: v.id("users"),
    name: v.string(),
    value: v.string(),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    return await ctx.db.insert("userMeta", {
      userId: args.userId,
      name: args.name,
      value: args.value,
    });
  },
});

export const getUserMeta = query({
  args: {
    userId: v.id("users"),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    return await ctx.db
      .query("userMeta")
      .withIndex("byUserMeta", (q) => q.eq("userId", args.userId).eq("name", args.name))
      .first();
  },
});

export const getUserMetaByNameAndValue = query({
  args: {
    name: v.string(),
    value: v.string(),
  },
  handler: async (ctx, args) => {
    await requireServer(ctx);
    return await ctx.db
      .query("userMeta")
      .withIndex("byNameAndValue", (q) => q.eq("name", args.name).eq("value", args.value))
      .first();
  },
});

export const removeUserMeta = mutation({
  args: {
    userId: v.id("users"),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    const metaId = await ctx.db
      .query("userMeta")
      .withIndex("byUserMeta", (q) => q.eq("userId", args.userId).eq("name", args.name))
      .first();

    if (metaId) {
      return await ctx.db.delete("userMeta", metaId._id);
    }

    return metaId;
  },
});
