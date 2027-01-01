import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getNextKey } from "./counters";
import {
  isServerIdentity,
  requireAuth,
  requireCourseAccess,
  requireServerOrUser,
} from "./authHelpers";

function generatePermalink(
  slug: string,
  key: number,
  type: "flashcards" | "tests",
): string {
  return `/dashboard/${type}/${key}/${slug}`;
}

export const createCourse = mutation({
  args: {
    authorId: v.id("users"),
    type: v.union(v.literal("flashcards"), v.literal("tests")),
    slug: v.string(),
    visibility: v.union(v.literal("public"), v.literal("private")),
    title: v.string(),
    description: v.string(),
    tags: v.optional(v.array(v.string())),
    coverPreset: v.optional(v.string()),
    coverImageUrl: v.optional(v.string()),
    coverStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    const key = await getNextKey(ctx, "courses");
    const permalink = generatePermalink(args.slug, key, args.type);

    return await ctx.db.insert("courses", {
      key,
      authorId: args.authorId,
      type: args.type,
      slug: args.slug,
      permalink: permalink,
      visibility: args.visibility,
      title: args.title,
      description: args.description,
      ...(args.tags ? { tags: args.tags } : {}),
      ...(args.coverPreset ? { coverPreset: args.coverPreset } : {}),
      ...(args.coverImageUrl ? { coverImageUrl: args.coverImageUrl } : {}),
      ...(args.coverStorageId ? { coverStorageId: args.coverStorageId } : {}),
    });
  },
});

export const updateCourse = mutation({
  args: {
    courseId: v.id("courses"),
    key: v.number(),
    type: v.union(v.literal("flashcards"), v.literal("tests")),
    slug: v.string(),
    visibility: v.union(v.literal("public"), v.literal("private")),
    title: v.string(),
    description: v.string(),
    tags: v.optional(v.array(v.string())),
    coverPreset: v.optional(v.string()),
    coverImageUrl: v.optional(v.string()),
    coverStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const course = await requireCourseAccess(ctx, args.courseId, { write: true });
    if (!course) {
      throw new Error("Course not found");
    }

    const permalink = generatePermalink(args.slug, args.key, args.type);

    return await ctx.db.patch("courses", args.courseId, {
      slug: args.slug,
      permalink: permalink,
      visibility: args.visibility,
      title: args.title,
      description: args.description,
      tags: args.tags ?? [],
      coverPreset: args.coverPreset,
      coverImageUrl: args.coverImageUrl,
      coverStorageId: args.coverStorageId,
    });
  },
});

export const getCourseById = query({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    return await requireCourseAccess(ctx, args.courseId);
  },
});

export const getCourseByKey = query({
  args: { key: v.number() },
  handler: async (ctx, args) => {
    const identity = await requireAuth(ctx);
    const course = await ctx.db
      .query("courses")
      .withIndex("byKey", (q) => q.eq("key", args.key))
      .unique();

    if (!course) {
      return null;
    }

    if (
      isServerIdentity(identity) ||
      course.authorId === identity.subject ||
      course.visibility === "public"
    ) {
      return course;
    }

    throw new Error("Forbidden");
  },
});

export const courseSlugExists = query({
  args: {
    slug: v.string(),
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    const slugExists = await ctx.db
      .query("courses")
      .withIndex("bySlug", (q) => q.eq("slug", args.slug))
      .filter((q) => q.eq(q.field("authorId"), args.userId))
      .first();

    return Boolean(slugExists);
  },
});

export const getUserCourses = query({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    return await ctx.db
      .query("courses")
      .withIndex("byAuthorId", (q) => q.eq("authorId", args.userId))
      .collect();
  },
});

export const deleteCourse = mutation({
  args: {
    authorId: v.id("users"),
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    const course = await ctx.db.get("courses", args.courseId);

    if (!course || course.authorId !== args.authorId) {
      return false;
    }

    const [cards, links, userReviews, states] = await Promise.all([
      ctx.db
        .query("flashcards")
        .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
        .collect(),
      ctx.db
        .query("taxonomyRelationships")
        .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
        .collect(),
      ctx.db
        .query("reviews")
        .withIndex("byUserId", (q) => q.eq("userId", course.authorId))
        .collect(),
      ctx.db
        .query("cardStates")
        .withIndex("byUserIdAndCourseId", (q) =>
          q.eq("userId", course.authorId).eq("courseId", course._id),
        )
        .collect(),
    ]);

    for (const card of cards) {
      await ctx.db.delete("flashcards", card._id);
    }
    for (const link of links) {
      await ctx.db.delete("taxonomyRelationships", link._id);
    }
    for (const review of userReviews) {
      if (review.courseId === course._id) {
        await ctx.db.delete("reviews", review._id);
      }
    }
    for (const state of states) {
      await ctx.db.delete("cardStates", state._id);
    }

    await ctx.db.delete("courses", course._id);
    return true;
  },
});
