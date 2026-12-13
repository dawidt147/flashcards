import { Suspense } from "react";
import { auth } from "@/root/auth";
import { SearchScreen, type SearchSet } from "@/features/search/search-screen";
import { readStoredCards } from "@/lib/flashcards/read";
import { getFlashcardsByCourseId } from "@/lib/convex/flashcards";
import { getAuthorLibrary } from "@/lib/convex/library";
import { getUserByEmail } from "@/lib/convex/users";

export default async function SearchPage() {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;
  const library = user?._id ? await getAuthorLibrary(user._id) : { folders: [], sets: [] };
  const folderTitle = new Map(library.folders.map((folder) => [folder.slug, folder.title]));
  const sets: SearchSet[] = await Promise.all(
    library.sets.map(async (set) => {
      const cards = readStoredCards(await getFlashcardsByCourseId(set.id));
      return {
        id: set.id,
        title: set.title,
        description: set.description,
        href: set.href,
        termCount: set.termCount,
        folderTitle:
          set.folderSlugs.map((slug) => folderTitle.get(slug)).find((title) => title) ?? null,
        cards: cards.map((card) => ({
          id: card.id,
          term: card.term,
          definition: card.definition,
        })),
      };
    }),
  );

  return (
    <Suspense>
      <SearchScreen sets={sets} />
    </Suspense>
  );
}
