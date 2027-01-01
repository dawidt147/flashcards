"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/root/auth";
import type { Id } from "@/root/convex/_generated/dataModel";
import { createNote, deleteNote, saveNote, setNoteRead, type NoteBlockType } from "@/lib/convex/notes";
import { getUserByEmail } from "@/lib/convex/users";
import { slugify } from "@/lib/utils/string";
import { languageSchema } from "@/types/interfaces";

export type NoteInput = {
  noteId?: string;
  title: string;
  titleSecondary: string;
  primaryLanguage: string;
  secondaryLanguage: string;
  folderSlug?: string | null;
  tags?: string[];
  paragraphs: Array<{
    type?: NoteBlockType;
    primary: string;
    secondary: string;
    language?: string;
    imageUrl?: string;
    imageStorageId?: string;
    imageCredit?: string;
  }>;
};

function cleanParagraphs(paragraphs: NoteInput["paragraphs"]) {
  return paragraphs
    .map((paragraph) => {
      const type: NoteBlockType = paragraph.type ?? "paragraph";
      const primary = type === "code" ? paragraph.primary.replace(/\s+$/, "") : paragraph.primary.trim();
      const secondary = type === "code" || type === "image" ? "" : paragraph.secondary.trim();
      return {
        type,
        primary,
        secondary,
        ...(type === "code" && paragraph.language ? { language: paragraph.language.trim() } : {}),
        ...(type === "image" && paragraph.imageUrl ? { imageUrl: paragraph.imageUrl.trim() } : {}),
        ...(type === "image" && paragraph.imageStorageId
          ? { imageStorageId: paragraph.imageStorageId as Id<"_storage"> }
          : {}),
        ...(type === "image" && paragraph.imageCredit ? { imageCredit: paragraph.imageCredit.trim() } : {}),
      };
    })
    .filter((paragraph) => paragraph.primary || paragraph.secondary || paragraph.imageUrl)
    .slice(0, 80);
}

export async function saveUserNote(
  input: NoteInput,
): Promise<{ ok: true; href: string } | { ok: false; error: "title" | "language" | "unauthorized" | "save" }> {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;

  if (!user?._id) {
    return { ok: false, error: "unauthorized" };
  }

  const title = input.title.trim();
  const primary = languageSchema.safeParse(input.primaryLanguage);
  const secondary = languageSchema.safeParse(input.secondaryLanguage);

  if (!title) {
    return { ok: false, error: "title" };
  }

  if (!primary.success || !secondary.success || primary.data === secondary.data) {
    return { ok: false, error: "language" };
  }

  const paragraphs = cleanParagraphs(input.paragraphs);
  const titleSecondary = input.titleSecondary.trim();

  if (input.noteId) {
    const saved = await saveNote({
      authorId: user._id,
      noteId: input.noteId as Id<"notes">,
      title,
      titleSecondary,
      primaryLanguage: primary.data,
      secondaryLanguage: secondary.data,
      folderSlug: input.folderSlug,
      tags: input.tags,
      paragraphs,
    });

    if (!saved) {
      return { ok: false, error: "save" };
    }

    revalidatePath("/dashboard/library");
    revalidatePath("/dashboard/notes", "layout");
    return { ok: true, href: "" };
  }

  const created = await createNote({
    authorId: user._id,
    slug: slugify(title),
    title,
    titleSecondary,
    primaryLanguage: primary.data,
    secondaryLanguage: secondary.data,
    folderSlug: input.folderSlug,
    tags: input.tags,
    paragraphs,
  });

  if (!created) {
    return { ok: false, error: "save" };
  }

  revalidatePath("/dashboard/library");
  return { ok: true, href: `/dashboard/notes/${created.slug}` };
}

export async function markNoteRead(noteId: string, read: boolean): Promise<{ ok: boolean }> {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;

  if (!user?._id) {
    return { ok: false };
  }

  const saved = await setNoteRead(user._id, noteId as Id<"notes">, read);
  revalidatePath("/dashboard/notes", "layout");
  return { ok: Boolean(saved) };
}

export async function deleteUserNote(noteId: string): Promise<{ ok: boolean }> {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;

  if (!user?._id) {
    return { ok: false };
  }

  const deleted = await deleteNote(user._id, noteId as Id<"notes">);

  if (!deleted) {
    return { ok: false };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/library");
  revalidatePath("/dashboard/notes", "layout");
  return { ok: true };
}
