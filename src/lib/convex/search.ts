import { api } from "@/root/convex/_generated/api";
import type { Id } from "@/root/convex/_generated/dataModel";
import { getConvexClient } from "./client";
import type { LibraryFolder } from "./library";

export type SearchCorpusCard = {
  id: string;
  term: string;
  definition: string;
};

export type SearchCorpusSet = {
  id: Id<"courses">;
  title: string;
  description: string;
  termCount: number;
  href: string;
  folderSlugs: string[];
  cards: SearchCorpusCard[];
};

export type SearchCorpus = {
  folders: LibraryFolder[];
  sets: SearchCorpusSet[];
};

export async function getAuthorSearchCorpus(authorId: Id<"users">): Promise<SearchCorpus> {
  const client = getConvexClient();
  return await client.query(api.search.getAuthorSearchCorpus, { authorId });
}
