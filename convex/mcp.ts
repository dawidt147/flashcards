import { createTool, McpServer } from "@convex-dev/mcp";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const tool = createTool<Id<"users">>();

const languageName = v.union(v.literal("english"), v.literal("polish"));
const folderColor = v.union(
  v.literal("mint"),
  v.literal("cyan"),
  v.literal("violet"),
  v.literal("amber"),
  v.literal("rose"),
);

const cardResult = v.object({
  id: v.string(),
  term: v.string(),
  definition: v.string(),
  termExample: v.union(v.string(), v.null()),
  definitionExample: v.union(v.string(), v.null()),
  termLanguage: languageName,
  definitionLanguage: languageName,
  order: v.union(v.number(), v.null()),
});

const setResult = v.object({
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
  cards: v.array(cardResult),
});

const noteBlockType = v.union(
  v.literal("heading"),
  v.literal("paragraph"),
  v.literal("quote"),
  v.literal("code"),
  v.literal("image"),
);

const noteParagraphInput = v.object({
  type: v.optional(noteBlockType),
  primary: v.string(),
  secondary: v.optional(v.string()),
  language: v.optional(v.string()),
  imageUrl: v.optional(v.string()),
  imageCredit: v.optional(v.string()),
});

const noteResult = v.object({
  id: v.string(),
  slug: v.string(),
  title: v.string(),
  titleSecondary: v.string(),
  primaryLanguage: languageName,
  secondaryLanguage: languageName,
  folderSlug: v.union(v.string(), v.null()),
  tags: v.array(v.string()),
  paragraphs: v.array(
    v.object({
      type: noteBlockType,
      primary: v.string(),
      secondary: v.string(),
      language: v.optional(v.string()),
      imageUrl: v.optional(v.string()),
      imageCredit: v.optional(v.string()),
    }),
  ),
});

const folderResult = v.object({
  id: v.string(),
  slug: v.string(),
  title: v.string(),
  description: v.string(),
  parentSlug: v.union(v.string(), v.null()),
  color: v.union(folderColor, v.null()),
});

const cardInput = v.object({
  id: v.optional(v.string()),
  term: v.string(),
  definition: v.string(),
  termExample: v.optional(v.string()),
  definitionExample: v.optional(v.string()),
});

export const mcp: McpServer<Id<"users">> = new McpServer(components.mcp, {
  name: "kernel",
  title: "Kernel",
  version: "1.0.0",
  instructions:
    "Kernel is a bilingual study app. Lessons are notes and flashcard sets organized into folders. Use list_library or search_library to find ids before editing. When polishing a set, call get_set first and keep each card's id so review history stays attached. Read analytics with get_progress, get_due_queue, and get_set_review_stats. This connection cannot delete content or record study grades.",
  consentUrl: process.env.MCP_CONSENT_URL ?? "http://localhost:3000/connect",
  scopes: {
    "library:read": "See your folders, sets, notes, and profile",
    "library:write": "Create and edit your folders, sets, and notes",
    "analytics:read": "See your review progress, due cards, and set stats",
  },
  tools: {
    get_profile: tool({
      description:
        "Get the signed-in user's display name and language pair. Use this to learn which languages Kernel expects on cards and notes.",
      args: {},
      returns: v.object({
        displayName: v.string(),
        nativeLanguage: v.union(languageName, v.null()),
        learningLanguage: v.union(languageName, v.null()),
        languagePair: v.union(v.string(), v.null()),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
      scope: "library:read",
      handler: async (ctx, _args, user) =>
        await ctx.runQuery(internal.agentLibrary.getProfile, { user }),
    }),
    list_library: tool({
      description:
        "List the user's folders, flashcard sets, and notes with ids. Use this before editing when you need an overview of the library.",
      args: {},
      returns: v.object({
        folders: v.array(folderResult),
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
      annotations: { readOnlyHint: true, openWorldHint: false },
      scope: "library:read",
      handler: async (ctx, _args, user) =>
        await ctx.runQuery(internal.agentLibrary.listLibrary, { user }),
    }),
    get_folder: tool({
      description:
        "Get one folder and the flashcard sets filed in it. Pass the folder id from list_library or search_library.",
      args: { folderId: v.string() },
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
      annotations: { readOnlyHint: true, openWorldHint: false },
      scope: "library:read",
      handler: async (ctx, args, user) =>
        await ctx.runQuery(internal.agentLibrary.getFolder, { user, ...args }),
    }),
    get_set: tool({
      description:
        "Get one flashcard set with every card, including card ids. Call this before polishing a set so you can keep existing card ids.",
      args: { setId: v.string() },
      returns: setResult,
      annotations: { readOnlyHint: true, openWorldHint: false },
      scope: "library:read",
      handler: async (ctx, args, user) =>
        await ctx.runQuery(internal.agentLibrary.getSet, { user, ...args }),
    }),
    get_note: tool({
      description:
        "Get one bilingual note with its paragraphs. Call this before polishing a note.",
      args: { noteId: v.string() },
      returns: noteResult,
      annotations: { readOnlyHint: true, openWorldHint: false },
      scope: "library:read",
      handler: async (ctx, args, user) =>
        await ctx.runQuery(internal.agentLibrary.getNote, { user, ...args }),
    }),
    search_library: tool({
      description:
        "Search the user's folders, sets, cards, and notes by text. Returns ids the other tools accept. Limit defaults to 20 and cannot exceed 50.",
      args: { query: v.string(), limit: v.optional(v.number()) },
      returns: v.object({
        results: v.array(
          v.object({
            kind: v.union(
              v.literal("set"),
              v.literal("note"),
              v.literal("folder"),
              v.literal("card"),
            ),
            id: v.string(),
            title: v.string(),
            snippet: v.string(),
            setId: v.optional(v.string()),
          }),
        ),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
      scope: "library:read",
      handler: async (ctx, args, user) =>
        await ctx.runQuery(internal.agentLibrary.searchLibrary, { user, ...args }),
    }),
    get_progress: tool({
      description:
        "Get review analytics: streak, accuracy, due/learning/mastered counts, last 7 days, trouble terms, and recent sessions.",
      args: {},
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
      annotations: { readOnlyHint: true, openWorldHint: false },
      scope: "analytics:read",
      handler: async (ctx, _args, user) =>
        await ctx.runQuery(internal.agentLibrary.getProgress, { user }),
    }),
    get_due_queue: tool({
      description:
        "List cards that are due for review across the user's sets. Unstudied cards are omitted. Limit defaults to 50.",
      args: { limit: v.optional(v.number()) },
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
      annotations: { readOnlyHint: true, openWorldHint: false },
      scope: "analytics:read",
      handler: async (ctx, args, user) =>
        await ctx.runQuery(internal.agentLibrary.getDueQueue, { user, ...args }),
    }),
    get_set_review_stats: tool({
      description:
        "Get review stats for one flashcard set: accuracy, due count, grade counts, and trouble terms. Use this before polishing weak cards.",
      args: { setId: v.string() },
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
      annotations: { readOnlyHint: true, openWorldHint: false },
      scope: "analytics:read",
      handler: async (ctx, args, user) =>
        await ctx.runQuery(internal.agentLibrary.getSetReviewStats, { user, ...args }),
    }),
    create_folder: tool({
      description:
        "Create a folder for organizing flashcard sets and notes. Pass parentSlug to nest it inside an existing folder and optional color (mint, cyan, violet, amber, rose).",
      args: {
        title: v.string(),
        description: v.optional(v.string()),
        parentSlug: v.optional(v.union(v.string(), v.null())),
        color: v.optional(v.union(folderColor, v.null())),
      },
      returns: folderResult,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
      scope: "library:write",
      handler: async (ctx, args, user) =>
        await ctx.runMutation(internal.agentLibrary.createFolder, { user, ...args }),
    }),
    update_folder: tool({
      description:
        "Rename a folder, change its description or color (mint, cyan, violet, amber, rose), or move it under another folder (pass parentSlug or null for top level). The slug stays the same so existing set links keep working.",
      args: {
        folderId: v.string(),
        title: v.optional(v.string()),
        description: v.optional(v.string()),
        parentSlug: v.optional(v.union(v.string(), v.null())),
        color: v.optional(v.union(folderColor, v.null())),
      },
      returns: folderResult,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      scope: "library:write",
      handler: async (ctx, args, user) =>
        await ctx.runMutation(internal.agentLibrary.updateFolder, { user, ...args }),
    }),
    create_set: tool({
      description:
        "Create a flashcard set with cards. Optionally file it in a folder by slug, add tags (up to 10), and choose a coverPreset (grid-mint, grid-cyan, wave-violet, dots-amber, rings-rose). Languages default to the user's learning pair; same-language pairs (e.g. english/english) are allowed for technical Q&A sets.",
      args: {
        title: v.string(),
        description: v.optional(v.string()),
        termLanguage: v.optional(languageName),
        definitionLanguage: v.optional(languageName),
        folderSlug: v.optional(v.union(v.string(), v.null())),
        tags: v.optional(v.array(v.string())),
        coverPreset: v.optional(v.union(v.string(), v.null())),
        cards: v.array(cardInput),
      },
      returns: setResult,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
      scope: "library:write",
      handler: async (ctx, args, user) =>
        await ctx.runMutation(internal.agentLibrary.createSet, { user, ...args }),
    }),
    update_set: tool({
      description:
        "Edit or polish a flashcard set (title, description, termLanguage, definitionLanguage, folderSlug, tags, coverPreset, cards). Same-language pairs (e.g. english/english) are allowed. Call get_set first. When sending cards, include each existing card's id so review history is preserved. Omit cards to keep the current cards.",
      args: {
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
      returns: setResult,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      scope: "library:write",
      handler: async (ctx, args, user) =>
        await ctx.runMutation(internal.agentLibrary.updateSet, { user, ...args }),
    }),
    move_set_to_folder: tool({
      description:
        "File a set in a folder, or pass null for folderSlug to remove it from its current folder. This does not delete the set.",
      args: {
        setId: v.string(),
        folderSlug: v.union(v.string(), v.null()),
      },
      returns: v.object({
        setId: v.string(),
        title: v.string(),
        folderSlug: v.union(v.string(), v.null()),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      scope: "library:write",
      handler: async (ctx, args, user) =>
        await ctx.runMutation(internal.agentLibrary.moveSetToFolder, { user, ...args }),
    }),
    create_note: tool({
      description:
        "Create a bilingual block note (lesson text), optionally filed in a folder via folderSlug with tags. Blocks can be translatable (type: heading, paragraph, quote — with primary & secondary) or shared (type: code with primary=code & language=typescript|python|sql|etc., or image with imageUrl & primary=caption). At most 80 blocks.",
      args: {
        title: v.string(),
        titleSecondary: v.optional(v.string()),
        primaryLanguage: v.optional(languageName),
        secondaryLanguage: v.optional(languageName),
        folderSlug: v.optional(v.union(v.string(), v.null())),
        tags: v.optional(v.array(v.string())),
        paragraphs: v.array(noteParagraphInput),
      },
      returns: noteResult,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
      scope: "library:write",
      handler: async (ctx, args, user) =>
        await ctx.runMutation(internal.agentLibrary.createNote, { user, ...args }),
    }),
    update_note: tool({
      description:
        "Edit or polish a bilingual block note, set tags, or file/unfile it via folderSlug (pass null to unfile). Supports heading, paragraph, quote, code (with language), and image blocks. Call get_note first. Omit paragraphs to keep the current blocks.",
      args: {
        noteId: v.string(),
        title: v.optional(v.string()),
        titleSecondary: v.optional(v.string()),
        primaryLanguage: v.optional(languageName),
        secondaryLanguage: v.optional(languageName),
        folderSlug: v.optional(v.union(v.string(), v.null())),
        tags: v.optional(v.array(v.string())),
        paragraphs: v.optional(v.array(noteParagraphInput)),
      },
      returns: noteResult,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      scope: "library:write",
      handler: async (ctx, args, user) =>
        await ctx.runMutation(internal.agentLibrary.updateNote, { user, ...args }),
    }),
  },
});

async function getUserId(ctx: {
  auth: { getUserIdentity: () => Promise<{ subject: string } | null> };
}) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity?.subject) {
    return null;
  }
  return identity.subject as Id<"users">;
}

export const {
  getAuthRequest,
  authorize,
  findAuthRequest,
  listConnections,
  revokeConnection,
  createApiKey,
} = mcp.api({ getUserId });

export const { createApiKeyForUser } = mcp.internalApi();
