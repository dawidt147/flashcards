import type { Id } from "@/root/convex/_generated/dataModel";
import { getLessonQueue } from "@/lib/convex/reviews";
import type { FsrsCardState } from "@/lib/fsrs";
import { languageSchema, type Language } from "@/types/interfaces";

export type DueCard = {
  id: string;
  courseId: string;
  term: string;
  definition: string;
  termExample?: string;
  definitionExample?: string;
  termLanguage?: Language;
  definitionLanguage?: Language;
  dueAt: number;
  isNew: boolean;
  setTitle: string;
  href: string;
  editHref: string;
  fsrsState: FsrsCardState | null;
};

function editHrefFor(permalink: string) {
  const key = permalink.split("/")[3];
  return key ? `/dashboard/flashcards/${key}/edit` : "/dashboard/library";
}

export async function getDueCards(userId: Id<"users">, now = Date.now()): Promise<DueCard[]> {
  const queue = await getLessonQueue({
    userId,
    now,
    limit: 100,
    newLimit: 0,
  });

  return queue.cards.map((card) => ({
    id: card.id,
    courseId: card.courseId,
    term: card.term,
    definition: card.definition,
    termExample: card.termExample,
    definitionExample: card.definitionExample,
    termLanguage: languageSchema.safeParse(card.termLanguage).data,
    definitionLanguage: languageSchema.safeParse(card.definitionLanguage).data,
    dueAt: card.dueAt,
    isNew: card.isNew,
    setTitle: card.setTitle,
    href: card.href,
    editHref: editHrefFor(card.href),
    fsrsState: card.fsrsState,
  }));
}

export async function getLessonCards(
  userId: Id<"users">,
  options?: { courseId?: Id<"courses">; limit?: number; newLimit?: number; now?: number },
): Promise<{ cards: DueCard[]; totalDue: number; totalNew: number }> {
  const queue = await getLessonQueue({
    userId,
    courseId: options?.courseId,
    limit: options?.limit ?? 20,
    newLimit: options?.newLimit ?? 10,
    now: options?.now ?? Date.now(),
  });

  return {
    totalDue: queue.totalDue,
    totalNew: queue.totalNew,
    cards: queue.cards.map((card) => ({
      id: card.id,
      courseId: card.courseId,
      term: card.term,
      definition: card.definition,
      termExample: card.termExample,
      definitionExample: card.definitionExample,
      termLanguage: languageSchema.safeParse(card.termLanguage).data,
      definitionLanguage: languageSchema.safeParse(card.definitionLanguage).data,
      dueAt: card.dueAt,
      isNew: card.isNew,
      setTitle: card.setTitle,
      href: card.href,
      editHref: editHrefFor(card.href),
      fsrsState: card.fsrsState,
    })),
  };
}
