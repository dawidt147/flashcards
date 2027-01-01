import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { languageCardData } from "./cardData";
import { isServerIdentity, requireAuth, requireCourseAccess } from "./authHelpers";

export const createFlashcard = mutation({
  args: {
    courseId: v.id("courses"),
    data: languageCardData,
  },
  handler: async (ctx, args) => {
    const course = await requireCourseAccess(ctx, args.courseId, { write: true });
    if (!course) {
      throw new Error("Course not found");
    }
    return await ctx.db.insert("flashcards", {
      courseId: args.courseId,
      data: args.data,
    });
  },
});

export const getFlashcardById = query({
  args: {
    flashcardId: v.id("flashcards"),
  },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    const card = await ctx.db.get("flashcards", args.flashcardId);
    if (!card) {
      return null;
    }
    await requireCourseAccess(ctx, card.courseId);
    return card;
  },
});

export const getFlashcardsByCourseId = query({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    const course = await requireCourseAccess(ctx, args.courseId);
    if (!course) {
      return [];
    }
    return await ctx.db
      .query("flashcards")
      .withIndex("byCourseId", (q) => q.eq("courseId", args.courseId))
      .collect();
  },
});

export const getFlashcardsByCourseKey = query({
  args: {
    key: v.number(),
  },
  handler: async (ctx, args) => {
    const identity = await requireAuth(ctx);
    const course = await ctx.db
      .query("courses")
      .withIndex("byKey", (q) => q.eq("key", args.key))
      .unique();

    if (!course) {
      return [];
    }

    if (
      !isServerIdentity(identity) &&
      course.authorId !== identity.subject &&
      course.visibility !== "public"
    ) {
      throw new Error("Forbidden");
    }

    return await ctx.db
      .query("flashcards")
      .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
      .collect();
  },
});

export const removeFlashcard = mutation({
  args: {
    flashcardId: v.id("flashcards"),
  },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    const card = await ctx.db.get("flashcards", args.flashcardId);
    if (!card) {
      return;
    }
    await requireCourseAccess(ctx, card.courseId, { write: true });
    return await ctx.db.delete("flashcards", args.flashcardId);
  },
});

export const removeFlashcardsFromCourse = mutation({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    const course = await requireCourseAccess(ctx, args.courseId, { write: true });
    if (!course) {
      return false;
    }
    const flashcards = await ctx.db
      .query("flashcards")
      .withIndex("byCourseId", (q) => q.eq("courseId", args.courseId))
      .collect();

    if (flashcards.length === 0) return false;

    for (const flashcard of flashcards) {
      await ctx.db.delete("flashcards", flashcard._id);
    }

    return true;
  },
});
