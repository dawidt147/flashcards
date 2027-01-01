import { Suspense } from "react";
import { auth } from "@/root/auth";
import { SearchScreen } from "@/features/search/search-screen";
import { getAuthorSearchCorpus } from "@/lib/convex/search";
import { getUserByEmail } from "@/lib/convex/users";
import { flattenFolderTree } from "@/lib/folders/tree";
import type { SearchSet } from "@/lib/search";
import type { Folder } from "@/types/interfaces";

export default async function SearchPage() {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;
  const corpus = user?._id ? await getAuthorSearchCorpus(user._id) : { folders: [], sets: [] };

  const folders: Folder[] = corpus.folders.map((folder) => ({
    id: folder.id,
    slug: folder.slug,
    title: folder.title,
    parentId: folder.parentId,
    parentSlug: folder.parentSlug,
  }));

  const pathBySlug = new Map(
    flattenFolderTree(folders).map((entry) => [entry.folder.slug, entry.pathLabel]),
  );

  const sets: SearchSet[] = corpus.sets.map((set) => ({
    id: set.id,
    title: set.title,
    description: set.description,
    href: set.href,
    termCount: set.termCount,
    folderSlugs: set.folderSlugs,
    folderTitle:
      set.folderSlugs.map((slug) => pathBySlug.get(slug)).find((label) => Boolean(label)) ?? null,
    cards: set.cards,
  }));

  return (
    <Suspense>
      <SearchScreen sets={sets} folders={folders} />
    </Suspense>
  );
}
