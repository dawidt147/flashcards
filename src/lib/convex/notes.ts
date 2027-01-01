import { api } from "@/root/convex/_generated/api";
import type { Id } from "@/root/convex/_generated/dataModel";
import { getConvexClient } from "./client";

export type NoteLanguage = "english" | "polish";

export type NoteParagraph = {
  primary: string;
  secondary: string;
};

export type NoteSummary = {
  id: Id<"notes">;
  slug: string;
  title: string;
  primaryLanguage: NoteLanguage;
  secondaryLanguage: NoteLanguage;
  paragraphCount: number;
  folderSlug?: string | null;
  updatedAt: number;
  readAt: number | null;
  href: string;
};

export type NoteRecord = {
  id: Id<"notes">;
  slug: string;
  title: string;
  titleSecondary: string;
  primaryLanguage: NoteLanguage;
  secondaryLanguage: NoteLanguage;
  updatedAt: number;
  readAt: number | null;
  paragraphs: NoteParagraph[];
};

export async function listNotesByAuthor(authorId: Id<"users">): Promise<NoteSummary[]> {
  const client = getConvexClient();
  const notes = await client.query(api.notes.listNotesByAuthor, { authorId });

  return notes.map((note) => ({
    ...note,
    href: `/dashboard/notes/${note.slug}`,
  }));
}

export async function getNoteByAuthorAndSlug(
  authorId: Id<"users">,
  slug: string,
): Promise<NoteRecord | null> {
  const client = getConvexClient();
  return await client.query(api.notes.getNoteByAuthorAndSlug, { authorId, slug });
}

export async function createNote(input: {
  authorId: Id<"users">;
  slug: string;
  title: string;
  titleSecondary: string;
  primaryLanguage: NoteLanguage;
  secondaryLanguage: NoteLanguage;
  paragraphs: NoteParagraph[];
}) {
  const client = getConvexClient();
  return await client.mutation(api.notes.createNote, input);
}

export async function saveNote(input: {
  authorId: Id<"users">;
  noteId: Id<"notes">;
  title: string;
  titleSecondary: string;
  primaryLanguage: NoteLanguage;
  secondaryLanguage: NoteLanguage;
  paragraphs: NoteParagraph[];
}) {
  const client = getConvexClient();
  return await client.mutation(api.notes.saveNote, input);
}

export async function setNoteRead(authorId: Id<"users">, noteId: Id<"notes">, read: boolean) {
  const client = getConvexClient();
  return await client.mutation(api.notes.setNoteRead, { authorId, noteId, read });
}

export async function deleteNote(authorId: Id<"users">, noteId: Id<"notes">) {
  const client = getConvexClient();
  return await client.mutation(api.notes.deleteNote, { authorId, noteId });
}
