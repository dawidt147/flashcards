import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { getNextKey } from "./counters";
import { previewFsrsIntervals } from "./fsrs";
import { upsertCardState } from "./reviews";
import {
  computeDueCardIds,
  computeProgress,
  languageLabels,
  sortCards,
} from "./reviewSchedule";

const gradeValidator = v.union(
  v.literal("again"),
  v.literal("hard"),
  v.literal("good"),
  v.literal("easy"),
);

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
        if (dueByCard.has(card._id) || (card.data.id && dueByCard.has(card.data.id))) {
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
      avatarUrl: meta.get("avatarUrl") ?? null,
      avatarSource: meta.get("avatarSource") ?? "initials",
      hasGoogleAvatar: Boolean(meta.get("googleAvatarUrl")),
      nativeLanguage: (meta.get("nativeLanguage") as "english" | "polish" | undefined) ?? "english",
      learningLanguage: (meta.get("learningLanguage") as "english" | "polish" | undefined) ?? "polish",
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
        folderSlug: note.folderId ? (folderSlugById.get(note.folderId) ?? null) : null,
        readAt: note.readAt ?? null,
      });
    }

    noteSummaries.sort((left, right) => left.title.localeCompare(right.title));

    return {
      folders: folders.map((folder) => ({
        id: folder._id,
        slug: folder.slug,
        title: folder.title,
        color: folder.color ?? null,
        parentId: folder.parentId ?? null,
        parentSlug: folder.parentId ? (folderSlugById.get(folder.parentId) ?? null) : null,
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

    const [docs, reviews, cardStates] = await Promise.all([
      ctx.db
        .query("flashcards")
        .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
        .collect(),
      ctx.db
        .query("reviews")
        .withIndex("byUserId", (q) => q.eq("userId", user._id))
        .collect(),
      ctx.db
        .query("cardStates")
        .withIndex("byUserIdAndCourseId", (q) =>
          q.eq("userId", user._id).eq("courseId", course._id),
        )
        .collect(),
    ]);

    const now = Date.now();
    const dueByCard = computeDueCardIds(reviews, now);
    const stateByCardId = new Map(cardStates.map((state) => [state.cardId, state]));

    const stripHtml = (value: string) =>
      value
        .replace(/<br\s*\/?>/gi, " ")
        .replace(/<\/(p|div|li|h3)>/gi, " ")
        .replace(/<[^>]*>/g, "")
        .replace(/&nbsp;/gi, " ")
        .replace(/\s+/g, " ")
        .trim();

    const cards = sortCards(
      docs.map((doc) => {
        const id = doc.data.id ?? doc._id;
        return {
          id,
          courseId: course._id,
          term: stripHtml(doc.data.term),
          definition: stripHtml(doc.data.definition),
          termExample: doc.data.termExample,
          definitionExample: doc.data.definitionExample,
          termLanguage: doc.data.termLanguage,
          definitionLanguage: doc.data.definitionLanguage,
          imageUrl: doc.data.imageUrl,
          imageAlt: doc.data.imageAlt,
          imageCredit: doc.data.imageCredit,
          intervalPreviews: previewFsrsIntervals(stateByCardId.get(id) ?? null, now),
          order: doc.data.order,
        };
      }),
    );

    const dueCount = cards.filter((card) => dueByCard.has(card.id)).length;

    return {
      title: course.title,
      description: stripHtml(course.description),
      tags: course.tags ?? [],
      coverPreset: course.coverPreset,
      coverImageUrl: course.coverImageUrl,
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

    const now = Date.now();
    const dueByCard = computeDueCardIds(reviews, now);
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

    const stripHtml = (value: string) =>
      value
        .replace(/<br\s*\/?>/gi, " ")
        .replace(/<\/(p|div|li|h3)>/gi, " ")
        .replace(/<[^>]*>/g, "")
        .replace(/&nbsp;/gi, " ")
        .replace(/\s+/g, " ")
        .trim();

    const cards = [];

    for (const courseId of courseIds) {
      const course = await ctx.db.get("courses", courseId);
      if (!course || course.authorId !== user._id || course.type !== "flashcards") {
        continue;
      }

      const [docs, cardStates] = await Promise.all([
        ctx.db
          .query("flashcards")
          .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
          .collect(),
        ctx.db
          .query("cardStates")
          .withIndex("byUserIdAndCourseId", (q) =>
            q.eq("userId", user._id).eq("courseId", course._id),
          )
          .collect(),
      ]);
      const stateByCardId = new Map(cardStates.map((state) => [state.cardId, state]));

      for (const doc of docs) {
        const id = doc.data.id ?? doc._id;
        const dueAt = dueByCard.get(id);
        if (dueAt === undefined) {
          continue;
        }
        cards.push({
          id,
          courseId: course._id,
          term: stripHtml(doc.data.term),
          definition: stripHtml(doc.data.definition),
          termExample: doc.data.termExample,
          definitionExample: doc.data.definitionExample,
          termLanguage: doc.data.termLanguage,
          definitionLanguage: doc.data.definitionLanguage,
          imageUrl: doc.data.imageUrl,
          imageAlt: doc.data.imageAlt,
          imageCredit: doc.data.imageCredit,
          intervalPreviews: previewFsrsIntervals(stateByCardId.get(id) ?? null, now),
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
    const now = Date.now();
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
      await upsertCardState(ctx, {
        userId: user._id,
        courseId: review.courseId,
        cardId: review.cardId,
        grade: review.grade,
        now,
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

    let folderSlug: string | null = null;
    if (note.folderId) {
      const folder = await ctx.db.get("taxonomies", note.folderId);
      if (folder && folder.authorId === user._id) {
        folderSlug = folder.slug;
      }
    }

    return {
      id: note._id,
      slug: note.slug,
      title: note.title,
      titleSecondary: note.titleSecondary,
      primaryLanguage: note.primaryLanguage,
      secondaryLanguage: note.secondaryLanguage,
      folderSlug,
      tags: note.tags ?? [],
      readAt: note.readAt ?? null,
      paragraphs: paragraphs.map((p) => ({
        id: p._id,
        order: p.order,
        type: p.type ?? ("paragraph" as const),
        primary: p.primary,
        secondary: p.secondary,
        language: p.language,
        imageUrl: p.imageUrl,
        imageStorageId: p.imageStorageId,
        imageCredit: p.imageCredit,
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
    return computeProgress(reviews, courseTitleById, now);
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
    tags: v.optional(v.array(v.string())),
    coverPreset: v.optional(v.string()),
    cards: v.array(
      v.object({
        id: v.optional(v.string()),
        term: v.string(),
        definition: v.string(),
        termExample: v.optional(v.string()),
        definitionExample: v.optional(v.string()),
        imageUrl: v.optional(v.string()),
        imageAlt: v.optional(v.string()),
        imageCredit: v.optional(v.string()),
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

    const cleanTags = args.tags
      ? [
          ...new Set(
            args.tags
              .map((tag) => tag.trim().replace(/^#/, "").toLowerCase())
              .filter(Boolean),
          ),
        ].slice(0, 10)
      : undefined;

    const cleanCoverPreset =
      args.coverPreset !== undefined
        ? args.coverPreset.trim() && args.coverPreset !== "none"
          ? args.coverPreset.trim()
          : undefined
        : undefined;

    const cleanCards = args.cards
      .map((card) => ({
        id: card.id?.trim() || crypto.randomUUID(),
        term: card.term.trim(),
        definition: card.definition.trim(),
        termExample: card.termExample?.trim() || undefined,
        definitionExample: card.definitionExample?.trim() || undefined,
        imageUrl: card.imageUrl?.trim() || undefined,
        imageAlt: card.imageAlt?.trim() || undefined,
        imageCredit: card.imageCredit?.trim() || undefined,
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
        ...(cleanTags !== undefined ? { tags: cleanTags } : {}),
        ...(args.coverPreset !== undefined ? { coverPreset: cleanCoverPreset } : {}),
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
        ...(cleanTags && cleanTags.length > 0 ? { tags: cleanTags } : {}),
        ...(cleanCoverPreset ? { coverPreset: cleanCoverPreset } : {}),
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
          ...(card.imageUrl ? { imageUrl: card.imageUrl } : {}),
          ...(card.imageAlt ? { imageAlt: card.imageAlt } : {}),
          ...(card.imageCredit ? { imageCredit: card.imageCredit } : {}),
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

    const children = await ctx.db
      .query("taxonomies")
      .withIndex("byAuthorIdAndParentId", (q) =>
        q.eq("authorId", user._id).eq("parentId", folder._id),
      )
      .collect();

    for (const child of children) {
      await ctx.db.patch("taxonomies", child._id, {
        parentId: folder.parentId,
      });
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

export const createMobileFolder = mutation({
  args: {
    title: v.string(),
    parentSlug: v.optional(v.string()),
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
    const user = await requireUser(ctx);
    const title = args.title.trim();
    if (!title) {
      throw new Error("Folder name is required.");
    }

    const folders = await ctx.db
      .query("taxonomies")
      .withIndex("byAuthorIdAndType", (q) =>
        q.eq("authorId", user._id).eq("type", "folder"),
      )
      .collect();

    const bySlug = new Map(folders.map((f) => [f.slug, f]));
    const byId = new Map(folders.map((f) => [f._id, f]));

    let parentId: Id<"taxonomies"> | undefined;
    if (args.parentSlug) {
      const parent = bySlug.get(args.parentSlug);
      if (!parent) {
        throw new Error("Parent folder not found.");
      }
      // Enforce max depth 5
      let depth = 2;
      let cursor = parent.parentId;
      while (cursor) {
        depth += 1;
        if (depth > 5) {
          throw new Error("Folders can be nested at most 5 levels deep.");
        }
        cursor = byId.get(cursor)?.parentId;
      }
      parentId = parent._id;
    }

    const baseSlug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "folder";
    let slug = baseSlug;
    let suffix = 2;
    while (bySlug.has(slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const id =     await ctx.db.insert("taxonomies", {
      authorId: user._id,
      type: "folder",
      slug,
      title,
      description: "",
      ...(parentId ? { parentId } : {}),
      ...(args.color ? { color: args.color } : {}),
    });

    return { id, slug, title };
  },
});

export const saveMobileLanguages = mutation({
  args: {
    nativeLanguage: v.union(v.literal("english"), v.literal("polish")),
    learningLanguage: v.union(v.literal("english"), v.literal("polish")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    if (args.nativeLanguage === args.learningLanguage) {
      return { ok: false };
    }

    for (const [name, value] of [
      ["nativeLanguage", args.nativeLanguage],
      ["learningLanguage", args.learningLanguage],
    ] as const) {
      const existing = await ctx.db
        .query("userMeta")
        .withIndex("byUserMeta", (q) => q.eq("userId", user._id).eq("name", name))
        .first();
      if (existing) {
        await ctx.db.patch("userMeta", existing._id, { value });
      } else {
        await ctx.db.insert("userMeta", { userId: user._id, name, value });
      }
    }

    return { ok: true };
  },
});

export const saveMobileReminderSettings = mutation({
  args: {
    enabled: v.boolean(),
    reminderHour: v.number(),
    timezone: v.string(),
    streakSaver: v.boolean(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const hour = Math.max(0, Math.min(23, Math.floor(args.reminderHour)));
    const timezone = args.timezone.trim() || "UTC";
    const now = Date.now();

    const existing = await ctx.db
      .query("reminderSettings")
      .withIndex("byUserId", (q) => q.eq("userId", user._id))
      .first();

    if (existing) {
      await ctx.db.patch("reminderSettings", existing._id, {
        enabled: args.enabled,
        reminderHour: hour,
        timezone,
        streakSaver: args.streakSaver,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("reminderSettings", {
        userId: user._id,
        enabled: args.enabled,
        reminderHour: hour,
        timezone,
        streakSaver: args.streakSaver,
        updatedAt: now,
      });
    }

    return { ok: true };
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

export const resetMobileAvatar = mutation({
  args: {
    mode: v.union(v.literal("google"), v.literal("initials")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);

    const getMeta = async (name: string) =>
      await ctx.db
        .query("userMeta")
        .withIndex("byUserMeta", (q) => q.eq("userId", user._id).eq("name", name))
        .first();

    const setMeta = async (name: string, value: string) => {
      const existing = await getMeta(name);
      if (existing) {
        await ctx.db.patch("userMeta", existing._id, { value });
      } else {
        await ctx.db.insert("userMeta", { userId: user._id, name, value });
      }
    };

    const deleteMeta = async (name: string) => {
      const existing = await getMeta(name);
      if (existing) {
        await ctx.db.delete("userMeta", existing._id);
      }
    };

    const storageRow = await getMeta("avatarStorageId");
    if (storageRow?.value) {
      try {
        await ctx.storage.delete(storageRow.value as Id<"_storage">);
      } catch {
        // Ignore already deleted storage object
      }
      await deleteMeta("avatarStorageId");
    }

    if (args.mode === "google") {
      const googleRow = await getMeta("googleAvatarUrl");
      if (googleRow?.value) {
        await setMeta("avatarUrl", googleRow.value);
        await setMeta("avatarSource", "google");
        return { url: googleRow.value, source: "google" };
      }
    }

    await deleteMeta("avatarUrl");
    await setMeta("avatarSource", "initials");
    return { url: null, source: "initials" };
  },
});

export const saveMobileNote = mutation({
  args: {
    noteId: v.optional(v.id("notes")),
    title: v.string(),
    titleSecondary: v.string(),
    primaryLanguage: v.union(v.literal("english"), v.literal("polish")),
    secondaryLanguage: v.union(v.literal("english"), v.literal("polish")),
    folderSlug: v.optional(v.union(v.string(), v.null())),
    tags: v.optional(v.array(v.string())),
    paragraphs: v.array(
      v.object({
        type: v.optional(
          v.union(
            v.literal("heading"),
            v.literal("paragraph"),
            v.literal("quote"),
            v.literal("code"),
            v.literal("image"),
          ),
        ),
        primary: v.string(),
        secondary: v.string(),
        language: v.optional(v.string()),
        imageUrl: v.optional(v.string()),
        imageStorageId: v.optional(v.id("_storage")),
        imageCredit: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const title = args.title.trim();
    if (!title || args.primaryLanguage === args.secondaryLanguage) {
      throw new Error("A title and two different languages are required.");
    }

    let resolvedFolderId: Id<"taxonomies"> | undefined = undefined;
    if (args.folderSlug !== undefined) {
      if (args.folderSlug === null || !args.folderSlug.trim()) {
        resolvedFolderId = undefined;
      } else {
        const folders = await ctx.db
          .query("taxonomies")
          .withIndex("byAuthorIdAndType", (q) =>
            q.eq("authorId", user._id).eq("type", "folder"),
          )
          .collect();
        const folder = folders.find((f) => f.slug === args.folderSlug!.trim());
        resolvedFolderId = folder?._id;
      }
    }

    const cleanedTags = args.tags
      ? Array.from(
          new Set(
            args.tags
              .map((tag) => tag.trim().replace(/^#/, "").replace(/\s+/g, "-").toLowerCase().slice(0, 32))
              .filter(Boolean),
          ),
        ).slice(0, 10)
      : undefined;

    const cleanedParagraphs = args.paragraphs
      .map((p) => {
        const type = p.type ?? "paragraph";
        const primary = type === "code" ? p.primary.replace(/\s+$/, "") : p.primary.trim();
        const secondary = type === "code" ? "" : p.secondary.trim();
        const language = p.language?.trim() || undefined;
        const imageUrl = p.imageUrl?.trim() || undefined;
        const imageStorageId = p.imageStorageId;
        const imageCredit = p.imageCredit?.trim() || undefined;
        return {
          type,
          primary,
          secondary,
          ...(language ? { language } : {}),
          ...(imageUrl ? { imageUrl } : {}),
          ...(imageStorageId ? { imageStorageId } : {}),
          ...(imageCredit ? { imageCredit } : {}),
        };
      })
      .filter((p) => p.primary.length > 0 || p.secondary.length > 0 || Boolean(p.imageUrl));

    if (args.noteId) {
      const existing = await ctx.db.get("notes", args.noteId);
      if (!existing || existing.authorId !== user._id) {
        throw new Error("Note not found.");
      }

      await ctx.db.patch("notes", args.noteId, {
        title,
        titleSecondary: args.titleSecondary.trim(),
        primaryLanguage: args.primaryLanguage,
        secondaryLanguage: args.secondaryLanguage,
        ...(args.folderSlug !== undefined ? { folderId: resolvedFolderId } : {}),
        ...(cleanedTags !== undefined ? { tags: cleanedTags } : {}),
        updatedAt: Date.now(),
      });

      const oldParagraphs = await ctx.db
        .query("noteParagraphs")
        .withIndex("byNoteId", (q) => q.eq("noteId", args.noteId!))
        .collect();
      for (const p of oldParagraphs) {
        await ctx.db.delete("noteParagraphs", p._id);
      }

      for (const [order, p] of cleanedParagraphs.entries()) {
        await ctx.db.insert("noteParagraphs", {
          noteId: args.noteId,
          order,
          type: p.type,
          primary: p.primary,
          secondary: p.secondary,
          ...(p.language ? { language: p.language } : {}),
          ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}),
          ...(p.imageStorageId ? { imageStorageId: p.imageStorageId } : {}),
          ...(p.imageCredit ? { imageCredit: p.imageCredit } : {}),
        });
      }

      return { noteId: args.noteId, slug: existing.slug };
    }

    const baseSlug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "note";
    let slug = baseSlug;
    let suffix = 2;
    while (suffix < 50) {
      const clash = await ctx.db
        .query("notes")
        .withIndex("byAuthorIdAndSlug", (q) => q.eq("authorId", user._id).eq("slug", slug))
        .unique();
      if (!clash) break;
      slug = `${baseSlug}-${suffix++}`;
    }

    const noteId = await ctx.db.insert("notes", {
      authorId: user._id,
      slug,
      title,
      titleSecondary: args.titleSecondary.trim(),
      primaryLanguage: args.primaryLanguage,
      secondaryLanguage: args.secondaryLanguage,
      ...(resolvedFolderId ? { folderId: resolvedFolderId } : {}),
      ...(cleanedTags && cleanedTags.length > 0 ? { tags: cleanedTags } : {}),
      updatedAt: Date.now(),
    });

    for (const [order, p] of cleanedParagraphs.entries()) {
      await ctx.db.insert("noteParagraphs", {
        noteId,
        order,
        type: p.type,
        primary: p.primary,
        secondary: p.secondary,
        ...(p.language ? { language: p.language } : {}),
        ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}),
        ...(p.imageStorageId ? { imageStorageId: p.imageStorageId } : {}),
        ...(p.imageCredit ? { imageCredit: p.imageCredit } : {}),
      });
    }

    return { noteId, slug };
  },
});

export const getMobileSearchCorpus = query({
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
    const flashcardCourses = courses.filter((course) => course.type === "flashcards");

    const sets = await Promise.all(
      flashcardCourses.map(async (course) => {
        const [cardDocs, links] = await Promise.all([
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

        const cards = cardDocs
          .map((doc, index) => ({
            id: doc._id,
            term: typeof doc.data.term === "string" ? doc.data.term : "",
            definition: typeof doc.data.definition === "string" ? doc.data.definition : "",
            order: typeof doc.data.order === "number" ? doc.data.order : index,
            created: doc._creationTime,
          }))
          .sort((a, b) => a.order - b.order || a.created - b.created)
          .map(({ id, term, definition }) => ({ id, term, definition }));

        return {
          id: course._id,
          title: course.title,
          description: course.description,
          termCount: cards.length,
          folderSlugs,
          cards,
        };
      }),
    );

    const noteItems = await Promise.all(
      notes.map(async (note) => {
        const paragraphs = await ctx.db
          .query("noteParagraphs")
          .withIndex("byNoteId", (q) => q.eq("noteId", note._id))
          .collect();
        paragraphs.sort((a, b) => a.order - b.order);
        const text = paragraphs
          .map((p) => `${p.primary} ${p.secondary}`)
          .join(" ")
          .slice(0, 1200);
        return {
          id: note._id,
          slug: note.slug,
          title: note.title,
          titleSecondary: note.titleSecondary,
          primaryLanguage: note.primaryLanguage,
          secondaryLanguage: note.secondaryLanguage,
          preview: paragraphs[0]?.primary ?? "",
          searchBody: text,
        };
      }),
    );

    return {
      folders: folders.map((folder) => ({
        id: folder._id,
        slug: folder.slug,
        title: folder.title,
        parentSlug: folder.parentId ? (folderSlugById.get(folder.parentId) ?? null) : null,
      })),
      sets,
      notes: noteItems,
    };
  },
});
