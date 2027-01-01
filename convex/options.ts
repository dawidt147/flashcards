import { internalMutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireServer } from "./authHelpers";

export const getOption = query({
  args: {
    optionName: v.string(),
  },
  handler: async (ctx, args) => {
    await requireServer(ctx);
    return await ctx.db
      .query("options")
      .withIndex("byOption", (q) => q.eq("name", args.optionName))
      .first();
  },
});

export const setOption = internalMutation({
  args: {
    name: v.string(),
    value: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("options")
      .withIndex("byOption", (q) => q.eq("name", args.name))
      .first();

    if (existing) {
      await ctx.db.patch("options", existing._id, { value: args.value });
      return existing._id;
    }

    return await ctx.db.insert("options", {
      name: args.name,
      value: args.value,
    });
  },
});
