"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/root/auth";
import type { Id } from "@/root/convex/_generated/dataModel";
import { languageSchema, type Flashcard, type Language } from "@/types/interfaces";
import { readStoredCards, type StoredCard } from "@/lib/flashcards/read";
import { createCourse, getCourseById, updateCourse } from "@/lib/convex/courses";
import { getFlashcardsByCourseId } from "@/lib/convex/flashcards";
import {
  createTaxonomyRelationship,
  getTaxonomyRelationshipsByCourseId,
  removeTaxonomyRelationshipByCourseAndTaxonomy,
} from "@/lib/convex/taxonomyRelationships";
import { getTaxonomiesByAuthorId } from "@/lib/convex/taxonomies";
import { getUserByEmail } from "@/lib/convex/users";
import { slugify } from "@/lib/utils/string";

export type EditorSaveError = "title" | "card" | "unauthorized" | "forbidden" | "save";

export type EditorSaveResult =
  | { ok: true; href: string; permalink: string; cards: StoredCard[] }
  | { ok: false; error: EditorSaveError; card?: number };

type EditorSaveInput = {
  courseId?: string;
  title: string;
  description: string;
  visibility: "public" | "private";
  termLanguage: Language;
  definitionLanguage: Language;
  folderSlug: string | null;
  cards: Array<{
    term: string;
    definition: string;
    termExample?: string;
    definitionExample?: string;
  }>;
};

function editHref(key: number) {
  return `/dashboard/flashcards/${key}/edit`;
}

async function syncFolder(
  courseId: Id<"courses">,
  authorId: Id<"users">,
  folderSlug: string | null,
) {
  const [folders, relationships] = await Promise.all([
    getTaxonomiesByAuthorId(authorId, "folder"),
    getTaxonomyRelationshipsByCourseId(courseId),
  ]);
  const selected = folderSlug ? folders.find((folder) => folder.slug === folderSlug) : undefined;

  if (folderSlug && !selected) {
    return false;
  }

  await Promise.all(
    relationships
      .filter((relationship) => relationship.taxonomyId !== selected?._id)
      .map((relationship) =>
        removeTaxonomyRelationshipByCourseAndTaxonomy(courseId, relationship.taxonomyId),
      ),
  );

  if (selected) {
    await createTaxonomyRelationship(courseId, selected._id);
  }

  return true;
}

export async function saveFlashcardSet(input: EditorSaveInput): Promise<EditorSaveResult> {
  const session = await auth();
  const email = session?.user?.email;

  if (!email) {
    return { ok: false, error: "unauthorized" };
  }

  const user = await getUserByEmail(email);

  if (!user?._id) {
    return { ok: false, error: "unauthorized" };
  }

  const title = input.title.trim();

  if (!title) {
    return { ok: false, error: "title" };
  }

  if (input.visibility !== "public" && input.visibility !== "private") {
    return { ok: false, error: "save" };
  }

  const termLanguage = languageSchema.safeParse(input.termLanguage);
  const definitionLanguage = languageSchema.safeParse(input.definitionLanguage);

  if (!termLanguage.success || !definitionLanguage.success) {
    return { ok: false, error: "save" };
  }

  const cards: Flashcard[] = [];

  for (const [index, card] of input.cards.entries()) {
    const term = card.term.trim();
    const definition = card.definition.trim();
    const termExample = card.termExample?.trim() || undefined;
    const definitionExample = card.definitionExample?.trim() || undefined;

    if (!term && !definition && !termExample && !definitionExample) {
      continue;
    }

    if (!term || !definition) {
      return { ok: false, error: "card", card: index + 1 };
    }

    cards.push({
      id: `card-${index}`,
      kind: "language",
      term,
      definition,
      ...(termExample ? { termExample } : {}),
      ...(definitionExample ? { definitionExample } : {}),
      termLanguage: termLanguage.data,
      definitionLanguage: definitionLanguage.data,
      order: cards.length,
    });
  }

  const description = input.description.trim();

  if (input.folderSlug) {
    const folders = await getTaxonomiesByAuthorId(user._id, "folder");

    if (!folders.some((folder) => folder.slug === input.folderSlug)) {
      return { ok: false, error: "save" };
    }
  }

  try {
    let courseId: Id<"courses">;

    if (input.courseId) {
      const existing = await getCourseById(input.courseId as Id<"courses">);

      if (!existing || existing.type !== "flashcards") {
        return { ok: false, error: "save" };
      }

      if (existing.authorId !== user._id) {
        return { ok: false, error: "forbidden" };
      }

      courseId = existing._id;
      await updateCourse(
        courseId,
        user._id,
        existing.key,
        "flashcards",
        slugify(title),
        input.visibility,
        title,
        description,
        cards,
      );
    } else {
      courseId = await createCourse(
        user._id,
        "flashcards",
        slugify(title),
        input.visibility,
        title,
        description,
        cards,
      );
    }

    const linked = await syncFolder(courseId, user._id, input.folderSlug);

    if (!linked) {
      return { ok: false, error: "save" };
    }

    const course = await getCourseById(courseId);
    const stored = await getFlashcardsByCourseId(courseId);

    if (!course?.permalink) {
      return { ok: false, error: "save" };
    }

    revalidatePath("/dashboard/library");
    revalidatePath(editHref(course.key));
    revalidatePath(course.permalink);

    return {
      ok: true,
      href: editHref(course.key),
      permalink: course.permalink,
      cards: readStoredCards(stored),
    };
  } catch {
    return { ok: false, error: "save" };
  }
}
