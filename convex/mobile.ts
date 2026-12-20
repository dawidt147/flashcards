import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const AGAIN_MS = 10 * MINUTE;
const HARD_MS = 12 * HOUR;
const GOOD_MS = DAY;
const EASY_MS = 4 * DAY;
const MAX_MS = 180 * DAY;

const languageLabels: Record<string, string> = {
  english: "EN",
  polish: "PL",
};

const gradeValidator = v.union(
  v.literal("again"),
  v.literal("hard"),
  v.literal("good"),
  v.literal("easy"),
);

type ReviewGrade = "again" | "hard" | "good" | "easy";

async function requireUser(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Not authenticated");
  }

  const userId = identity.subject as Id<"users">;
  const user = await ctx.db.get("users", userId);
  if (!user) {
    throw new Error("User not found");
  }

  return user;
}

function nextInterval(previousMs: number | null, grade: ReviewGrade) {
  const learning = previousMs === null || previousMs <= AGAIN_MS;

  if (grade === "again") {
    return AGAIN_MS;
  }

  if (learning) {
    if (grade === "hard") return HARD_MS;
    if (grade === "good") return GOOD_MS;
    return EASY_MS;
  }

  if (grade === "hard") {
    return Math.min(Math.max(Math.round(previousMs * 1.2), HARD_MS), MAX_MS);
  }

  if (grade === "good") {
    return Math.min(Math.max(Math.round(previousMs * 2.5), GOOD_MS), MAX_MS);
  }

  return Math.min(Math.max(Math.round(previousMs * 3), EASY_MS), MAX_MS);
}

function computeDueCardIds(
  reviews: Array<{ cardId: string; grade: ReviewGrade; _creationTime: number }>,
  now: number,
) {
  const ordered = [...reviews].sort((a, b) => a._creationTime - b._creationTime);
  const state = new Map<string, { dueAt: number; intervalMs: number }>();

  for (const review of ordered) {
    const previous = state.get(review.cardId);
    const intervalMs = nextInterval(previous?.intervalMs ?? null, review.grade);
    state.set(review.cardId, {
      dueAt: review._creationTime + intervalMs,
      intervalMs,
    });
  }

  const due = new Map<string, number>();
  for (const [cardId, schedule] of state.entries()) {
    if (schedule.dueAt <= now) {
      due.set(cardId, schedule.dueAt);
    }
  }
  return due;
}

function sortCards<T extends { order?: number; id: string }>(cards: T[]) {
  return [...cards].sort((left, right) => {
    const a = left.order ?? Number.MAX_SAFE_INTEGER;
    const b = right.order ?? Number.MAX_SAFE_INTEGER;
    return a - b || left.id.localeCompare(right.id);
  });
}

export const getHome = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);

    const [metaRows, courses, folders, reviews] = await Promise.all([
      ctx.db
        .query("userMeta")
        .withIndex("byUserMeta", (q) => q.eq("userId", user._id))
        .collect(),
      ctx.db
        .query("courses")
        .withIndex("byAuthorId", (q) => q.eq("authorId", user._id))
        .collect(),
      ctx.db
        .query("taxonomies")
        .withIndex("byAuthorIdAndType", (q) =>
          q.eq("authorId", user._id).eq("type", "folder"),
        )
        .collect(),
      ctx.db
        .query("reviews")
        .withIndex("byUserId", (q) => q.eq("userId", user._id))
        .collect(),
    ]);

    const meta = new Map(metaRows.map((row) => [row.name, row.value]));
    const from = languageLabels[meta.get("nativeLanguage") ?? ""];
    const to = languageLabels[meta.get("learningLanguage") ?? ""];
    const languagePair = from && to ? `${from} → ${to}` : null;

    const folderById = new Map(folders.map((folder) => [folder._id, folder]));
    const dueByCard = computeDueCardIds(reviews, Date.now());
    const dueByFolderMap = new Map<string, number>();

    const sets = [];
    let totalDue = 0;

    for (const course of courses) {
      if (course.type !== "flashcards") {
        continue;
      }

      const [cards, links] = await Promise.all([
        ctx.db
          .query("flashcards")
          .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
          .collect(),
        ctx.db
          .query("taxonomyRelationships")
          .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
          .collect(),
      ]);

      const folderTitles = links
        .map((link) => folderById.get(link.taxonomyId)?.title)
        .filter((title): title is string => Boolean(title));
      const folderTitle = folderTitles[0] ?? null;

      let dueCount = 0;
      for (const card of cards) {
        const cardId = card.data.id ?? card._id;
        if (dueByCard.has(cardId)) {
          dueCount += 1;
        }
      }

      totalDue += dueCount;
      if (dueCount > 0) {
        const key = folderTitle ?? "No folder";
        dueByFolderMap.set(key, (dueByFolderMap.get(key) ?? 0) + dueCount);
      }

      sets.push({
        id: course._id,
        title: course.title,
        description: course.description,
        termCount: cards.length,
        dueCount,
        folderTitle,
        creationTime: course._creationTime,
      });
    }

    sets.sort((left, right) => right.creationTime - left.creationTime);

    const dueByFolder = [...dueByFolderMap.entries()]
      .map(([title, count]) => ({ title, count }))
      .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));

    return {
      name: meta.get("displayName") || user.userName,
      languagePair,
      dueCount: totalDue,
      dueByFolder,
      sets,
    };
  },
});

export const getLibrary = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);

    const [courses, folders, notes] = await Promise.all([
      ctx.db
        .query("courses")
        .withIndex("byAuthorId", (q) => q.eq("authorId", user._id))
        .collect(),
      ctx.db
        .query("taxonomies")
        .withIndex("byAuthorIdAndType", (q) =>
          q.eq("authorId", user._id).eq("type", "folder"),
        )
        .collect(),
      ctx.db
        .query("notes")
        .withIndex("byAuthorId", (q) => q.eq("authorId", user._id))
        .collect(),
    ]);

    const folderSlugById = new Map(folders.map((folder) => [folder._id, folder.slug]));
    const sets = [];

    for (const course of courses) {
      if (course.type !== "flashcards") {
        continue;
      }

      const [cards, links] = await Promise.all([
        ctx.db
          .query("flashcards")
          .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
          .collect(),
        ctx.db
          .query("taxonomyRelationships")
          .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
          .collect(),
      ]);

      const folderSlugs = links
        .map((link) => folderSlugById.get(link.taxonomyId))
        .filter((slug): slug is string => Boolean(slug));

      sets.push({
        id: course._id,
        title: course.title,
        description: course.description,
        termCount: cards.length,
        creationTime: course._creationTime,
        folderSlugs,
      });
    }

    sets.sort((left, right) => right.creationTime - left.creationTime);

    const noteSummaries = [];
    for (const note of notes) {
      const paragraphs = await ctx.db
        .query("noteParagraphs")
        .withIndex("byNoteId", (q) => q.eq("noteId", note._id))
        .collect();
      noteSummaries.push({
        id: note._id,
        slug: note.slug,
        title: note.title,
        primaryLanguage: note.primaryLanguage,
        secondaryLanguage: note.secondaryLanguage,
        paragraphCount: paragraphs.length,
        readAt: note.readAt ?? null,
      });
    }

    noteSummaries.sort((left, right) => left.title.localeCompare(right.title));

    return {
      folders: folders.map((folder) => ({
        slug: folder.slug,
        title: folder.title,
      })),
      sets,
      notes: noteSummaries,
    };
  },
});

export const getSetForStudy = query({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const course = await ctx.db.get("courses", args.courseId);

    if (!course || course.authorId !== user._id || course.type !== "flashcards") {
      return null;
    }

    const docs = await ctx.db
      .query("flashcards")
      .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
      .collect();

    const cards = sortCards(
      docs.map((doc) => ({
        id: doc.data.id ?? doc._id,
        courseId: course._id,
        term: doc.data.term,
        definition: doc.data.definition,
        termLanguage: doc.data.termLanguage,
        definitionLanguage: doc.data.definitionLanguage,
        order: doc.data.order,
      })),
    );

    return {
      title: course.title,
      courseId: course._id,
      cards,
    };
  },
});

export const getDueQueue = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const reviews = await ctx.db
      .query("reviews")
      .withIndex("byUserId", (q) => q.eq("userId", user._id))
      .collect();

    const dueByCard = computeDueCardIds(reviews, Date.now());
    if (dueByCard.size === 0) {
      return { cards: [] };
    }

    const courseIds = [
      ...new Set(
        reviews
          .filter((review) => dueByCard.has(review.cardId))
          .map((review) => review.courseId),
      ),
    ];

    const cards = [];

    for (const courseId of courseIds) {
      const course = await ctx.db.get("courses", courseId);
      if (!course || course.authorId !== user._id || course.type !== "flashcards") {
        continue;
      }

      const docs = await ctx.db
        .query("flashcards")
        .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
        .collect();

      for (const doc of docs) {
        const id = doc.data.id ?? doc._id;
        const dueAt = dueByCard.get(id);
        if (dueAt === undefined) {
          continue;
        }
        cards.push({
          id,
          courseId: course._id,
          term: doc.data.term,
          definition: doc.data.definition,
          termLanguage: doc.data.termLanguage,
          definitionLanguage: doc.data.definitionLanguage,
          dueAt,
        });
      }
    }

    cards.sort((left, right) => left.dueAt - right.dueAt || left.term.localeCompare(right.term));

    return { cards };
  },
});

export const recordMobileSession = mutation({
  args: {
    sessionId: v.string(),
    elapsedMs: v.number(),
    reviews: v.array(
      v.object({
        courseId: v.id("courses"),
        cardId: v.string(),
        term: v.string(),
        grade: gradeValidator,
      }),
    ),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);

    if (args.reviews.length === 0) {
      return false;
    }

    const ownedCourses = new Set<string>();
    for (const review of args.reviews) {
      if (ownedCourses.has(review.courseId)) {
        continue;
      }
      const course = await ctx.db.get("courses", review.courseId);
      if (!course || course.authorId !== user._id || course.type !== "flashcards") {
        return false;
      }
      ownedCourses.add(review.courseId);
    }

    const existing = await ctx.db
      .query("reviews")
      .withIndex("byUserIdAndSessionId", (q) =>
        q.eq("userId", user._id).eq("sessionId", args.sessionId),
      )
      .collect();
    const seen = new Set(existing.map((review) => review.cardId));

    let wrote = false;
    for (const review of args.reviews) {
      if (seen.has(review.cardId)) {
        continue;
      }
      await ctx.db.insert("reviews", {
        userId: user._id,
        courseId: review.courseId,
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
