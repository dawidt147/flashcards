import { notFound } from "next/navigation";
import { auth } from "@/root/auth";
import { SessionScreen } from "@/features/study/session-screen";
import { readStoredCards } from "@/lib/flashcards/read";
import { getCourseByKey } from "@/lib/convex/courses";
import { getFlashcardsByCourseKey } from "@/lib/convex/flashcards";
import { getCardStatesByCourseId } from "@/lib/convex/reviews";
import { getStudySettings } from "@/lib/convex/studySettings";
import { getUserByEmail } from "@/lib/convex/users";
import { languageSchema } from "@/types/interfaces";

type StudyPageProps = {
  params: Promise<{ key: string; slug: string }>;
};

export default async function StudyPage({ params }: StudyPageProps) {
  const { key: keyParam, slug } = await params;
  const key = Number(keyParam);

  if (!Number.isInteger(key) || key <= 0) {
    notFound();
  }

  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;
  const course = await getCourseByKey(key);

  if (!user?._id || !course || course.slug !== slug || course.type !== "flashcards" || course.authorId !== user._id) {
    notFound();
  }

  const [rawCards, statesByCard, studySettings] = await Promise.all([
    getFlashcardsByCourseKey(key),
    getCardStatesByCourseId(user._id, course._id),
    getStudySettings(user._id),
  ]);
  const stored = readStoredCards(rawCards ?? []);

  return (
    <SessionScreen
      title={course.title}
      courseId={course._id}
      editHref={`/dashboard/flashcards/${key}/edit`}
      exitHref={course.permalink}
      dashboardHref="/dashboard"
      studySettings={studySettings}
      cards={stored.map((card) => ({
        id: card.id,
        term: card.term,
        definition: card.definition,
        termExample: card.termExample,
        definitionExample: card.definitionExample,
        termLanguage: languageSchema.safeParse(card.termLanguage).data,
        definitionLanguage: languageSchema.safeParse(card.definitionLanguage).data,
        imageUrl: card.imageUrl,
        imageAlt: card.imageAlt,
        imageCredit: card.imageCredit,
        fsrsState: statesByCard.get(card.id) ?? null,
      }))}
    />
  );
}
