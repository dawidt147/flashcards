import type { Id } from "@/root/convex/_generated/dataModel";
import { getCourseById } from "@/lib/convex/courses";
import { getFlashcardsByCourseId } from "@/lib/convex/flashcards";
import { getReviewsByUserId } from "@/lib/convex/reviews";
import { readStoredCards } from "@/lib/flashcards/read";
import { languageSchema, type Language } from "@/types/interfaces";
import { dueSchedules } from "./schedule";

export type DueCard = {
  id: string;
  courseId: string;
  term: string;
  definition: string;
  termLanguage?: Language;
  definitionLanguage?: Language;
  dueAt: number;
  setTitle: string;
  href: string;
  editHref: string;
};

function editHrefFor(permalink: string) {
  const key = permalink.split("/")[3];
  return key ? `/dashboard/flashcards/${key}/edit` : "/dashboard/library";
}

export async function getCardsById(userId: Id<"users">, cardIds: string[]): Promise<DueCard[]> {
  const wanted = new Set(cardIds);
  if (wanted.size === 0) {
    return [];
  }

  const reviews = await getReviewsByUserId(userId);
  const courseIds = [...new Set(reviews.filter((review) => wanted.has(review.cardId)).map((review) => review.courseId))];
  const loaded = await loadCourseCards(userId, courseIds);
  const byId = new Map(loaded.map((card) => [card.id, card]));

  return cardIds.flatMap((id) => {
    const card = byId.get(id);
    return card ? [card] : [];
  });
}

export async function getDueCards(userId: Id<"users">, now = Date.now()): Promise<DueCard[]> {
  const reviews = await getReviewsByUserId(userId);
  const due = dueSchedules(
    reviews.map((review) => ({
      cardId: review.cardId,
      grade: review.grade,
      at: review.createdAt,
    })),
    now,
  );

  if (due.length === 0) {
    return [];
  }

  const dueByCard = new Map(due.map((card) => [card.cardId, card.dueAt]));
  const courseIds = [...new Set(reviews.filter((review) => dueByCard.has(review.cardId)).map((review) => review.courseId))];
  const cards = (await loadCourseCards(userId, courseIds)).flatMap((card) => {
    const dueAt = dueByCard.get(card.id);
    return dueAt === undefined ? [] : [{ ...card, dueAt }];
  });

  return cards.sort((left, right) => left.dueAt - right.dueAt || left.term.localeCompare(right.term));
}

async function loadCourseCards(userId: Id<"users">, courseIds: Array<Id<"courses">>): Promise<DueCard[]> {
  const courses = await Promise.all(
    courseIds.map(async (courseId) => {
      const [course, docs] = await Promise.all([
        getCourseById(courseId),
        getFlashcardsByCourseId(courseId),
      ]);
      return { course, cards: readStoredCards(docs) };
    }),
  );
  const cards: DueCard[] = [];

  for (const { course, cards: stored } of courses) {
    if (!course || course.authorId !== userId || course.type !== "flashcards") {
      continue;
    }

    for (const card of stored) {
      cards.push({
        id: card.id,
        courseId: course._id,
        term: card.term,
        definition: card.definition,
        termLanguage: languageSchema.safeParse(card.termLanguage).data,
        definitionLanguage: languageSchema.safeParse(card.definitionLanguage).data,
        dueAt: 0,
        setTitle: course.title,
        href: course.permalink,
        editHref: editHrefFor(course.permalink),
      });
    }
  }

  return cards;
}
