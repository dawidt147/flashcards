import { api } from "@/root/convex/_generated/api";
import type { Id } from "@/root/convex/_generated/dataModel";
import type { FsrsCardState } from "@/lib/fsrs";
import { getConvexClient } from "./client";

export type ReviewGrade = "again" | "hard" | "good" | "easy";

export type StoredReview = {
  courseId: Id<"courses">;
  cardId: string;
  term: string;
  grade: ReviewGrade;
  sessionId: string;
  elapsedMs: number;
  createdAt: number;
};

export type LessonQueueCard = {
  id: string;
  courseId: Id<"courses">;
  term: string;
  definition: string;
  termExample?: string;
  definitionExample?: string;
  termLanguage?: string;
  definitionLanguage?: string;
  dueAt: number;
  isNew: boolean;
  setTitle: string;
  href: string;
  fsrsState: FsrsCardState | null;
};

export async function recordCardReview(input: {
  userId: Id<"users">;
  courseId: Id<"courses">;
  cardId: string;
  term: string;
  grade: ReviewGrade;
  sessionId: string;
  elapsedMs: number;
}) {
  const client = getConvexClient();
  return await client.mutation(api.reviews.recordCardReview, input);
}

export async function recordSession(input: {
  userId: Id<"users">;
  courseId: Id<"courses">;
  sessionId: string;
  elapsedMs: number;
  reviews: Array<{ cardId: string; term: string; grade: ReviewGrade }>;
}) {
  const client = getConvexClient();
  return await client.mutation(api.reviews.recordSession, input);
}

export async function getReviewsByUserId(userId: Id<"users">): Promise<StoredReview[]> {
  const client = getConvexClient();
  const reviews = await client.query(api.reviews.getReviewsByUserId, { userId });

  return reviews.map((review) => ({
    courseId: review.courseId,
    cardId: review.cardId,
    term: review.term,
    grade: review.grade,
    sessionId: review.sessionId,
    elapsedMs: review.elapsedMs,
    createdAt: review._creationTime,
  }));
}

export async function getCardStatesByCourseId(
  userId: Id<"users">,
  courseId: Id<"courses">,
): Promise<Map<string, FsrsCardState>> {
  const client = getConvexClient();
  const states = await client.query(api.reviews.getCardStatesByCourseId, { userId, courseId });
  return new Map(
    states.map((s) => [
      s.cardId,
      {
        dueAt: s.dueAt,
        stability: s.stability,
        difficulty: s.difficulty,
        scheduledDays: s.scheduledDays,
        learningSteps: s.learningSteps,
        reps: s.reps,
        lapses: s.lapses,
        state: s.state,
        lastReviewAt: s.lastReviewAt,
      },
    ]),
  );
}

export async function getLessonQueue(input: {
  userId: Id<"users">;
  courseId?: Id<"courses">;
  now?: number;
  limit?: number;
  newLimit?: number;
}): Promise<{
  cards: LessonQueueCard[];
  totalDue: number;
  totalNew: number;
}> {
  const client = getConvexClient();
  return await client.query(api.reviews.getLessonQueue, input);
}
