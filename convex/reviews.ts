import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { requireServerOrUser } from "./authHelpers";
import { readStudySettings } from "./studySettings";
import {
  applyFsrsReview,
  replayReviewsToFsrsState,
  type FsrsCardState,
  type ReviewGrade,
} from "./fsrs";

const grade = v.union(
  v.literal("again"),
  v.literal("hard"),
  v.literal("good"),
  v.literal("easy"),
);

export async function upsertCardState(
  ctx: MutationCtx,
  params: {
    userId: Id<"users">;
    courseId: Id<"courses">;
    cardId: string;
    grade: ReviewGrade;
    now: number;
  },
): Promise<FsrsCardState> {
  const existing = await ctx.db
    .query("cardStates")
    .withIndex("byUserIdAndCardId", (q) =>
      q.eq("userId", params.userId).eq("cardId", params.cardId),
    )
    .first();

  const current: FsrsCardState | null = existing
    ? {
        dueAt: existing.dueAt,
        stability: existing.stability,
        difficulty: existing.difficulty,
        scheduledDays: existing.scheduledDays,
        learningSteps: existing.learningSteps,
        reps: existing.reps,
        lapses: existing.lapses,
        state: existing.state,
        lastReviewAt: existing.lastReviewAt,
      }
    : null;

  const settings = await readStudySettings(ctx, params.userId);
  const next = applyFsrsReview(current, params.grade, params.now, settings.targetRetention);

  if (existing) {
    await ctx.db.patch("cardStates", existing._id, {
      courseId: params.courseId,
      dueAt: next.dueAt,
      stability: next.stability,
      difficulty: next.difficulty,
      scheduledDays: next.scheduledDays,
      learningSteps: next.learningSteps,
      reps: next.reps,
      lapses: next.lapses,
      state: next.state,
      lastReviewAt: next.lastReviewAt,
    });
  } else {
    await ctx.db.insert("cardStates", {
      userId: params.userId,
      courseId: params.courseId,
      cardId: params.cardId,
      dueAt: next.dueAt,
      stability: next.stability,
      difficulty: next.difficulty,
      scheduledDays: next.scheduledDays,
      learningSteps: next.learningSteps,
      reps: next.reps,
      lapses: next.lapses,
      state: next.state,
      lastReviewAt: next.lastReviewAt,
    });
  }

  return next;
}

export const recordCardReview = mutation({
  args: {
    userId: v.id("users"),
    courseId: v.id("courses"),
    cardId: v.string(),
    term: v.string(),
    grade,
    sessionId: v.string(),
    elapsedMs: v.number(),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    const course = await ctx.db.get("courses", args.courseId);

    if (!course || course.authorId !== args.userId || course.type !== "flashcards") {
      return { ok: false as const, state: null };
    }

    const now = Date.now();
    await ctx.db.insert("reviews", {
      userId: args.userId,
      courseId: args.courseId,
      cardId: args.cardId,
      term: args.term,
      grade: args.grade,
      sessionId: args.sessionId,
      elapsedMs: args.elapsedMs,
    });

    const state = await upsertCardState(ctx, {
      userId: args.userId,
      courseId: args.courseId,
      cardId: args.cardId,
      grade: args.grade,
      now,
    });

    return { ok: true as const, state };
  },
});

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
    await requireServerOrUser(ctx, args.userId);
    const course = await ctx.db.get("courses", args.courseId);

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
    const now = Date.now();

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
      await upsertCardState(ctx, {
        userId: args.userId,
        courseId: args.courseId,
        cardId: review.cardId,
        grade: review.grade,
        now,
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
    await requireServerOrUser(ctx, args.userId);
    return await ctx.db
      .query("reviews")
      .withIndex("byUserId", (q) => q.eq("userId", args.userId))
      .collect();
  },
});

export const getCardStatesByCourseId = query({
  args: {
    userId: v.id("users"),
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    return await ctx.db
      .query("cardStates")
      .withIndex("byUserIdAndCourseId", (q) =>
        q.eq("userId", args.userId).eq("courseId", args.courseId),
      )
      .collect();
  },
});

export const getLessonQueue = query({
  args: {
    userId: v.id("users"),
    courseId: v.optional(v.id("courses")),
    now: v.optional(v.number()),
    limit: v.optional(v.number()),
    newLimit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    const settings = await readStudySettings(ctx, args.userId);
    const now = args.now ?? Date.now();
    const limit = Math.max(1, Math.min(args.limit ?? settings.cardsPerLesson, 100));
    const newLimit = Math.max(0, Math.min(args.newLimit ?? settings.newCardsPerLesson, limit));

    const [dueStates, allStates, courses] = await Promise.all([
      ctx.db
        .query("cardStates")
        .withIndex("byUserIdAndDueAt", (q) => q.eq("userId", args.userId).lte("dueAt", now))
        .collect(),
      ctx.db
        .query("cardStates")
        .withIndex("byUserIdAndDueAt", (q) => q.eq("userId", args.userId))
        .collect(),
      ctx.db
        .query("courses")
        .withIndex("byAuthorId", (q) => q.eq("authorId", args.userId))
        .collect(),
    ]);

    const flashcardCourses = courses.filter(
      (course) =>
        course.type === "flashcards" &&
        (args.courseId ? course._id === args.courseId : true),
    );
    const courseById = new Map(flashcardCourses.map((course) => [course._id, course]));

    const filteredDue = dueStates
      .filter((state) => courseById.has(state.courseId))
      .sort((a, b) => a.dueAt - b.dueAt);

    const seenCardIds = new Set(allStates.map((state) => state.cardId));

    // Load cards for courses that have due cards or when we need new cards
    const cardsByCourse = await Promise.all(
      flashcardCourses.map(async (course) => {
        const docs = await ctx.db
          .query("flashcards")
          .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
          .collect();
        docs.sort((a, b) => {
          const ao = typeof a.data.order === "number" ? a.data.order : Number.MAX_SAFE_INTEGER;
          const bo = typeof b.data.order === "number" ? b.data.order : Number.MAX_SAFE_INTEGER;
          return ao - bo || a._creationTime - b._creationTime;
        });
        return { course, docs };
      }),
    );

    const docLookup = new Map<
      string,
      {
        course: (typeof flashcardCourses)[number];
        doc: (typeof cardsByCourse)[number]["docs"][number];
      }
    >();
    const newCandidates: Array<{
      course: (typeof flashcardCourses)[number];
      doc: (typeof cardsByCourse)[number]["docs"][number];
    }> = [];

    for (const { course, docs } of cardsByCourse) {
      for (const doc of docs) {
        docLookup.set(doc._id, { course, doc });
        if (!seenCardIds.has(doc._id)) {
          newCandidates.push({ course, doc });
        }
      }
    }

    type QueueEntry = {
      id: string;
      courseId: Id<"courses">;
      term: string;
      definition: string;
      termExample?: string;
      definitionExample?: string;
      termLanguage?: string;
      definitionLanguage?: string;
      dueAt: number;
      isNew: boolean;
      setTitle: string;
      href: string;
      fsrsState: FsrsCardState | null;
    };

    const dueEntries: QueueEntry[] = [];
    for (const state of filteredDue) {
      const found = docLookup.get(state.cardId);
      if (!found) continue;
      const { course, doc } = found;
      dueEntries.push({
        id: doc._id,
        courseId: course._id,
        term: typeof doc.data.term === "string" ? doc.data.term : "",
        definition: typeof doc.data.definition === "string" ? doc.data.definition : "",
        termExample: typeof doc.data.termExample === "string" && doc.data.termExample ? doc.data.termExample : undefined,
        definitionExample: typeof doc.data.definitionExample === "string" && doc.data.definitionExample ? doc.data.definitionExample : undefined,
        termLanguage: typeof doc.data.termLanguage === "string" ? doc.data.termLanguage : undefined,
        definitionLanguage: typeof doc.data.definitionLanguage === "string" ? doc.data.definitionLanguage : undefined,
        dueAt: state.dueAt,
        isNew: false,
        setTitle: course.title,
        href: course.permalink,
        fsrsState: {
          dueAt: state.dueAt,
          stability: state.stability,
          difficulty: state.difficulty,
          scheduledDays: state.scheduledDays,
          learningSteps: state.learningSteps,
          reps: state.reps,
          lapses: state.lapses,
          state: state.state,
          lastReviewAt: state.lastReviewAt,
        },
      });
    }

    const newEntries: QueueEntry[] = newCandidates.slice(0, newLimit).map(({ course, doc }) => ({
      id: doc._id,
      courseId: course._id,
      term: typeof doc.data.term === "string" ? doc.data.term : "",
      definition: typeof doc.data.definition === "string" ? doc.data.definition : "",
      termExample: typeof doc.data.termExample === "string" && doc.data.termExample ? doc.data.termExample : undefined,
      definitionExample: typeof doc.data.definitionExample === "string" && doc.data.definitionExample ? doc.data.definitionExample : undefined,
      termLanguage: typeof doc.data.termLanguage === "string" ? doc.data.termLanguage : undefined,
      definitionLanguage: typeof doc.data.definitionLanguage === "string" ? doc.data.definitionLanguage : undefined,
      dueAt: now,
      isNew: true,
      setTitle: course.title,
      href: course.permalink,
      fsrsState: null,
    }));

    // Build a balanced Lesson: prioritize due cards, then fill remaining slots with new cards
    const selectedDue = dueEntries.slice(0, limit);
    const remainingSlots = Math.max(0, limit - selectedDue.length);
    const selectedNew = newEntries.slice(0, remainingSlots);

    // Interleave new cards gently among due cards (1 new every ~2 due)
    const cards: QueueEntry[] = [];
    let dIdx = 0;
    let nIdx = 0;
    while (dIdx < selectedDue.length || nIdx < selectedNew.length) {
      if (dIdx < selectedDue.length) cards.push(selectedDue[dIdx++]);
      if (dIdx < selectedDue.length) cards.push(selectedDue[dIdx++]);
      if (nIdx < selectedNew.length) cards.push(selectedNew[nIdx++]);
    }

    return {
      cards,
      totalDue: dueEntries.length,
      totalNew: newCandidates.length,
    };
  },
});

export const backfillCardStates = internalMutation({
  args: {},
  handler: async (ctx) => {
    const reviews = await ctx.db.query("reviews").collect();
    const grouped = new Map<
      string,
      {
        userId: Id<"users">;
        courseId: Id<"courses">;
        cardId: string;
        events: Array<{ grade: ReviewGrade; at: number }>;
      }
    >();

    for (const review of reviews) {
      const key = `${review.userId}:${review.cardId}`;
      const bucket = grouped.get(key);
      if (bucket) {
        bucket.courseId = review.courseId;
        bucket.events.push({ grade: review.grade, at: review._creationTime });
      } else {
        grouped.set(key, {
          userId: review.userId,
          courseId: review.courseId,
          cardId: review.cardId,
          events: [{ grade: review.grade, at: review._creationTime }],
        });
      }
    }

    let created = 0;
    for (const entry of grouped.values()) {
      const existing = await ctx.db
        .query("cardStates")
        .withIndex("byUserIdAndCardId", (q) =>
          q.eq("userId", entry.userId).eq("cardId", entry.cardId),
        )
        .first();
      if (existing) {
        continue;
      }

      const state = replayReviewsToFsrsState(entry.events);
      if (!state) {
        continue;
      }

      await ctx.db.insert("cardStates", {
        userId: entry.userId,
        courseId: entry.courseId,
        cardId: entry.cardId,
        dueAt: state.dueAt,
        stability: state.stability,
        difficulty: state.difficulty,
        scheduledDays: state.scheduledDays,
        learningSteps: state.learningSteps,
        reps: state.reps,
        lapses: state.lapses,
        state: state.state,
        lastReviewAt: state.lastReviewAt,
      });
      created += 1;
    }

    return { created, totalGroups: grouped.size };
  },
});
