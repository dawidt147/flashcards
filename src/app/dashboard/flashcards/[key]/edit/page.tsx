import { Suspense } from "react";
import { notFound } from "next/navigation";
import { auth } from "@/root/auth";
import { EditorScreen } from "@/features/editor/editor-screen";
import { readStoredCards } from "@/lib/flashcards/read";
import { getCourseByKey } from "@/lib/convex/courses";
import { getFlashcardsByCourseId } from "@/lib/convex/flashcards";
import { getTaxonomyRelationshipsByCourseId } from "@/lib/convex/taxonomyRelationships";
import { getTaxonomiesByAuthorId } from "@/lib/convex/taxonomies";
import { getUserByEmail } from "@/lib/convex/users";
import { languageSchema, type Language } from "@/types/interfaces";

type EditSetPageProps = {
  params: Promise<{
    key: string;
  }>;
};

function languageOr(value: string | undefined, fallback: Language): Language {
  const parsed = languageSchema.safeParse(value);
  return parsed.success ? parsed.data : fallback;
}

export default async function EditSetPage({ params }: EditSetPageProps) {
  const { key: keyParam } = await params;
  const key = Number(keyParam);

  if (!Number.isInteger(key) || key <= 0) {
    notFound();
  }

  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;
  const course = await getCourseByKey(key);

  if (!user?._id || !course || course.type !== "flashcards" || course.authorId !== user._id) {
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
    <Suspense>
      <EditorScreen
        mode="edit"
        courseId={course._id}
        permalink={course.permalink}
        title={course.title}
        description={course.description}
        visibility={course.visibility}
        termLanguage={languageOr(first?.termLanguage, "polish")}
        definitionLanguage={languageOr(first?.definitionLanguage, "english")}
        folderSlug={folder?.slug ?? null}
        tags={course.tags ?? []}
        coverPreset={course.coverPreset ?? "grid"}
        coverImageUrl={course.coverImageUrl}
        coverStorageId={course.coverStorageId}
        folders={folders.map((item) => ({
          slug: item.slug,
          title: item.title,
          parentSlug: item.parentId
            ? (folders.find((f) => f._id === item.parentId)?.slug ?? null)
            : null,
        }))}
        cards={cards.map((card) => ({
          id: card.id,
          term: card.term,
          definition: card.definition,
          termExample: card.termExample,
          definitionExample: card.definitionExample,
          imageUrl: card.imageUrl,
          imageStorageId: card.imageStorageId,
          imageAlt: card.imageAlt,
          imageCredit: card.imageCredit,
        }))}
      />
    </Suspense>
  );
}
