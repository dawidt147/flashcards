import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

const grade = v.union(
  v.literal("again"),
  v.literal("hard"),
  v.literal("good"),
  v.literal("easy"),
);

export const recordSession = mutation({
  args: {
    userId: v.id("users"),
    courseId: v.id("courses"),
    sessionId: v.string(),
    elapsedMs: v.number(),
    reviews: v.array(
      v.object({
        cardId: v.string(),
        term: v.string(),
        grade,
      }),
    ),
  },
  handler: async (ctx, args) => {
    const course = await ctx.db.get(args.courseId);

    if (!course || course.authorId !== args.userId || course.type !== "flashcards") {
      return false;
    }

    if (args.reviews.length === 0) {
      return false;
    }

    const existing = await ctx.db
      .query("reviews")
      .withIndex("byUserIdAndSessionId", (q) =>
        q.eq("userId", args.userId).eq("sessionId", args.sessionId),
      )
      .collect();
    const seen = new Set(existing.map((review) => review.cardId));
    let wrote = false;

    for (const review of args.reviews) {
      if (seen.has(review.cardId)) {
        continue;
      }

      await ctx.db.insert("reviews", {
        userId: args.userId,
        courseId: args.courseId,
        cardId: review.cardId,
        term: review.term,
        grade: review.grade,
        sessionId: args.sessionId,
        elapsedMs: args.elapsedMs,
      });
      wrote = true;
    }

    return wrote || existing.length > 0;
  },
});

export const getReviewsByUserId = query({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("reviews")
      .withIndex("byUserId", (q) => q.eq("userId", args.userId))
      .collect();
  },
});
