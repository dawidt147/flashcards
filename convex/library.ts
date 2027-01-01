import { query } from "./_generated/server";
import { v } from "convex/values";
import { requireServerOrUser } from "./authHelpers";

export const getAuthorLibrary = query({
  args: {
    authorId: v.id("users"),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    const courses = await ctx.db
      .query("courses")
      .withIndex("byAuthorId", (q) => q.eq("authorId", args.authorId))
      .collect();

    const folders = await ctx.db
      .query("taxonomies")
      .withIndex("byAuthorIdAndType", (q) =>
        q.eq("authorId", args.authorId).eq("type", "folder"),
      )
      .collect();

    const folderSlugById = new Map(folders.map((folder) => [folder._id, folder.slug]));

    const sets = [];

    for (const course of courses) {
      if (course.type !== "flashcards") {
        continue;
      }

      const cards = await ctx.db
        .query("flashcards")
        .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
        .collect();

      const links = await ctx.db
        .query("taxonomyRelationships")
        .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
        .collect();

      const folderSlugs = links
        .map((link) => folderSlugById.get(link.taxonomyId))
        .filter((slug): slug is string => Boolean(slug));

      sets.push({
        id: course._id,
        title: course.title,
        description: course.description,
        tags: course.tags ?? [],
        coverPreset: course.coverPreset ?? undefined,
        coverImageUrl: course.coverImageUrl ?? undefined,
        termCount: cards.length,
        creationTime: course._creationTime,
        href: course.permalink,
        folderSlugs,
      });
    }

    return {
      folders: folders.map((folder) => ({
        id: folder._id,
        slug: folder.slug,
        title: folder.title,
        parentId: folder.parentId ?? null,
        parentSlug: folder.parentId ? (folderSlugById.get(folder.parentId) ?? null) : null,
        color: folder.color ?? null,
      })),
      sets,
    };
  },
});
