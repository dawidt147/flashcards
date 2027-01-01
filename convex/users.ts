import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireServer, requireServerOrUser } from "./authHelpers";

export const createUser = mutation({
  args: {
    email: v.string(),
    userName: v.string(),
    password: v.string(),
    status: v.string(),
  },
  handler: async (ctx, args) => {
    await requireServer(ctx);
    return await ctx.db.insert("users", {
      userName: args.userName,
      email: args.email,
      password: args.password,
      status: args.status,
    });
  },
});

export const getUserById = query({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    return await ctx.db.get("users", args.userId);
  },
});

export const getUserByEmail = query({
  args: {
    email: v.string(),
  },
  handler: async (ctx, args) => {
    await requireServer(ctx);
    return await ctx.db
      .query("users")
      .withIndex("byEmail", (q) => q.eq("email", args.email))
      .first();
  },
});

export const getUserByUsername = query({
  args: {
    userName: v.string(),
  },
  handler: async (ctx, args) => {
    await requireServer(ctx);
    return await ctx.db
      .query("users")
      .withIndex("byUsername", (q) => q.eq("userName", args.userName))
      .first();
  },
});

export const updateUsername = mutation({
  args: {
    userId: v.id("users"),
    userName: v.string(),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    const user = await ctx.db.get("users", args.userId);

    if (!user) {
      return false;
    }

    const taken = await ctx.db
      .query("users")
      .withIndex("byUsername", (q) => q.eq("userName", args.userName))
      .first();

    if (taken && taken._id !== user._id) {
      return false;
    }

    await ctx.db.patch("users", args.userId, { userName: args.userName });
    return true;
  },
});

export const updatePassword = mutation({
  args: {
    userId: v.id("users"),
    password: v.string(),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    const user = await ctx.db.get("users", args.userId);

    if (!user) {
      return false;
    }

    await ctx.db.patch("users", args.userId, { password: args.password });
    return true;
  },
});

export const activateUser = mutation({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    await requireServer(ctx);
    const user = await ctx.db.get("users", args.userId);

    if (!user) {
      throw new Error("User not found");
    }

    if (user.status !== "pending") {
      return { alreadyActive: true as const };
    }

    await ctx.db.patch("users", args.userId, { status: "active" });

    return { alreadyActive: false as const };
  },
});
