import { vMcpUser, type McpUser } from "@convex-dev/mcp";
import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { getNextKey } from "./counters";
import {
  computeDueCardIds,
  computeProgress,
  languageLabels,
  sortCards,
} from "./reviewSchedule";

const LIST_LIMIT = 100;
const SEARCH_DEFAULT = 20;
const SEARCH_MAX = 50;
const MAX_CARDS = 80;
const MAX_PARAGRAPHS = 80;
const DUE_LIMIT = 50;

const languageName = v.union(v.literal("english"), v.literal("polish"));
const folderColor = v.union(
  v.literal("mint"),
  v.literal("cyan"),
  v.literal("violet"),
  v.literal("amber"),
  v.literal("rose"),
);
const mcpUser = vMcpUser(v.id("users"));

function cleanTagsInput(tags?: string[]) {
  if (!tags) return undefined;
  return [
    ...new Set(
      tags
        .map((tag) => tag.trim().replace(/^#/, "").toLowerCase())
        .filter(Boolean),
    ),
  ].slice(0, 10);
}

function cleanCoverPresetInput(preset?: string | null) {
  if (preset === undefined) return undefined;
  if (preset === null) return undefined;
  const trimmed = preset.trim();
  if (!trimmed || trimmed === "none") return undefined;
  return trimmed;
}

const cardInput = v.object({
  id: v.optional(v.string()),
  term: v.string(),
  definition: v.string(),
  termExample: v.optional(v.string()),
  definitionExample: v.optional(v.string()),
});

const noteBlockType = v.union(
  v.literal("heading"),
  v.literal("paragraph"),
  v.literal("quote"),
  v.literal("code"),
  v.literal("image"),
);

const paragraphInput = v.object({
  type: v.optional(noteBlockType),
  primary: v.string(),
  secondary: v.optional(v.string()),
  language: v.optional(v.string()),
  imageUrl: v.optional(v.string()),
  imageCredit: v.optional(v.string()),
});

const paragraphResult = v.object({
  type: noteBlockType,
  primary: v.string(),
  secondary: v.string(),
  language: v.optional(v.string()),
  imageUrl: v.optional(v.string()),
  imageCredit: v.optional(v.string()),
});

type Language = "english" | "polish";

function requireScope(user: McpUser<Id<"users">>, scope: string) {
  if (!user.scopes.includes(scope)) {
    throw new ConvexError("This connection does not have permission for that action.");
  }
}

function slugifyTitle(title: string) {
  const slug = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return slug || "item";
}

function clampLimit(limit: number | undefined, fallback: number, max: number) {
  if (limit === undefined || !Number.isFinite(limit)) {
    return fallback;
  }
  return Math.min(Math.max(Math.floor(limit), 1), max);
}

function includesQuery(haystack: string, query: string) {
  return haystack.toLowerCase().includes(query);
}

async function requireOwnedUser(ctx: QueryCtx | MutationCtx, userId: Id<"users">) {
  const user = await ctx.db.get("users", userId);
  if (!user) {
    throw new ConvexError("Not authenticated.");
  }
  return user;
}

async function ownedSet(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
  setId: string,
) {
  const courseId = ctx.db.normalizeId("courses", setId);
  if (!courseId) {
    throw new ConvexError("No set with that id. Call list_library or search_library to find set ids.");
  }
  const course = await ctx.db.get("courses", courseId);
  if (!course || course.authorId !== userId || course.type !== "flashcards") {
    throw new ConvexError("No set with that id. Call list_library or search_library to find set ids.");
  }
  return course;
}

async function ownedNote(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
  noteId: string,
) {
  const id = ctx.db.normalizeId("notes", noteId);
  if (!id) {
    throw new ConvexError("No note with that id. Call list_library or search_library to find note ids.");
  }
  const note = await ctx.db.get("notes", id);
  if (!note || note.authorId !== userId) {
    throw new ConvexError("No note with that id. Call list_library or search_library to find note ids.");
  }
  return note;
}

async function ownedFolder(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
  folderId: string,
) {
  const id = ctx.db.normalizeId("taxonomies", folderId);
  if (!id) {
    throw new ConvexError(
      "No folder with that id. Call list_library to find folder ids.",
    );
  }
  const folder = await ctx.db.get("taxonomies", id);
  if (!folder || folder.authorId !== userId || folder.type !== "folder") {
    throw new ConvexError(
      "No folder with that id. Call list_library to find folder ids.",
    );
  }
  return folder;
}

async function userFolders(ctx: QueryCtx | MutationCtx, userId: Id<"users">) {
  return await ctx.db
    .query("taxonomies")
    .withIndex("byAuthorIdAndType", (q) => q.eq("authorId", userId).eq("type", "folder"))
    .take(LIST_LIMIT);
}

async function folderBySlug(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
  slug: string,
) {
  const folders = await userFolders(ctx, userId);
  return folders.find((folder) => folder.slug === slug) ?? null;
}

async function resolveParentFolder(
  ctx: MutationCtx,
  userId: Id<"users">,
  parentSlug: string | null,
  selfId?: Id<"taxonomies">,
): Promise<{ id: Id<"taxonomies">; slug: string } | null> {
  if (!parentSlug) {
    return null;
  }
  const parent = await folderBySlug(ctx, userId, parentSlug);
  if (!parent) {
    throw new ConvexError(
      `No folder with slug "${parentSlug}". Call list_library to see folders.`,
    );
  }
  let depth = 1;
  let cursor: Id<"taxonomies"> | undefined = parent._id;
  const seen = new Set<string>(selfId ? [selfId] : []);
  while (cursor) {
    if (seen.has(cursor)) {
      throw new ConvexError("A folder cannot be placed inside itself or its subfolder.");
    }
    seen.add(cursor);
    const node: Doc<"taxonomies"> | null = await ctx.db.get("taxonomies", cursor);
    if (!node || node.authorId !== userId || node.type !== "folder") {
      throw new ConvexError("Parent folder not found.");
    }
    depth += 1;
    if (depth > 5) {
      throw new ConvexError("Folders can be nested at most 5 levels deep.");
    }
    cursor = node.parentId;
  }
  return { id: parent._id, slug: parent.slug };
}

async function setFolderSlug(
  ctx: QueryCtx | MutationCtx,
  courseId: Id<"courses">,
  folders: Array<Doc<"taxonomies">>,
) {
  const links = await ctx.db
    .query("taxonomyRelationships")
    .withIndex("byCourseId", (q) => q.eq("courseId", courseId))
    .take(20);
  const folderById = new Map(folders.map((folder) => [folder._id, folder]));
  for (const link of links) {
    const folder = folderById.get(link.taxonomyId);
    if (folder) {
      return folder.slug;
    }
  }
  return null;
}

async function loadCards(ctx: QueryCtx | MutationCtx, courseId: Id<"courses">) {
  const docs = await ctx.db
    .query("flashcards")
    .withIndex("byCourseId", (q) => q.eq("courseId", courseId))
    .take(MAX_CARDS + 20);

  return sortCards(
    docs.map((doc) => ({
      id: doc.data.id ?? doc._id,
      term: doc.data.term,
      definition: doc.data.definition,
      termExample: doc.data.termExample ?? null,
      definitionExample: doc.data.definitionExample ?? null,
      termLanguage: doc.data.termLanguage,
      definitionLanguage: doc.data.definitionLanguage,
      order: doc.data.order ?? null,
    })),
  );
}

async function replaceSetCards(
  ctx: MutationCtx,
  course: Doc<"courses">,
  cards: Array<{
    id?: string;
    term: string;
    definition: string;
    termExample?: string;
    definitionExample?: string;
  }>,
  termLanguage: Language,
  definitionLanguage: Language,
) {
  const existing = await ctx.db
    .query("flashcards")
    .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
    .take(MAX_CARDS + 20);

  const unused = new Map(
    existing.map((doc) => [doc.data.id ?? doc._id, doc] as const),
  );

  const cleanCards = cards
    .map((card) => ({
      id: card.id?.trim() || undefined,
      term: card.term.trim(),
      definition: card.definition.trim(),
      termExample: card.termExample?.trim() || undefined,
      definitionExample: card.definitionExample?.trim() || undefined,
    }))
    .filter((card) => card.term.length > 0 && card.definition.length > 0)
    .slice(0, MAX_CARDS);

  if (cleanCards.length === 0) {
    throw new ConvexError("Add at least one card with both a term and a definition.");
  }

  const resolved = cleanCards.map((card) => {
    if (card.id && unused.has(card.id)) {
      unused.delete(card.id);
      return { ...card, id: card.id };
    }
    return card;
  });

  for (const card of resolved) {
    if (card.id) {
      continue;
    }
    const match = [...unused.values()].find(
      (doc) => doc.data.term.trim().toLowerCase() === card.term.toLowerCase(),
    );
    if (match) {
      const existingId = match.data.id ?? match._id;
      unused.delete(existingId);
      card.id = existingId;
    } else {
      card.id = crypto.randomUUID();
    }
  }

  for (const old of existing) {
    await ctx.db.delete("flashcards", old._id);
  }

  for (const [index, card] of resolved.entries()) {
    await ctx.db.insert("flashcards", {
      courseId: course._id,
      data: {
        id: card.id,
        term: card.term,
        definition: card.definition,
        ...(card.termExample ? { termExample: card.termExample } : {}),
        ...(card.definitionExample ? { definitionExample: card.definitionExample } : {}),
        termLanguage,
        definitionLanguage,
        order: index,
      },
    });
  }
}

async function assignFolder(
  ctx: MutationCtx,
  userId: Id<"users">,
  courseId: Id<"courses">,
  folderSlug: string | null,
) {
  const existingLinks = await ctx.db
    .query("taxonomyRelationships")
    .withIndex("byCourseId", (q) => q.eq("courseId", courseId))
    .take(20);
  for (const link of existingLinks) {
    await ctx.db.delete("taxonomyRelationships", link._id);
  }

  if (!folderSlug) {
    return null;
  }

  const folder = await folderBySlug(ctx, userId, folderSlug);
  if (!folder) {
    throw new ConvexError(
      `No folder with slug "${folderSlug}". Call list_library to see folders.`,
    );
  }

  await ctx.db.insert("taxonomyRelationships", {
    courseId,
    taxonomyId: folder._id,
  });
  return folder.slug;
}

async function uniqueFolderSlug(
  ctx: MutationCtx,
  userId: Id<"users">,
  base: string,
) {
  const folders = await userFolders(ctx, userId);
  const taken = new Set(folders.map((folder) => folder.slug));
  let slug = base || "folder";
  let suffix = 2;
  while (taken.has(slug) && suffix < 50) {
    slug = `${base || "folder"}-${suffix}`;
    suffix += 1;
  }
  return taken.has(slug) ? `${base || "folder"}-${Date.now()}` : slug;
}

async function uniqueNoteSlug(
  ctx: MutationCtx,
  userId: Id<"users">,
  base: string,
) {
  let slug = base || "untitled";
  let suffix = 2;
  while (suffix < 50) {
    const existing = await ctx.db
      .query("notes")
      .withIndex("byAuthorIdAndSlug", (q) => q.eq("authorId", userId).eq("slug", slug))
      .unique();
    if (!existing) {
      return slug;
    }
    slug = `${base || "untitled"}-${suffix}`;
    suffix += 1;
  }
  return `${base || "untitled"}-${Date.now()}`;
}

async function defaultLanguages(ctx: QueryCtx | MutationCtx, userId: Id<"users">) {
  const [native, learning] = await Promise.all([
    ctx.db
      .query("userMeta")
      .withIndex("byUserMeta", (q) => q.eq("userId", userId).eq("name", "nativeLanguage"))
      .first(),
    ctx.db
      .query("userMeta")
      .withIndex("byUserMeta", (q) => q.eq("userId", userId).eq("name", "learningLanguage"))
      .first(),
  ]);

  const termLanguage: Language =
    learning?.value === "english" || learning?.value === "polish"
      ? learning.value
      : "polish";
  const definitionLanguage: Language =
    native?.value === "english" || native?.value === "polish" ? native.value : "english";

  if (termLanguage === definitionLanguage) {
    return { termLanguage: "polish" as const, definitionLanguage: "english" as const };
  }
  return { termLanguage, definitionLanguage };
}

async function serializeSet(
  ctx: QueryCtx | MutationCtx,
  course: Doc<"courses">,
  folders: Array<Doc<"taxonomies">>,
) {
  const cards = await loadCards(ctx, course._id);
  return {
    id: course._id,
    key: course.key,
    title: course.title,
    description: course.description,
    slug: course.slug,
    permalink: course.permalink,
    tags: course.tags ?? [],
    coverPreset: course.coverPreset ?? null,
    folderSlug: await setFolderSlug(ctx, course._id, folders),
    termLanguage: cards[0]?.termLanguage ?? null,
    definitionLanguage: cards[0]?.definitionLanguage ?? null,
    cards,
  };
}

export const getProfile = internalQuery({
  args: { user: mcpUser },
  returns: v.object({
    displayName: v.string(),
    nativeLanguage: v.union(languageName, v.null()),
    learningLanguage: v.union(languageName, v.null()),
    languagePair: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "library:read");
    const user = await requireOwnedUser(ctx, args.user.userId);
    const metaRows = await ctx.db
      .query("userMeta")
      .withIndex("byUserMeta", (q) => q.eq("userId", user._id))
      .take(40);
    const meta = new Map(metaRows.map((row) => [row.name, row.value]));
    const native = meta.get("nativeLanguage");
    const learning = meta.get("learningLanguage");
    const nativeLanguage: Language | null =
      native === "english" || native === "polish" ? native : null;
    const learningLanguage: Language | null =
      learning === "english" || learning === "polish" ? learning : null;
    const from = languageLabels[nativeLanguage ?? ""];
    const to = languageLabels[learningLanguage ?? ""];

    return {
      displayName: meta.get("displayName") || user.userName,
      nativeLanguage,
      learningLanguage,
      languagePair: from && to ? `${from} → ${to}` : null,
    };
  },
});

export const listLibrary = internalQuery({
  args: { user: mcpUser },
  returns: v.object({
    folders: v.array(
      v.object({
        id: v.string(),
        slug: v.string(),
        title: v.string(),
        description: v.string(),
        parentSlug: v.union(v.string(), v.null()),
        color: v.union(folderColor, v.null()),
      }),
    ),
    sets: v.array(
      v.object({
        id: v.string(),
        title: v.string(),
        description: v.string(),
        termCount: v.number(),
        folderSlug: v.union(v.string(), v.null()),
      }),
    ),
    notes: v.array(
      v.object({
        id: v.string(),
        slug: v.string(),
        title: v.string(),
        paragraphCount: v.number(),
        folderSlug: v.union(v.string(), v.null()),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "library:read");
    const userId = args.user.userId;
    await requireOwnedUser(ctx, userId);

    const [courses, folders, notes] = await Promise.all([
      ctx.db
        .query("courses")
        .withIndex("byAuthorId", (q) => q.eq("authorId", userId))
        .take(LIST_LIMIT),
      userFolders(ctx, userId),
      ctx.db
        .query("notes")
        .withIndex("byAuthorId", (q) => q.eq("authorId", userId))
        .take(LIST_LIMIT),
    ]);

    const sets = [];
    for (const course of courses) {
      if (course.type !== "flashcards") continue;
      const cards = await ctx.db
        .query("flashcards")
        .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
        .take(MAX_CARDS + 20);
      sets.push({
        id: course._id,
        title: course.title,
        description: course.description,
        termCount: cards.length,
        folderSlug: await setFolderSlug(ctx, course._id, folders),
      });
    }

    const folderSlugById = new Map(folders.map((folder) => [folder._id, folder.slug]));
    const noteSummaries = [];
    for (const note of notes) {
      const paragraphs = await ctx.db
        .query("noteParagraphs")
        .withIndex("byNoteId", (q) => q.eq("noteId", note._id))
        .take(MAX_PARAGRAPHS);
      noteSummaries.push({
        id: note._id,
        slug: note.slug,
        title: note.title,
        paragraphCount: paragraphs.length,
        folderSlug: note.folderId ? (folderSlugById.get(note.folderId) ?? null) : null,
      });
    }

    return {
      folders: folders.map((folder) => ({
        id: folder._id,
        slug: folder.slug,
        title: folder.title,
        description: folder.description,
        parentSlug: folder.parentId ? (folderSlugById.get(folder.parentId) ?? null) : null,
        color: folder.color ?? null,
      })),
      sets,
      notes: noteSummaries,
    };
  },
});

export const getFolder = internalQuery({
  args: { user: mcpUser, folderId: v.string() },
  returns: v.object({
    id: v.string(),
    slug: v.string(),
    title: v.string(),
    description: v.string(),
    parentSlug: v.union(v.string(), v.null()),
    sets: v.array(
      v.object({
        id: v.string(),
        title: v.string(),
        termCount: v.number(),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "library:read");
    const folder = await ownedFolder(ctx, args.user.userId, args.folderId);
    const parent = folder.parentId ? await ctx.db.get("taxonomies", folder.parentId) : null;
    const links = await ctx.db
      .query("taxonomyRelationships")
      .withIndex("byTaxonomyId", (q) => q.eq("taxonomyId", folder._id))
      .take(LIST_LIMIT);

    const sets = [];
    for (const link of links) {
      const course = await ctx.db.get("courses", link.courseId);
      if (!course || course.authorId !== args.user.userId || course.type !== "flashcards") {
        continue;
      }
      const cards = await ctx.db
        .query("flashcards")
        .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
        .take(MAX_CARDS + 20);
      sets.push({
        id: course._id,
        title: course.title,
        termCount: cards.length,
      });
    }

    return {
      id: folder._id,
      slug: folder.slug,
      title: folder.title,
      description: folder.description,
      parentSlug: parent?.slug ?? null,
      sets,
    };
  },
});

export const getSet = internalQuery({
  args: { user: mcpUser, setId: v.string() },
  returns: v.object({
    id: v.string(),
    key: v.number(),
    title: v.string(),
    description: v.string(),
    slug: v.string(),
    permalink: v.string(),
    tags: v.array(v.string()),
    coverPreset: v.union(v.string(), v.null()),
    folderSlug: v.union(v.string(), v.null()),
    termLanguage: v.union(languageName, v.null()),
    definitionLanguage: v.union(languageName, v.null()),
    cards: v.array(
      v.object({
        id: v.string(),
        term: v.string(),
        definition: v.string(),
        termExample: v.union(v.string(), v.null()),
        definitionExample: v.union(v.string(), v.null()),
        termLanguage: languageName,
        definitionLanguage: languageName,
        order: v.union(v.number(), v.null()),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "library:read");
    const course = await ownedSet(ctx, args.user.userId, args.setId);
    const folders = await userFolders(ctx, args.user.userId);
    return await serializeSet(ctx, course, folders);
  },
});

export const getNote = internalQuery({
  args: { user: mcpUser, noteId: v.string() },
  returns: v.object({
    id: v.string(),
    slug: v.string(),
    title: v.string(),
    titleSecondary: v.string(),
    primaryLanguage: languageName,
    secondaryLanguage: languageName,
    folderSlug: v.union(v.string(), v.null()),
    tags: v.array(v.string()),
    paragraphs: v.array(paragraphResult),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "library:read");
    const note = await ownedNote(ctx, args.user.userId, args.noteId);
    const paragraphs = await ctx.db
      .query("noteParagraphs")
      .withIndex("byNoteId", (q) => q.eq("noteId", note._id))
      .take(MAX_PARAGRAPHS);
    paragraphs.sort((left, right) => left.order - right.order);
    const folder = note.folderId ? await ctx.db.get("taxonomies", note.folderId) : null;

    return {
      id: note._id,
      slug: note.slug,
      title: note.title,
      titleSecondary: note.titleSecondary,
      primaryLanguage: note.primaryLanguage,
      secondaryLanguage: note.secondaryLanguage,
      folderSlug: folder?.slug ?? null,
      tags: note.tags ?? [],
      paragraphs: paragraphs.map((paragraph) => ({
        type: paragraph.type ?? "paragraph",
        primary: paragraph.primary,
        secondary: paragraph.secondary,
        ...(paragraph.language ? { language: paragraph.language } : {}),
        ...(paragraph.imageUrl ? { imageUrl: paragraph.imageUrl } : {}),
        ...(paragraph.imageCredit ? { imageCredit: paragraph.imageCredit } : {}),
      })),
    };
  },
});

export const searchLibrary = internalQuery({
  args: {
    user: mcpUser,
    query: v.string(),
    limit: v.optional(v.number()),
  },
  returns: v.object({
    results: v.array(
      v.object({
        kind: v.union(v.literal("set"), v.literal("note"), v.literal("folder"), v.literal("card")),
        id: v.string(),
        title: v.string(),
        snippet: v.string(),
        setId: v.optional(v.string()),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "library:read");
    const query = args.query.trim().toLowerCase();
    if (!query) {
      throw new ConvexError("Provide a search query.");
    }
    const limit = clampLimit(args.limit, SEARCH_DEFAULT, SEARCH_MAX);
    const userId = args.user.userId;
    await requireOwnedUser(ctx, userId);

    const [courses, folders, notes] = await Promise.all([
      ctx.db
        .query("courses")
        .withIndex("byAuthorId", (q) => q.eq("authorId", userId))
        .take(LIST_LIMIT),
      userFolders(ctx, userId),
      ctx.db
        .query("notes")
        .withIndex("byAuthorId", (q) => q.eq("authorId", userId))
        .take(LIST_LIMIT),
    ]);

    const results: Array<{
      kind: "set" | "note" | "folder" | "card";
      id: string;
      title: string;
      snippet: string;
      setId?: string;
    }> = [];

    for (const folder of folders) {
      if (results.length >= limit) break;
      if (includesQuery(`${folder.title} ${folder.description} ${folder.slug}`, query)) {
        results.push({
          kind: "folder",
          id: folder._id,
          title: folder.title,
          snippet: folder.description || folder.slug,
        });
      }
    }

    for (const course of courses) {
      if (results.length >= limit) break;
      if (course.type !== "flashcards") continue;
      if (includesQuery(`${course.title} ${course.description}`, query)) {
        results.push({
          kind: "set",
          id: course._id,
          title: course.title,
          snippet: course.description || course.title,
        });
      }

      const cards = await ctx.db
        .query("flashcards")
        .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
        .take(MAX_CARDS + 20);
      for (const card of cards) {
        if (results.length >= limit) break;
        const text = `${card.data.term} ${card.data.definition} ${card.data.termExample ?? ""} ${card.data.definitionExample ?? ""}`;
        if (includesQuery(text, query)) {
          results.push({
            kind: "card",
            id: card.data.id ?? card._id,
            title: card.data.term,
            snippet: card.data.definition,
            setId: course._id,
          });
        }
      }
    }

    for (const note of notes) {
      if (results.length >= limit) break;
      const paragraphs = await ctx.db
        .query("noteParagraphs")
        .withIndex("byNoteId", (q) => q.eq("noteId", note._id))
        .take(MAX_PARAGRAPHS);
      const body = paragraphs.map((paragraph) => `${paragraph.primary} ${paragraph.secondary}`).join(" ");
      if (includesQuery(`${note.title} ${note.titleSecondary} ${body}`, query)) {
        results.push({
          kind: "note",
          id: note._id,
          title: note.title,
          snippet: paragraphs[0]?.primary || note.titleSecondary || note.title,
        });
      }
    }

    return { results: results.slice(0, limit) };
  },
});

export const getProgress = internalQuery({
  args: { user: mcpUser },
  returns: v.object({
    totalReviews: v.number(),
    sessionCount: v.number(),
    accuracy: v.union(v.number(), v.null()),
    streakDays: v.number(),
    dueCount: v.number(),
    masteredCount: v.number(),
    learningCount: v.number(),
    last7Days: v.array(
      v.object({
        key: v.string(),
        label: v.string(),
        count: v.number(),
        isToday: v.boolean(),
      }),
    ),
    troubleTerms: v.array(
      v.object({
        cardId: v.string(),
        courseId: v.string(),
        term: v.string(),
        misses: v.number(),
        setTitle: v.string(),
      }),
    ),
    recentSessions: v.array(
      v.object({
        sessionId: v.string(),
        courseId: v.string(),
        reviewedAt: v.number(),
        total: v.number(),
        passed: v.number(),
        elapsedMs: v.number(),
        setTitle: v.string(),
        hasSet: v.boolean(),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "analytics:read");
    const userId = args.user.userId;
    await requireOwnedUser(ctx, userId);

    const [reviews, courses] = await Promise.all([
      ctx.db
        .query("reviews")
        .withIndex("byUserId", (q) => q.eq("userId", userId))
        .take(2000),
      ctx.db
        .query("courses")
        .withIndex("byAuthorId", (q) => q.eq("authorId", userId))
        .take(LIST_LIMIT),
    ]);

    return computeProgress(
      reviews,
      new Map(courses.map((course) => [course._id, course.title])),
      Date.now(),
    );
  },
});

export const getDueQueue = internalQuery({
  args: { user: mcpUser, limit: v.optional(v.number()) },
  returns: v.object({
    cards: v.array(
      v.object({
        id: v.string(),
        setId: v.string(),
        setTitle: v.string(),
        term: v.string(),
        definition: v.string(),
        dueAt: v.number(),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "analytics:read");
    const userId = args.user.userId;
    await requireOwnedUser(ctx, userId);
    const limit = clampLimit(args.limit, DUE_LIMIT, DUE_LIMIT);

    const reviews = await ctx.db
      .query("reviews")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .take(2000);
    const dueByCard = computeDueCardIds(reviews, Date.now());
    if (dueByCard.size === 0) {
      return { cards: [] };
    }

    const courses = await ctx.db
      .query("courses")
      .withIndex("byAuthorId", (q) => q.eq("authorId", userId))
      .take(LIST_LIMIT);

    const cards = [];
    for (const course of courses) {
      if (course.type !== "flashcards") continue;
      const docs = await ctx.db
        .query("flashcards")
        .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
        .take(MAX_CARDS + 20);
      for (const doc of docs) {
        const id = doc.data.id ?? doc._id;
        const dueAt = dueByCard.get(id);
        if (dueAt === undefined) continue;
        cards.push({
          id,
          setId: course._id,
          setTitle: course.title,
          term: doc.data.term,
          definition: doc.data.definition,
          dueAt,
        });
      }
    }

    cards.sort((left, right) => left.dueAt - right.dueAt || left.term.localeCompare(right.term));
    return { cards: cards.slice(0, limit) };
  },
});

export const getSetReviewStats = internalQuery({
  args: { user: mcpUser, setId: v.string() },
  returns: v.object({
    setId: v.string(),
    title: v.string(),
    totalReviews: v.number(),
    accuracy: v.union(v.number(), v.null()),
    dueCount: v.number(),
    gradeCounts: v.object({
      again: v.number(),
      hard: v.number(),
      good: v.number(),
      easy: v.number(),
    }),
    troubleTerms: v.array(
      v.object({
        cardId: v.string(),
        term: v.string(),
        misses: v.number(),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "analytics:read");
    const course = await ownedSet(ctx, args.user.userId, args.setId);
    const reviews = await ctx.db
      .query("reviews")
      .withIndex("byUserId", (q) => q.eq("userId", args.user.userId))
      .take(2000);
    const setReviews = reviews.filter((review) => review.courseId === course._id);
    const cards = await loadCards(ctx, course._id);
    const dueByCard = computeDueCardIds(setReviews, Date.now());

    const gradeCounts = { again: 0, hard: 0, good: 0, easy: 0 };
    let passed = 0;
    const misses = new Map<string, { cardId: string; term: string; misses: number }>();
    for (const review of setReviews) {
      gradeCounts[review.grade] += 1;
      if (review.grade === "good" || review.grade === "easy") {
        passed += 1;
      } else {
        const current = misses.get(review.cardId);
        if (current) current.misses += 1;
        else misses.set(review.cardId, { cardId: review.cardId, term: review.term, misses: 1 });
      }
    }

    return {
      setId: course._id,
      title: course.title,
      totalReviews: setReviews.length,
      accuracy: setReviews.length > 0 ? Math.round((passed / setReviews.length) * 100) : null,
      dueCount: cards.filter((card) => dueByCard.has(card.id)).length,
      gradeCounts,
      troubleTerms: [...misses.values()]
        .sort((a, b) => b.misses - a.misses || a.term.localeCompare(b.term))
        .slice(0, 8),
    };
  },
});

export const createFolder = internalMutation({
  args: {
    user: mcpUser,
    title: v.string(),
    description: v.optional(v.string()),
    parentSlug: v.optional(v.union(v.string(), v.null())),
    color: v.optional(v.union(folderColor, v.null())),
  },
  returns: v.object({
    id: v.string(),
    slug: v.string(),
    title: v.string(),
    description: v.string(),
    parentSlug: v.union(v.string(), v.null()),
    color: v.union(folderColor, v.null()),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "library:write");
    await requireOwnedUser(ctx, args.user.userId);
    const title = args.title.trim();
    if (!title) {
      throw new ConvexError("Folder title is required.");
    }
    const parent =
      args.parentSlug !== undefined
        ? await resolveParentFolder(ctx, args.user.userId, args.parentSlug)
        : null;
    const slug = await uniqueFolderSlug(ctx, args.user.userId, slugifyTitle(title));
    const description = args.description?.trim() ?? "";
    const color = args.color ?? undefined;
    const id = await ctx.db.insert("taxonomies", {
      authorId: args.user.userId,
      type: "folder",
      slug,
      title,
      description,
      ...(parent ? { parentId: parent.id } : {}),
      ...(color ? { color } : {}),
    });
    return { id, slug, title, description, parentSlug: parent?.slug ?? null, color: color ?? null };
  },
});

export const updateFolder = internalMutation({
  args: {
    user: mcpUser,
    folderId: v.string(),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    parentSlug: v.optional(v.union(v.string(), v.null())),
    color: v.optional(v.union(folderColor, v.null())),
  },
  returns: v.object({
    id: v.string(),
    slug: v.string(),
    title: v.string(),
    description: v.string(),
    parentSlug: v.union(v.string(), v.null()),
    color: v.union(folderColor, v.null()),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "library:write");
    const folder = await ownedFolder(ctx, args.user.userId, args.folderId);
    const title = args.title !== undefined ? args.title.trim() : folder.title;
    if (!title) {
      throw new ConvexError("Folder title is required.");
    }
    const description =
      args.description !== undefined ? args.description.trim() : folder.description;

    let nextParentId = folder.parentId;
    let resolvedParentSlug: string | null = null;
    if (args.parentSlug !== undefined) {
      const parent = await resolveParentFolder(
        ctx,
        args.user.userId,
        args.parentSlug,
        folder._id,
      );
      nextParentId = parent?.id;
      resolvedParentSlug = parent?.slug ?? null;
    } else if (folder.parentId) {
      const currentParent = await ctx.db.get("taxonomies", folder.parentId);
      resolvedParentSlug = currentParent?.slug ?? null;
    }

    const nextColor =
      args.color !== undefined ? (args.color ?? undefined) : folder.color;

    await ctx.db.patch("taxonomies", folder._id, {
      title,
      description,
      parentId: nextParentId,
      color: nextColor,
    });
    return {
      id: folder._id,
      slug: folder.slug,
      title,
      description,
      parentSlug: resolvedParentSlug,
      color: nextColor ?? null,
    };
  },
});

export const createSet = internalMutation({
  args: {
    user: mcpUser,
    title: v.string(),
    description: v.optional(v.string()),
    termLanguage: v.optional(languageName),
    definitionLanguage: v.optional(languageName),
    folderSlug: v.optional(v.union(v.string(), v.null())),
    tags: v.optional(v.array(v.string())),
    coverPreset: v.optional(v.union(v.string(), v.null())),
    cards: v.array(cardInput),
  },
  returns: v.object({
    id: v.string(),
    key: v.number(),
    title: v.string(),
    description: v.string(),
    slug: v.string(),
    permalink: v.string(),
    tags: v.array(v.string()),
    coverPreset: v.union(v.string(), v.null()),
    folderSlug: v.union(v.string(), v.null()),
    termLanguage: v.union(languageName, v.null()),
    definitionLanguage: v.union(languageName, v.null()),
    cards: v.array(
      v.object({
        id: v.string(),
        term: v.string(),
        definition: v.string(),
        termExample: v.union(v.string(), v.null()),
        definitionExample: v.union(v.string(), v.null()),
        termLanguage: languageName,
        definitionLanguage: languageName,
        order: v.union(v.number(), v.null()),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "library:write");
    await requireOwnedUser(ctx, args.user.userId);
    const title = args.title.trim();
    if (!title) {
      throw new ConvexError("Set title is required.");
    }

    const defaults = await defaultLanguages(ctx, args.user.userId);
    const termLanguage = args.termLanguage ?? defaults.termLanguage;
    const definitionLanguage = args.definitionLanguage ?? defaults.definitionLanguage;
    if (termLanguage === definitionLanguage) {
      throw new ConvexError("Choose two different languages for the set.");
    }

    const slug = slugifyTitle(title);
    const key = await getNextKey(ctx, "courses");
    const description = args.description?.trim() ?? "";
    const tags = cleanTagsInput(args.tags);
    const coverPreset = cleanCoverPresetInput(args.coverPreset);
    const courseId = await ctx.db.insert("courses", {
      key,
      authorId: args.user.userId,
      type: "flashcards",
      slug,
      permalink: `/dashboard/flashcards/${key}/${slug}`,
      visibility: "private",
      title,
      description,
      ...(tags && tags.length > 0 ? { tags } : {}),
      ...(coverPreset ? { coverPreset } : {}),
    });
    const course = await ctx.db.get("courses", courseId);
    if (!course) {
      throw new ConvexError("Could not create the set.");
    }

    await replaceSetCards(ctx, course, args.cards, termLanguage, definitionLanguage);
    if (args.folderSlug !== undefined) {
      await assignFolder(ctx, args.user.userId, courseId, args.folderSlug);
    }

    const folders = await userFolders(ctx, args.user.userId);
    return await serializeSet(ctx, course, folders);
  },
});

export const updateSet = internalMutation({
  args: {
    user: mcpUser,
    setId: v.string(),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    termLanguage: v.optional(languageName),
    definitionLanguage: v.optional(languageName),
    folderSlug: v.optional(v.union(v.string(), v.null())),
    tags: v.optional(v.array(v.string())),
    coverPreset: v.optional(v.union(v.string(), v.null())),
    cards: v.optional(v.array(cardInput)),
  },
  returns: v.object({
    id: v.string(),
    key: v.number(),
    title: v.string(),
    description: v.string(),
    slug: v.string(),
    permalink: v.string(),
    tags: v.array(v.string()),
    coverPreset: v.union(v.string(), v.null()),
    folderSlug: v.union(v.string(), v.null()),
    termLanguage: v.union(languageName, v.null()),
    definitionLanguage: v.union(languageName, v.null()),
    cards: v.array(
      v.object({
        id: v.string(),
        term: v.string(),
        definition: v.string(),
        termExample: v.union(v.string(), v.null()),
        definitionExample: v.union(v.string(), v.null()),
        termLanguage: languageName,
        definitionLanguage: languageName,
        order: v.union(v.number(), v.null()),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "library:write");
    const course = await ownedSet(ctx, args.user.userId, args.setId);
    const existingCards = await loadCards(ctx, course._id);
    const title = args.title !== undefined ? args.title.trim() : course.title;
    if (!title) {
      throw new ConvexError("Set title is required.");
    }
    const description =
      args.description !== undefined ? args.description.trim() : course.description;
    const termLanguage =
      args.termLanguage ?? existingCards[0]?.termLanguage ?? (await defaultLanguages(ctx, args.user.userId)).termLanguage;
    const definitionLanguage =
      args.definitionLanguage ??
      existingCards[0]?.definitionLanguage ??
      (await defaultLanguages(ctx, args.user.userId)).definitionLanguage;
    if (termLanguage === definitionLanguage) {
      throw new ConvexError("Choose two different languages for the set.");
    }

    const slug = slugifyTitle(title);
    const tags = cleanTagsInput(args.tags);
    const coverPreset = cleanCoverPresetInput(args.coverPreset);
    await ctx.db.patch("courses", course._id, {
      title,
      description,
      slug,
      permalink: `/dashboard/flashcards/${course.key}/${slug}`,
      ...(tags !== undefined ? { tags } : {}),
      ...(args.coverPreset !== undefined ? { coverPreset } : {}),
    });

    if (args.cards !== undefined || existingCards.length > 0) {
      const nextCards =
        args.cards ??
        existingCards.map((card) => ({
          id: card.id,
          term: card.term,
          definition: card.definition,
          termExample: card.termExample ?? undefined,
          definitionExample: card.definitionExample ?? undefined,
        }));
      await replaceSetCards(ctx, course, nextCards, termLanguage, definitionLanguage);
    }

    if (args.folderSlug !== undefined) {
      await assignFolder(ctx, args.user.userId, course._id, args.folderSlug);
    }

    const updated = await ctx.db.get("courses", course._id);
    if (!updated) {
      throw new ConvexError("No set with that id. Call list_library or search_library to find set ids.");
    }
    const folders = await userFolders(ctx, args.user.userId);
    return await serializeSet(ctx, updated, folders);
  },
});

export const moveSetToFolder = internalMutation({
  args: {
    user: mcpUser,
    setId: v.string(),
    folderSlug: v.union(v.string(), v.null()),
  },
  returns: v.object({
    setId: v.string(),
    title: v.string(),
    folderSlug: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "library:write");
    const course = await ownedSet(ctx, args.user.userId, args.setId);
    const folderSlug = await assignFolder(
      ctx,
      args.user.userId,
      course._id,
      args.folderSlug,
    );
    return { setId: course._id, title: course.title, folderSlug };
  },
});

export const createNote = internalMutation({
  args: {
    user: mcpUser,
    title: v.string(),
    titleSecondary: v.optional(v.string()),
    primaryLanguage: v.optional(languageName),
    secondaryLanguage: v.optional(languageName),
    folderSlug: v.optional(v.union(v.string(), v.null())),
    tags: v.optional(v.array(v.string())),
    paragraphs: v.array(paragraphInput),
  },
  returns: v.object({
    id: v.string(),
    slug: v.string(),
    title: v.string(),
    titleSecondary: v.string(),
    primaryLanguage: languageName,
    secondaryLanguage: languageName,
    folderSlug: v.union(v.string(), v.null()),
    tags: v.array(v.string()),
    paragraphs: v.array(paragraphResult),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "library:write");
    await requireOwnedUser(ctx, args.user.userId);
    const title = args.title.trim();
    if (!title) {
      throw new ConvexError("Note title is required.");
    }
    const defaults = await defaultLanguages(ctx, args.user.userId);
    const primaryLanguage = args.primaryLanguage ?? defaults.definitionLanguage;
    const secondaryLanguage = args.secondaryLanguage ?? defaults.termLanguage;
    if (primaryLanguage === secondaryLanguage) {
      throw new ConvexError("Choose two different languages for the note.");
    }

    let folderId: Id<"taxonomies"> | undefined;
    let resolvedFolderSlug: string | null = null;
    if (args.folderSlug) {
      const folder = await folderBySlug(ctx, args.user.userId, args.folderSlug);
      if (!folder) {
        throw new ConvexError(
          `No folder with slug "${args.folderSlug}". Call list_library to see folders.`,
        );
      }
      folderId = folder._id;
      resolvedFolderSlug = folder.slug;
    }

    const tags = cleanTagsInput(args.tags) ?? [];

    const paragraphs = args.paragraphs
      .map((paragraph) => {
        const type = paragraph.type ?? "paragraph";
        const primary =
          type === "code" ? paragraph.primary.replace(/\s+$/, "") : paragraph.primary.trim();
        const secondary =
          type === "code" || type === "image" ? "" : (paragraph.secondary ?? "").trim();
        const language = type === "code" ? paragraph.language?.trim() || "plaintext" : undefined;
        const imageUrl = type === "image" ? paragraph.imageUrl?.trim() || undefined : undefined;
        const imageCredit = type === "image" ? paragraph.imageCredit?.trim() || undefined : undefined;
        return {
          type,
          primary,
          secondary,
          ...(language ? { language } : {}),
          ...(imageUrl ? { imageUrl } : {}),
          ...(imageCredit ? { imageCredit } : {}),
        };
      })
      .filter((paragraph) => paragraph.primary || paragraph.secondary || paragraph.imageUrl)
      .slice(0, MAX_PARAGRAPHS);

    const slug = await uniqueNoteSlug(ctx, args.user.userId, slugifyTitle(title));
    const titleSecondary = args.titleSecondary?.trim() ?? "";
    const noteId = await ctx.db.insert("notes", {
      authorId: args.user.userId,
      slug,
      title,
      titleSecondary,
      primaryLanguage,
      secondaryLanguage,
      ...(folderId ? { folderId } : {}),
      ...(tags.length > 0 ? { tags } : {}),
      updatedAt: Date.now(),
    });

    for (const [order, paragraph] of paragraphs.entries()) {
      await ctx.db.insert("noteParagraphs", {
        noteId,
        order,
        type: paragraph.type,
        primary: paragraph.primary,
        secondary: paragraph.secondary,
        ...(paragraph.language ? { language: paragraph.language } : {}),
        ...(paragraph.imageUrl ? { imageUrl: paragraph.imageUrl } : {}),
        ...(paragraph.imageCredit ? { imageCredit: paragraph.imageCredit } : {}),
      });
    }

    return {
      id: noteId,
      slug,
      title,
      titleSecondary,
      primaryLanguage,
      secondaryLanguage,
      folderSlug: resolvedFolderSlug,
      tags,
      paragraphs,
    };
  },
});

export const updateNote = internalMutation({
  args: {
    user: mcpUser,
    noteId: v.string(),
    title: v.optional(v.string()),
    titleSecondary: v.optional(v.string()),
    primaryLanguage: v.optional(languageName),
    secondaryLanguage: v.optional(languageName),
    folderSlug: v.optional(v.union(v.string(), v.null())),
    tags: v.optional(v.array(v.string())),
    paragraphs: v.optional(v.array(paragraphInput)),
  },
  returns: v.object({
    id: v.string(),
    slug: v.string(),
    title: v.string(),
    titleSecondary: v.string(),
    primaryLanguage: languageName,
    secondaryLanguage: languageName,
    folderSlug: v.union(v.string(), v.null()),
    tags: v.array(v.string()),
    paragraphs: v.array(paragraphResult),
  }),
  handler: async (ctx, args) => {
    requireScope(args.user, "library:write");
    const note = await ownedNote(ctx, args.user.userId, args.noteId);
    const title = args.title !== undefined ? args.title.trim() : note.title;
    if (!title) {
      throw new ConvexError("Note title is required.");
    }
    const primaryLanguage = args.primaryLanguage ?? note.primaryLanguage;
    const secondaryLanguage = args.secondaryLanguage ?? note.secondaryLanguage;
    if (primaryLanguage === secondaryLanguage) {
      throw new ConvexError("Choose two different languages for the note.");
    }

    let nextFolderId = note.folderId;
    if (args.folderSlug !== undefined) {
      if (args.folderSlug === null || args.folderSlug.trim() === "") {
        nextFolderId = undefined;
      } else {
        const folder = await folderBySlug(ctx, args.user.userId, args.folderSlug);
        if (!folder) {
          throw new ConvexError(
            `No folder with slug "${args.folderSlug}". Call list_library to see folders.`,
          );
        }
        nextFolderId = folder._id;
      }
    }

    const nextTags = args.tags !== undefined ? (cleanTagsInput(args.tags) ?? []) : undefined;

    await ctx.db.patch("notes", note._id, {
      title,
      titleSecondary:
        args.titleSecondary !== undefined ? args.titleSecondary.trim() : note.titleSecondary,
      primaryLanguage,
      secondaryLanguage,
      folderId: nextFolderId,
      ...(nextTags !== undefined ? { tags: nextTags } : {}),
      updatedAt: Date.now(),
    });

    let paragraphs;
    if (args.paragraphs) {
      paragraphs = args.paragraphs
        .map((paragraph) => {
          const type = paragraph.type ?? "paragraph";
          const primary =
            type === "code" ? paragraph.primary.replace(/\s+$/, "") : paragraph.primary.trim();
          const secondary =
            type === "code" || type === "image" ? "" : (paragraph.secondary ?? "").trim();
          const language = type === "code" ? paragraph.language?.trim() || "plaintext" : undefined;
          const imageUrl = type === "image" ? paragraph.imageUrl?.trim() || undefined : undefined;
          const imageCredit = type === "image" ? paragraph.imageCredit?.trim() || undefined : undefined;
          return {
            type,
            primary,
            secondary,
            ...(language ? { language } : {}),
            ...(imageUrl ? { imageUrl } : {}),
            ...(imageCredit ? { imageCredit } : {}),
          };
        })
        .filter((paragraph) => paragraph.primary || paragraph.secondary || paragraph.imageUrl)
        .slice(0, MAX_PARAGRAPHS);

      const existing = await ctx.db
        .query("noteParagraphs")
        .withIndex("byNoteId", (q) => q.eq("noteId", note._id))
        .take(MAX_PARAGRAPHS + 20);
      for (const paragraph of existing) {
        await ctx.db.delete("noteParagraphs", paragraph._id);
      }
      for (const [order, paragraph] of paragraphs.entries()) {
        await ctx.db.insert("noteParagraphs", {
          noteId: note._id,
          order,
          type: paragraph.type,
          primary: paragraph.primary,
          secondary: paragraph.secondary,
          ...(paragraph.language ? { language: paragraph.language } : {}),
          ...(paragraph.imageUrl ? { imageUrl: paragraph.imageUrl } : {}),
          ...(paragraph.imageCredit ? { imageCredit: paragraph.imageCredit } : {}),
        });
      }
    } else {
      const existing = await ctx.db
        .query("noteParagraphs")
        .withIndex("byNoteId", (q) => q.eq("noteId", note._id))
        .take(MAX_PARAGRAPHS);
      existing.sort((left, right) => left.order - right.order);
      paragraphs = existing.map((paragraph) => ({
        type: paragraph.type ?? "paragraph",
        primary: paragraph.primary,
        secondary: paragraph.secondary,
        ...(paragraph.language ? { language: paragraph.language } : {}),
        ...(paragraph.imageUrl ? { imageUrl: paragraph.imageUrl } : {}),
        ...(paragraph.imageCredit ? { imageCredit: paragraph.imageCredit } : {}),
      }));
    }

    const updated = await ctx.db.get("notes", note._id);
    if (!updated) {
      throw new ConvexError("No note with that id. Call list_library or search_library to find note ids.");
    }
    const updatedFolder = updated.folderId
      ? await ctx.db.get("taxonomies", updated.folderId)
      : null;

    return {
      id: updated._id,
      slug: updated.slug,
      title: updated.title,
      titleSecondary: updated.titleSecondary,
      primaryLanguage: updated.primaryLanguage,
      secondaryLanguage: updated.secondaryLanguage,
      folderSlug: updatedFolder?.slug ?? null,
      tags: updated.tags ?? [],
      paragraphs,
    };
  },
});
