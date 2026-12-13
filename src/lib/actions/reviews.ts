"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/root/auth";
import type { Id } from "@/root/convex/_generated/dataModel";
import { getCourseById } from "@/lib/convex/courses";
import { recordSession, type ReviewGrade } from "@/lib/convex/reviews";
import { getUserByEmail } from "@/lib/convex/users";

const grades = new Set<ReviewGrade>(["again", "hard", "good", "easy"]);

export async function saveStudySession(input: {
  courseId: string;
  sessionId: string;
  elapsedMs: number;
  reviews: Array<{ cardId: string; term: string; grade: string }>;
}): Promise<{ ok: boolean }> {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;

  if (!user?._id || !input.sessionId || input.reviews.length === 0) {
    return { ok: false };
  }

  const course = await getCourseById(input.courseId as Id<"courses">);

  if (!course || course.authorId !== user._id || course.type !== "flashcards") {
    return { ok: false };
  }

  const reviews = input.reviews
    .filter((review) => grades.has(review.grade as ReviewGrade) && review.cardId)
    .map((review) => ({
      cardId: review.cardId,
      term: review.term.slice(0, 500),
      grade: review.grade as ReviewGrade,
    }));

  if (reviews.length === 0) {
    return { ok: false };
  }

  const saved = await recordSession({
    userId: user._id,
    courseId: course._id,
    sessionId: input.sessionId,
    elapsedMs: Math.max(0, Math.round(input.elapsedMs)),
    reviews,
  });

  if (!saved) {
    return { ok: false };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/progress");
  return { ok: true };
}
