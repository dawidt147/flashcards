"use server";

import { revalidatePath } from "next/cache";
import { createTaxonomy, getTaxonomiesByAuthorId } from "@/lib/convex/taxonomies";
import type { Id } from "@/root/convex/_generated/dataModel";
import { getUserByEmail } from "@/lib/convex/users";
import { auth } from "@/root/auth";
import { slugify } from "@/lib/utils/string";
import { z } from "zod";
import { Folder } from "@/types/interfaces";

export type SubmitFolderCreateState = {
  error?: string;
  success: boolean;
  taxonomyId?: Id<"taxonomies">;
};

const folderColorSchema = z.enum(["mint", "cyan", "violet", "amber", "rose"]);

const taxonomySchema = z.object({
  title: z.string().trim().min(1, "Name is required"),
  description: z.string().default(""),
  type: z.enum(["folder"]),
  slug: z.string().min(1, "Slug is required"),
  color: folderColorSchema.optional(),
});

export async function createFolder(
  _prevState: SubmitFolderCreateState | undefined,
  formData: FormData,
): Promise<SubmitFolderCreateState> {
  const session = await auth();

  if (!session?.user) {
    return { error: "Unauthorized", success: false };
  }

  const user = await getUserByEmail(session.user.email as string);
  const title = String(formData.get("title") ?? "");
  const parentSlug = String(formData.get("parentSlug") ?? "").trim();
  const rawColor = String(formData.get("color") ?? "").trim();

  const parsed = taxonomySchema.safeParse({
    title,
    description: formData.get("description") ?? "",
    type: "folder",
    slug: slugify(title),
    color: rawColor || undefined,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid form",
      success: false,
    };
  }

  if (!user?._id) {
    return { error: "InvalidUser", success: false };
  }

  let parentId: Id<"taxonomies"> | undefined;
  if (parentSlug) {
    const existing = await getTaxonomiesByAuthorId(user._id, "folder");
    const parent = existing.find((folder) => folder.slug === parentSlug);
    if (!parent) {
      return { error: "Parent folder not found.", success: false };
    }
    parentId = parent._id;
  }

  try {
    const taxonomyId = await createTaxonomy(
      user._id,
      parsed.data.type,
      parsed.data.slug,
      parsed.data.title,
      parsed.data.description,
      parentId,
      parsed.data.color,
    );

    revalidatePath("/dashboard", "layout");
    return { success: true, taxonomyId };
  } catch (error) {
    return {
      error: `Creating folder failed: ${error instanceof Error ? error.message : String(error)}`,
      success: false,
    };
  }
}

export async function getFolders(): Promise<Array<Folder>> {
  const session = await auth();
  const userEmail = session?.user?.email ?? "";
  const user = await getUserByEmail(userEmail);

  if (!user?._id) {
    return [];
  }

  const folders = await getTaxonomiesByAuthorId(user._id, "folder");
  const slugById = new Map(folders.map((folder) => [folder._id, folder.slug]));
  const items: Array<Folder> = [];

  for (const folder of folders) {
    if (!folder) {
      continue;
    }

    items.push({
      id: folder._id,
      title: folder.title,
      slug: folder.slug,
      parentId: folder.parentId ?? null,
      parentSlug: folder.parentId ? (slugById.get(folder.parentId) ?? null) : null,
      color: folder.color ?? null,
    });
  }

  return items;
}
