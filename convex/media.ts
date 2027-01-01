import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireAuth } from "./authHelpers";

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireAuth(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const resolveStorageUrl = mutation({
  args: {
    storageId: v.id("_storage"),
  },
  returns: v.object({
    url: v.string(),
    storageId: v.id("_storage"),
  }),
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    const url = await ctx.storage.getUrl(args.storageId);
    if (!url) {
      throw new Error("Uploaded media could not be resolved.");
    }
    return { url, storageId: args.storageId };
  },
});
