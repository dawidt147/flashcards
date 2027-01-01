"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/root/auth";
import type { Id } from "@/root/convex/_generated/dataModel";
import { getCourseById, getUserCourses } from "@/lib/convex/courses";
import { createFlashcard, getFlashcardsByCourseId } from "@/lib/convex/flashcards";
import { getUserByEmail } from "@/lib/convex/users";
import { sanitizeRichText, stripRichText } from "@/lib/richtext/sanitize";
import type { Language } from "@/types/interfaces";

export type QuickCardSetOption = {
  id: string;
  title: string;
  slug: string;
  permalink: string;
  termLanguage: Language;
  definitionLanguage: Language;
  termCount: number;
};

export async function listQuickCardSets(): Promise<QuickCardSetOption[]> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return [];

  const user = await getUserByEmail(email);
  if (!user?._id) return [];

  const courses = (await getUserCourses(user._id)).filter(
    (c): c is NonNullable<typeof c> => c !== null && c.type === "flashcards",
  );

  const items = await Promise.all(
    courses.map(async (course) => {
      const cards = await getFlashcardsByCourseId(course._id);
      const first = cards[0]?.data;
      const termLanguage: Language =
        first && typeof first === "object" && "termLanguage" in first && first.termLanguage === "english"
          ? "english"
          : "polish";
      const definitionLanguage: Language =
        first &&
        typeof first === "object" &&
        "definitionLanguage" in first &&
        first.definitionLanguage === "polish"
          ? "polish"
          : "english";

      return {
        id: course._id,
        title: course.title,
        slug: course.slug,
        permalink: course.permalink,
        termLanguage,
        definitionLanguage,
        termCount: cards.length,
      };
    }),
  );

  return items;
}

export async function quickAddFlashcard(input: {
  courseId: string;
  term: string;
  definition: string;
  termExample?: string;
  termLanguage: Language;
  definitionLanguage: Language;
  imageUrl?: string;
  imageStorageId?: string;
  imageAlt?: string;
  imageCredit?: string;
}): Promise<{ ok: true; setTitle: string } | { ok: false; error: string }> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return { ok: false, error: "Sign in again to add a card." };

  const user = await getUserByEmail(email);
  if (!user?._id) return { ok: false, error: "User account not found." };

  const course = await getCourseById(input.courseId as Id<"courses">);
  if (!course || course.type !== "flashcards" || course.authorId !== user._id) {
    return { ok: false, error: "Flashcard set not found." };
  }

  const term = sanitizeRichText(input.term);
  const definition = sanitizeRichText(input.definition);
  if (!stripRichText(term) || !stripRichText(definition)) {
    return { ok: false, error: "Both front and back are required." };
  }

  const existing = await getFlashcardsByCourseId(course._id);
  await createFlashcard(course._id, {
    kind: "language",
    id: `card-${Date.now()}`,
    term,
    definition,
    ...(input.termExample?.trim() ? { termExample: input.termExample.trim() } : {}),
    termLanguage: input.termLanguage,
    definitionLanguage: input.definitionLanguage,
    order: existing.length,
    ...(input.imageUrl?.trim() ? { imageUrl: input.imageUrl.trim() } : {}),
    ...(input.imageStorageId?.trim()
      ? { imageStorageId: input.imageStorageId.trim() as Id<"_storage"> }
      : {}),
    ...(input.imageAlt?.trim() ? { imageAlt: input.imageAlt.trim() } : {}),
    ...(input.imageCredit?.trim() ? { imageCredit: input.imageCredit.trim() } : {}),
  });

  revalidatePath("/dashboard/library");
  revalidatePath(course.permalink);
  revalidatePath(`/dashboard/flashcards/${course.key}/edit`);

  return { ok: true, setTitle: course.title };
}
