import { notFound } from "next/navigation";
import { auth } from "@/root/auth";
import { SetScreen } from "@/features/sets/set-screen";
import { readStoredCards } from "@/lib/flashcards/read";
import { getCourseByKey } from "@/lib/convex/courses";
import { getFlashcardsByCourseId } from "@/lib/convex/flashcards";
import { getTaxonomiesByAuthorId } from "@/lib/convex/taxonomies";
import { getTaxonomyRelationshipsByCourseId } from "@/lib/convex/taxonomyRelationships";
import { getUserByEmail } from "@/lib/convex/users";
import { languageSchema, type Language } from "@/types/interfaces";

type SetPageProps = {
  params: Promise<{ key: string; slug: string }>;
};

function languageOf(value: string | undefined): Language | undefined {
  const parsed = languageSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export default async function SetPage({ params }: SetPageProps) {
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

  const [docs, folders, relationships] = await Promise.all([
    getFlashcardsByCourseId(course._id),
    getTaxonomiesByAuthorId(user._id, "folder"),
    getTaxonomyRelationshipsByCourseId(course._id),
  ]);
  const cards = readStoredCards(docs);
  const linked = relationships.find((relationship) =>
    folders.some((folder) => folder._id === relationship.taxonomyId),
  );
  const folder = folders.find((item) => item._id === linked?.taxonomyId);
  const first = cards[0];

  return (
    <SetScreen
      courseId={course._id}
      title={course.title}
      description={course.description}
      tags={course.tags ?? []}
      coverPreset={course.coverPreset}
      coverImageUrl={course.coverImageUrl}
      folderTitle={folder?.title ?? null}
      termLanguage={languageOf(first?.termLanguage)}
      definitionLanguage={languageOf(first?.definitionLanguage)}
      studyHref={`/dashboard/flashcards/${key}/${slug}/study`}
      practiceHref={`/dashboard/flashcards/${key}/${slug}/practice`}
      editHref={`/dashboard/flashcards/${key}/edit`}
      cards={cards.map((card) => ({
        id: card.id,
        term: card.term,
        definition: card.definition,
        termExample: card.termExample,
        definitionExample: card.definitionExample,
        termLanguage: languageOf(card.termLanguage),
        definitionLanguage: languageOf(card.definitionLanguage),
        imageUrl: card.imageUrl,
        imageAlt: card.imageAlt,
        imageCredit: card.imageCredit,
      }))}
    />
  );
}
