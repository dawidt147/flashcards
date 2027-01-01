import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { requireServerOrUser } from "./authHelpers";

const languageName = v.union(v.literal("english"), v.literal("polish"));

const blockType = v.union(
  v.literal("heading"),
  v.literal("paragraph"),
  v.literal("quote"),
  v.literal("code"),
  v.literal("image"),
);

const paragraph = v.object({
  type: v.optional(blockType),
  primary: v.string(),
  secondary: v.string(),
  language: v.optional(v.string()),
  imageUrl: v.optional(v.string()),
  imageStorageId: v.optional(v.id("_storage")),
  imageCredit: v.optional(v.string()),
});

function cleanNoteTags(tags?: string[]) {
  if (!tags) return undefined;
  return [
    ...new Set(
      tags
        .map((tag) => tag.trim().replace(/^#/, "").toLowerCase())
        .filter(Boolean),
    ),
  ].slice(0, 10);
}

async function freeSlug(ctx: MutationCtx, authorId: Id<"users">, base: string) {
  let slug = base || "untitled";
  let suffix = 2;

  while (suffix < 50) {
    const existing = await ctx.db
      .query("notes")
      .withIndex("byAuthorIdAndSlug", (q) => q.eq("authorId", authorId).eq("slug", slug))
      .unique();

    if (!existing) {
      return slug;
    }

    slug = `${base || "untitled"}-${suffix}`;
    suffix += 1;
  }

  return `${base || "untitled"}-${Date.now()}`;
}

export const listNotesByAuthor = query({
  args: { authorId: v.id("users") },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    const [notes, folders] = await Promise.all([
      ctx.db
        .query("notes")
        .withIndex("byAuthorId", (q) => q.eq("authorId", args.authorId))
        .collect(),
      ctx.db
        .query("taxonomies")
        .withIndex("byAuthorIdAndType", (q) =>
          q.eq("authorId", args.authorId).eq("type", "folder"),
        )
        .collect(),
    ]);

    const folderSlugById = new Map(folders.map((folder) => [folder._id, folder.slug]));
    const summaries = [];

    for (const note of notes) {
      const paragraphs = await ctx.db
        .query("noteParagraphs")
        .withIndex("byNoteId", (q) => q.eq("noteId", note._id))
        .collect();

      summaries.push({
        id: note._id,
        slug: note.slug,
        title: note.title,
        primaryLanguage: note.primaryLanguage,
        secondaryLanguage: note.secondaryLanguage,
        paragraphCount: paragraphs.length,
        folderSlug: note.folderId ? (folderSlugById.get(note.folderId) ?? null) : null,
        updatedAt: note.updatedAt,
        readAt: note.readAt ?? null,
      });
    }

    return summaries;
  },
});

export const getNoteByAuthorAndSlug = query({
  args: {
    authorId: v.id("users"),
    slug: v.string(),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    const note = await ctx.db
      .query("notes")
      .withIndex("byAuthorIdAndSlug", (q) =>
        q.eq("authorId", args.authorId).eq("slug", args.slug),
      )
      .unique();

    if (!note) {
      return null;
    }

    const paragraphs = await ctx.db
      .query("noteParagraphs")
      .withIndex("byNoteId", (q) => q.eq("noteId", note._id))
      .collect();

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
      updatedAt: note.updatedAt,
      readAt: note.readAt ?? null,
      paragraphs: paragraphs.map((paragraph) => ({
        type: paragraph.type ?? "paragraph",
        primary: paragraph.primary,
        secondary: paragraph.secondary,
        language: paragraph.language,
        imageUrl: paragraph.imageUrl,
        imageStorageId: paragraph.imageStorageId,
        imageCredit: paragraph.imageCredit,
      })),
    };
  },
});

export const createNote = mutation({
  args: {
    authorId: v.id("users"),
    slug: v.string(),
    title: v.string(),
    titleSecondary: v.string(),
    primaryLanguage: languageName,
    secondaryLanguage: languageName,
    folderSlug: v.optional(v.union(v.string(), v.null())),
    tags: v.optional(v.array(v.string())),
    paragraphs: v.array(paragraph),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    if (!args.title.trim() || args.primaryLanguage === args.secondaryLanguage) {
      return null;
    }

    let folderId: Id<"taxonomies"> | undefined;
    if (args.folderSlug) {
      const folders = await ctx.db
        .query("taxonomies")
        .withIndex("byAuthorIdAndType", (q) =>
          q.eq("authorId", args.authorId).eq("type", "folder"),
        )
        .collect();
      folderId = folders.find((f) => f.slug === args.folderSlug)?._id;
    }

    const tags = cleanNoteTags(args.tags);
    const slug = await freeSlug(ctx, args.authorId, args.slug);
    const noteId = await ctx.db.insert("notes", {
      authorId: args.authorId,
      slug,
      title: args.title.trim(),
      titleSecondary: args.titleSecondary.trim(),
      primaryLanguage: args.primaryLanguage,
      secondaryLanguage: args.secondaryLanguage,
      ...(folderId ? { folderId } : {}),
      ...(tags && tags.length > 0 ? { tags } : {}),
      updatedAt: Date.now(),
    });

    for (const [order, item] of args.paragraphs.entries()) {
      const type = item.type ?? "paragraph";
      const primary = type === "code" ? item.primary.replace(/\s+$/, "") : item.primary.trim();
      const secondary = type === "code" || type === "image" ? "" : item.secondary.trim();
      await ctx.db.insert("noteParagraphs", {
        noteId,
        order,
        type,
        primary,
        secondary,
        ...(item.language ? { language: item.language } : {}),
        ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
        ...(item.imageStorageId ? { imageStorageId: item.imageStorageId } : {}),
        ...(item.imageCredit ? { imageCredit: item.imageCredit } : {}),
      });
    }

    return { noteId, slug };
  },
});

export const saveNote = mutation({
  args: {
    authorId: v.id("users"),
    noteId: v.id("notes"),
    title: v.string(),
    titleSecondary: v.string(),
    primaryLanguage: languageName,
    secondaryLanguage: languageName,
    folderSlug: v.optional(v.union(v.string(), v.null())),
    tags: v.optional(v.array(v.string())),
    paragraphs: v.array(paragraph),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    const note = await ctx.db.get(args.noteId);

    if (!note || note.authorId !== args.authorId || !args.title.trim() || args.primaryLanguage === args.secondaryLanguage) {
      return false;
    }

    let nextFolderId = note.folderId;
    if (args.folderSlug !== undefined) {
      if (!args.folderSlug) {
        nextFolderId = undefined;
      } else {
        const folders = await ctx.db
          .query("taxonomies")
          .withIndex("byAuthorIdAndType", (q) =>
            q.eq("authorId", args.authorId).eq("type", "folder"),
          )
          .collect();
        nextFolderId = folders.find((f) => f.slug === args.folderSlug)?._id;
      }
    }

    const tags = cleanNoteTags(args.tags);

    await ctx.db.patch(args.noteId, {
      title: args.title.trim(),
      titleSecondary: args.titleSecondary.trim(),
      primaryLanguage: args.primaryLanguage,
      secondaryLanguage: args.secondaryLanguage,
      folderId: nextFolderId,
      ...(tags !== undefined ? { tags } : {}),
      updatedAt: Date.now(),
    });

    const existing = await ctx.db
      .query("noteParagraphs")
      .withIndex("byNoteId", (q) => q.eq("noteId", args.noteId))
      .collect();

    for (const item of existing) {
      await ctx.db.delete(item._id);
    }

    for (const [order, item] of args.paragraphs.entries()) {
      const type = item.type ?? "paragraph";
      const primary = type === "code" ? item.primary.replace(/\s+$/, "") : item.primary.trim();
      const secondary = type === "code" || type === "image" ? "" : item.secondary.trim();
      await ctx.db.insert("noteParagraphs", {
        noteId: args.noteId,
        order,
        type,
        primary,
        secondary,
        ...(item.language ? { language: item.language } : {}),
        ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
        ...(item.imageStorageId ? { imageStorageId: item.imageStorageId } : {}),
        ...(item.imageCredit ? { imageCredit: item.imageCredit } : {}),
      });
    }

    return true;
  },
});

export const setNoteRead = mutation({
  args: {
    authorId: v.id("users"),
    noteId: v.id("notes"),
    read: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    const note = await ctx.db.get(args.noteId);

    if (!note || note.authorId !== args.authorId) {
      return false;
    }

    await ctx.db.patch(args.noteId, {
      readAt: args.read ? Date.now() : undefined,
    });

    return true;
  },
});

export const deleteNote = mutation({
  args: {
    authorId: v.id("users"),
    noteId: v.id("notes"),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    const note = await ctx.db.get("notes", args.noteId);

    if (!note || note.authorId !== args.authorId) {
      return false;
    }

    const paragraphs = await ctx.db
      .query("noteParagraphs")
      .withIndex("byNoteId", (q) => q.eq("noteId", args.noteId))
      .collect();

    for (const paragraph of paragraphs) {
      await ctx.db.delete("noteParagraphs", paragraph._id);
    }

    await ctx.db.delete("notes", args.noteId);
    return true;
  },
});
