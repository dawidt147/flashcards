import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { requireServerOrUser } from "./authHelpers";

const languageName = v.union(v.literal("english"), v.literal("polish"));

const paragraph = v.object({
  primary: v.string(),
  secondary: v.string(),
});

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

    return {
      id: note._id,
      slug: note.slug,
      title: note.title,
      titleSecondary: note.titleSecondary,
      primaryLanguage: note.primaryLanguage,
      secondaryLanguage: note.secondaryLanguage,
      updatedAt: note.updatedAt,
      readAt: note.readAt ?? null,
      paragraphs: paragraphs.map((paragraph) => ({
        primary: paragraph.primary,
        secondary: paragraph.secondary,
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
    paragraphs: v.array(paragraph),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    if (!args.title.trim() || args.primaryLanguage === args.secondaryLanguage) {
      return null;
    }

    const slug = await freeSlug(ctx, args.authorId, args.slug);
    const noteId = await ctx.db.insert("notes", {
      authorId: args.authorId,
      slug,
      title: args.title.trim(),
      titleSecondary: args.titleSecondary.trim(),
      primaryLanguage: args.primaryLanguage,
      secondaryLanguage: args.secondaryLanguage,
      updatedAt: Date.now(),
    });

    for (const [order, item] of args.paragraphs.entries()) {
      await ctx.db.insert("noteParagraphs", {
        noteId,
        order,
        primary: item.primary.trim(),
        secondary: item.secondary.trim(),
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
    paragraphs: v.array(paragraph),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    const note = await ctx.db.get(args.noteId);

    if (!note || note.authorId !== args.authorId || !args.title.trim() || args.primaryLanguage === args.secondaryLanguage) {
      return false;
    }

    await ctx.db.patch(args.noteId, {
      title: args.title.trim(),
      titleSecondary: args.titleSecondary.trim(),
      primaryLanguage: args.primaryLanguage,
      secondaryLanguage: args.secondaryLanguage,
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
      await ctx.db.insert("noteParagraphs", {
        noteId: args.noteId,
        order,
        primary: item.primary.trim(),
        secondary: item.secondary.trim(),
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
