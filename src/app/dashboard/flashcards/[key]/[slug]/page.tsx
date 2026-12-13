import { notFound } from "next/navigation";
import { SessionScreen } from "@/features/study/session-screen";
import { readStoredCards } from "@/lib/flashcards/read";
import { getCourseByKey } from "@/lib/convex/courses";
import { getFlashcardsByCourseKey } from "@/lib/convex/flashcards";
import { languageSchema } from "@/types/interfaces";

type StudyPageProps = {
  params: Promise<{
    key: string;
    slug: string;
  }>;
};

export default async function StudyPage({ params }: StudyPageProps) {
  const { key: keyParam, slug } = await params;
  const key = Number(keyParam);

  if (!Number.isInteger(key) || key <= 0) {
    notFound();
  }

  const course = await getCourseByKey(key);

  if (!course || course.slug !== slug || course.type !== "flashcards") {
    notFound();
  }

  const stored = readStoredCards((await getFlashcardsByCourseKey(key)) ?? []);

  return (
    <SessionScreen
      title={course.title}
      editHref={`/dashboard/flashcards/${key}/edit`}
      exitHref="/dashboard/library"
      dashboardHref="/dashboard"
      cards={stored.map((card) => ({
        id: card.id,
        term: card.term,
        definition: card.definition,
        termLanguage: languageSchema.safeParse(card.termLanguage).data,
        definitionLanguage: languageSchema.safeParse(card.definitionLanguage).data,
      }))}
    />
  );
}
