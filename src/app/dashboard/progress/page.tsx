import { getTranslations } from "next-intl/server";
import { auth } from "@/root/auth";
import { ProgressScreen, type ProgressSession } from "@/features/progress/progress-screen";
import { getCourseById } from "@/lib/convex/courses";
import { getReviewsByUserId } from "@/lib/convex/reviews";
import { getUserByEmail } from "@/lib/convex/users";

export default async function ProgressPage() {
  const t = await getTranslations("ProgressPage");
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;
  const reviews = user?._id ? await getReviewsByUserId(user._id) : [];
  const courseIds = [...new Set(reviews.map((review) => review.courseId))];
  const courses = await Promise.all(courseIds.map((courseId) => getCourseById(courseId)));
  const courseById = new Map(
    courses.filter((course) => course).map((course) => [course!._id, course!]),
  );
  const grouped = new Map<string, ProgressSession>();
  const titles = new Map<string, Set<string>>();

  for (const review of reviews) {
    const course = courseById.get(review.courseId);
    const title = course?.title ?? t("deletedSet");
    const names = titles.get(review.sessionId) ?? new Set<string>();
    names.add(title);
    titles.set(review.sessionId, names);
    const current = grouped.get(review.sessionId) ?? {
      id: review.sessionId,
      title,
      href: course?.permalink ?? "/dashboard/library",
      at: review.createdAt,
      elapsedMs: review.elapsedMs,
      cardCount: 0,
      again: 0,
      hard: 0,
      good: 0,
      easy: 0,
    };
    if (names.size > 1) {
      current.title = t("mixed");
      current.href = "/dashboard";
    }
    current.cardCount += 1;
    current[review.grade] += 1;
    current.at = Math.min(current.at, review.createdAt);
    current.elapsedMs = Math.max(current.elapsedMs, review.elapsedMs);
    grouped.set(review.sessionId, current);
  }

  const sessions = [...grouped.values()].sort((left, right) => right.at - left.at);

  return <ProgressScreen sessions={sessions} />;
}
