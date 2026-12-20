import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { getNextKey } from "./counters";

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

    const [docs, reviews] = await Promise.all([
      ctx.db
        .query("flashcards")
        .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
        .collect(),
      ctx.db
        .query("reviews")
        .withIndex("byUserId", (q) => q.eq("userId", user._id))
        .collect(),
    ]);

    const dueByCard = computeDueCardIds(reviews, Date.now());

    const cards = sortCards(
      docs.map((doc) => ({
        id: doc.data.id ?? doc._id,
        courseId: course._id,
        term: doc.data.term,
        definition: doc.data.definition,
        termExample: doc.data.termExample,
        definitionExample: doc.data.definitionExample,
        termLanguage: doc.data.termLanguage,
        definitionLanguage: doc.data.definitionLanguage,
        order: doc.data.order,
      })),
    );

    const dueCount = cards.filter((card) => dueByCard.has(card.id)).length;

    return {
      title: course.title,
      description: course.description,
      courseId: course._id,
      dueCount,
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
          termExample: doc.data.termExample,
          definitionExample: doc.data.definitionExample,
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

export const getNoteBySlug = query({
  args: {
    slug: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const note = await ctx.db
      .query("notes")
      .withIndex("byAuthorIdAndSlug", (q) =>
        q.eq("authorId", user._id).eq("slug", args.slug),
      )
      .first();

    if (!note) {
      return null;
    }

    const paragraphs = await ctx.db
      .query("noteParagraphs")
      .withIndex("byNoteId", (q) => q.eq("noteId", note._id))
      .collect();

    paragraphs.sort((a, b) => a.order - b.order);

    return {
      id: note._id,
      slug: note.slug,
      title: note.title,
      titleSecondary: note.titleSecondary,
      primaryLanguage: note.primaryLanguage,
      secondaryLanguage: note.secondaryLanguage,
      readAt: note.readAt ?? null,
      paragraphs: paragraphs.map((p) => ({
        id: p._id,
        order: p.order,
        primary: p.primary,
        secondary: p.secondary,
      })),
    };
  },
});

export const markNoteRead = mutation({
  args: {
    noteId: v.id("notes"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const note = await ctx.db.get("notes", args.noteId);
    if (!note || note.authorId !== user._id) {
      return false;
    }

    const now = Date.now();
    await ctx.db.patch("notes", note._id, { readAt: now });
    return true;
  },
});

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function utcDayKey(ms: number) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export const getProgress = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const now = Date.now();

    const [reviews, courses] = await Promise.all([
      ctx.db
        .query("reviews")
        .withIndex("byUserId", (q) => q.eq("userId", user._id))
        .collect(),
      ctx.db
        .query("courses")
        .withIndex("byAuthorId", (q) => q.eq("authorId", user._id))
        .collect(),
    ]);

    const courseTitleById = new Map(courses.map((c) => [c._id, c.title]));
    const ordered = [...reviews].sort((a, b) => a._creationTime - b._creationTime);

    let passedCount = 0;
    const dayCounts = new Map<string, number>();
    const cardState = new Map<string, { dueAt: number; intervalMs: number }>();
    const missesByCard = new Map<
      string,
      { cardId: string; courseId: Id<"courses">; term: string; misses: number }
    >();
    const sessionsMap = new Map<
      string,
      {
        sessionId: string;
        courseId: Id<"courses">;
        reviewedAt: number;
        total: number;
        passed: number;
        elapsedMs: number;
      }
    >();

    for (const review of ordered) {
      const isPass = review.grade === "good" || review.grade === "easy";
      if (isPass) passedCount += 1;

      const dayKey = utcDayKey(review._creationTime);
      dayCounts.set(dayKey, (dayCounts.get(dayKey) ?? 0) + 1);

      const previous = cardState.get(review.cardId);
      const intervalMs = nextInterval(previous?.intervalMs ?? null, review.grade);
      cardState.set(review.cardId, {
        dueAt: review._creationTime + intervalMs,
        intervalMs,
      });

      if (!isPass) {
        const current = missesByCard.get(review.cardId);
        if (current) {
          current.misses += 1;
        } else {
          missesByCard.set(review.cardId, {
            cardId: review.cardId,
            courseId: review.courseId,
            term: review.term,
            misses: 1,
          });
        }
      }

      const existingSession = sessionsMap.get(review.sessionId);
      if (existingSession) {
        existingSession.total += 1;
        if (isPass) existingSession.passed += 1;
        existingSession.reviewedAt = Math.max(existingSession.reviewedAt, review._creationTime);
        existingSession.elapsedMs = Math.max(existingSession.elapsedMs, review.elapsedMs);
      } else {
        sessionsMap.set(review.sessionId, {
          sessionId: review.sessionId,
          courseId: review.courseId,
          reviewedAt: review._creationTime,
          total: 1,
          passed: isPass ? 1 : 0,
          elapsedMs: review.elapsedMs,
        });
      }
    }

    // Streak: consecutive UTC days with >= 1 review ending today or yesterday
    let streakDays = 0;
    const todayKey = utcDayKey(now);
    const yesterdayKey = utcDayKey(now - DAY);
    let cursorMs = dayCounts.has(todayKey)
      ? now
      : dayCounts.has(yesterdayKey)
        ? now - DAY
        : 0;

    while (cursorMs > 0 && dayCounts.has(utcDayKey(cursorMs))) {
      streakDays += 1;
      cursorMs -= DAY;
    }

    const last7Days = Array.from({ length: 7 }, (_, idx) => {
      const dayMs = now - (6 - idx) * DAY;
      const key = utcDayKey(dayMs);
      const label = DAY_LABELS[new Date(dayMs).getUTCDay()];
      return {
        key,
        label,
        count: dayCounts.get(key) ?? 0,
        isToday: idx === 6,
      };
    });

    let dueCount = 0;
    let masteredCount = 0;
    let learningCount = 0;
    for (const schedule of cardState.values()) {
      if (schedule.dueAt <= now) {
        dueCount += 1;
      } else if (schedule.intervalMs >= EASY_MS) {
        masteredCount += 1;
      } else {
        learningCount += 1;
      }
    }

    const troubleTerms = [...missesByCard.values()]
      .filter((item) => courseTitleById.has(item.courseId))
      .sort((a, b) => b.misses - a.misses || a.term.localeCompare(b.term))
      .slice(0, 6)
      .map((item) => ({
        ...item,
        setTitle: courseTitleById.get(item.courseId) ?? "Set",
      }));

    const recentSessions = [...sessionsMap.values()]
      .sort((a, b) => b.reviewedAt - a.reviewedAt)
      .slice(0, 8)
      .map((session) => ({
        ...session,
        setTitle: courseTitleById.get(session.courseId) ?? "Deleted set",
        hasSet: courseTitleById.has(session.courseId),
      }));

    return {
      totalReviews: reviews.length,
      sessionCount: sessionsMap.size,
      accuracy: reviews.length > 0 ? Math.round((passedCount / reviews.length) * 100) : null,
      streakDays,
      dueCount,
      masteredCount,
      learningCount,
      last7Days,
      troubleTerms,
      recentSessions,
    };
  },
});

const mobileLanguageValidator = v.union(v.literal("english"), v.literal("polish"));

function slugifyTitle(title: string) {
  const slug = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return slug || "set";
}

export const saveMobileSet = mutation({
  args: {
    courseId: v.optional(v.id("courses")),
    title: v.string(),
    description: v.string(),
    termLanguage: mobileLanguageValidator,
    definitionLanguage: mobileLanguageValidator,
    folderSlug: v.optional(v.union(v.string(), v.null())),
    cards: v.array(
      v.object({
        id: v.optional(v.string()),
        term: v.string(),
        definition: v.string(),
        termExample: v.optional(v.string()),
        definitionExample: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const title = args.title.trim();
    const description = args.description.trim();

    if (!title) {
      throw new Error("Title is required.");
    }

    const cleanCards = args.cards
      .map((card) => ({
        id: card.id?.trim() || crypto.randomUUID(),
        term: card.term.trim(),
        definition: card.definition.trim(),
        termExample: card.termExample?.trim() || undefined,
        definitionExample: card.definitionExample?.trim() || undefined,
      }))
      .filter((card) => card.term.length > 0 && card.definition.length > 0);

    if (cleanCards.length === 0) {
      throw new Error("Add at least one card with both a term and definition.");
    }

    const slug = slugifyTitle(title);
    let courseId: Id<"courses">;

    if (args.courseId) {
      const existing = await ctx.db.get("courses", args.courseId);
      if (!existing || existing.authorId !== user._id || existing.type !== "flashcards") {
        throw new Error("Set not found.");
      }

      courseId = existing._id;
      await ctx.db.patch("courses", courseId, {
        title,
        description,
        slug,
        permalink: `/dashboard/flashcards/${existing.key}/${slug}`,
      });

      const oldCards = await ctx.db
        .query("flashcards")
        .withIndex("byCourseId", (q) => q.eq("courseId", courseId))
        .collect();
      for (const old of oldCards) {
        await ctx.db.delete("flashcards", old._id);
      }
    } else {
      const key = await getNextKey(ctx, "courses");
      courseId = await ctx.db.insert("courses", {
        key,
        authorId: user._id,
        type: "flashcards",
        slug,
        permalink: `/dashboard/flashcards/${key}/${slug}`,
        visibility: "private",
        title,
        description,
      });
    }

    for (let index = 0; index < cleanCards.length; index += 1) {
      const card = cleanCards[index];
      await ctx.db.insert("flashcards", {
        courseId,
        data: {
          id: card.id,
          term: card.term,
          definition: card.definition,
          ...(card.termExample ? { termExample: card.termExample } : {}),
          ...(card.definitionExample ? { definitionExample: card.definitionExample } : {}),
          termLanguage: args.termLanguage,
          definitionLanguage: args.definitionLanguage,
          order: index,
        },
      });
    }

    if (args.folderSlug !== undefined) {
      const existingLinks = await ctx.db
        .query("taxonomyRelationships")
        .withIndex("byCourseId", (q) => q.eq("courseId", courseId))
        .collect();
      for (const link of existingLinks) {
        await ctx.db.delete("taxonomyRelationships", link._id);
      }

      if (args.folderSlug) {
        const folders = await ctx.db
          .query("taxonomies")
          .withIndex("byAuthorIdAndType", (q) =>
            q.eq("authorId", user._id).eq("type", "folder"),
          )
          .collect();
        const match = folders.find((f) => f.slug === args.folderSlug);
        if (match) {
          await ctx.db.insert("taxonomyRelationships", {
            courseId,
            taxonomyId: match._id,
          });
        }
      }
    }

    return { courseId };
  },
});

export const deleteMobileSet = mutation({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const course = await ctx.db.get("courses", args.courseId);
    if (!course || course.authorId !== user._id || course.type !== "flashcards") {
      return false;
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

    for (const card of cards) {
      await ctx.db.delete("flashcards", card._id);
    }
    for (const link of links) {
      await ctx.db.delete("taxonomyRelationships", link._id);
    }
    await ctx.db.delete("courses", course._id);
    return true;
  },
});

export const deleteMobileFolder = mutation({
  args: {
    slug: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const folders = await ctx.db
      .query("taxonomies")
      .withIndex("byAuthorIdAndType", (q) =>
        q.eq("authorId", user._id).eq("type", "folder"),
      )
      .collect();

    const folder = folders.find((item) => item.slug === args.slug);
    if (!folder) {
      return false;
    }

    const links = await ctx.db
      .query("taxonomyRelationships")
      .withIndex("byTaxonomyId", (q) => q.eq("taxonomyId", folder._id))
      .collect();

    for (const link of links) {
      await ctx.db.delete("taxonomyRelationships", link._id);
    }

    await ctx.db.delete("taxonomies", folder._id);
    return true;
  },
});

export const deleteMobileNote = mutation({
  args: {
    noteId: v.id("notes"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const note = await ctx.db.get("notes", args.noteId);
    if (!note || note.authorId !== user._id) {
      return false;
    }

    const paragraphs = await ctx.db
      .query("noteParagraphs")
      .withIndex("byNoteId", (q) => q.eq("noteId", note._id))
      .collect();

    for (const paragraph of paragraphs) {
      await ctx.db.delete("noteParagraphs", paragraph._id);
    }

    await ctx.db.delete("notes", note._id);
    return true;
  },
});
