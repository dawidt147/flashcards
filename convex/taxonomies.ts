import { query, mutation, type MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { requireServerOrUser, requireTaxonomyAccess } from "./authHelpers";

const MAX_FOLDER_DEPTH = 5;

async function validateParent(
  ctx: MutationCtx,
  authorId: Id<"users">,
  type: string,
  parentId: Id<"taxonomies">,
  selfId?: Id<"taxonomies">,
) {
  let depth = 1;
  let cursor: Id<"taxonomies"> | undefined = parentId;
  const seen = new Set<string>(selfId ? [selfId] : []);

  while (cursor) {
    if (seen.has(cursor)) {
      throw new Error("A folder cannot be placed inside itself or its subfolder.");
    }
    seen.add(cursor);

    const node: Doc<"taxonomies"> | null = await ctx.db.get("taxonomies", cursor);
    if (!node || node.authorId !== authorId || node.type !== type) {
      throw new Error("Parent folder not found.");
    }

    depth += 1;
    if (depth > MAX_FOLDER_DEPTH) {
      throw new Error(`Folders can be nested at most ${MAX_FOLDER_DEPTH} levels deep.`);
    }
    cursor = node.parentId;
  }
}

export const createTaxonomy = mutation({
  args: {
    authorId: v.id("users"),
    type: v.string(),
    slug: v.string(),
    title: v.string(),
    description: v.string(),
    parentId: v.optional(v.id("taxonomies")),
    color: v.optional(
      v.union(
        v.literal("mint"),
        v.literal("cyan"),
        v.literal("violet"),
        v.literal("amber"),
        v.literal("rose"),
      ),
    ),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    if (args.parentId) {
      await validateParent(ctx, args.authorId, args.type, args.parentId);
    }

    return await ctx.db.insert("taxonomies", {
      authorId: args.authorId,
      type: args.type,
      slug: args.slug,
      title: args.title,
      description: args.description,
      ...(args.parentId ? { parentId: args.parentId } : {}),
      ...(args.color ? { color: args.color } : {}),
    });
  },
});

export const updateTaxonomyParent = mutation({
  args: {
    authorId: v.id("users"),
    taxonomyId: v.id("taxonomies"),
    parentId: v.union(v.id("taxonomies"), v.null()),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    const folder = await ctx.db.get("taxonomies", args.taxonomyId);
    if (!folder || folder.authorId !== args.authorId) {
      throw new Error("Folder not found.");
    }

    if (args.parentId) {
      await validateParent(ctx, args.authorId, folder.type, args.parentId, folder._id);
      await ctx.db.patch("taxonomies", folder._id, { parentId: args.parentId });
    } else {
      await ctx.db.patch("taxonomies", folder._id, { parentId: undefined });
    }
  },
});

export const getTaxonomyById = query({
  args: {
    taxonomyId: v.id("taxonomies"),
  },
  handler: async (ctx, args) => {
    return await requireTaxonomyAccess(ctx, args.taxonomyId);
  },
});

export const getTaxonomiesByAuthorId = query({
  args: {
    authorId: v.id("users"),
    type: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    const type = args.type;
    if (type !== undefined) {
      return await ctx.db
        .query("taxonomies")
        .withIndex("byAuthorIdAndType", (q) =>
          q.eq("authorId", args.authorId).eq("type", type),
        )
        .collect();
    }

    return await ctx.db
      .query("taxonomies")
      .withIndex("byAuthorId", (q) => q.eq("authorId", args.authorId))
      .collect();
  },
});

export const removeTaxonomy = mutation({
  args: {
    taxonomyId: v.id("taxonomies"),
  },
  handler: async (ctx, args) => {
    const folder = await requireTaxonomyAccess(ctx, args.taxonomyId);
    if (!folder) {
      return;
    }

    const children = await ctx.db
      .query("taxonomies")
      .withIndex("byAuthorIdAndParentId", (q) =>
        q.eq("authorId", folder.authorId).eq("parentId", folder._id),
      )
      .collect();

    for (const child of children) {
      await ctx.db.patch("taxonomies", child._id, {
        parentId: folder.parentId,
      });
    }

    const relationships = await ctx.db
      .query("taxonomyRelationships")
      .withIndex("byTaxonomyId", (q) => q.eq("taxonomyId", args.taxonomyId))
      .collect();

    for (const relationship of relationships) {
      await ctx.db.delete("taxonomyRelationships", relationship._id);
    }

    await ctx.db.delete("taxonomies", args.taxonomyId);
  },
});

export const taxonomySlugExists = query({
  args: {
    slug: v.string(),
    type: v.string(),
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    const slugExists = await ctx.db
      .query("taxonomies")
      .withIndex("bySlug", (q) => q.eq("slug", args.slug))
      .filter((q) =>
        q.and(
          q.eq(q.field("authorId"), args.userId),
          q.eq(q.field("type"), args.type),
        ),
      )
      .first();

    return Boolean(slugExists);
  },
});
