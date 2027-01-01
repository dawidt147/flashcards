import { api } from "@/root/convex/_generated/api";
import type { Id } from "@/root/convex/_generated/dataModel";
import { getConvexClient } from "./client";

import type { FolderColor } from "@/types/interfaces";

export type LibraryFolder = {
  id: Id<"taxonomies">;
  slug: string;
  title: string;
  parentId: Id<"taxonomies"> | null;
  parentSlug: string | null;
  color?: FolderColor | null;
};

export type LibrarySet = {
  id: Id<"courses">;
  title: string;
  description: string;
  tags?: string[];
  coverPreset?: string;
  coverImageUrl?: string;
  termCount: number;
  creationTime: number;
  href: string;
  folderSlugs: string[];
};

export async function getAuthorLibrary(authorId: Id<"users">): Promise<{
  folders: LibraryFolder[];
  sets: LibrarySet[];
}> {
  const client = getConvexClient();

  return await client.query(api.library.getAuthorLibrary, { authorId });
}
