import { api } from "@/root/convex/_generated/api";
import type { Id } from "@/root/convex/_generated/dataModel";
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
