"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/root/auth";
import type { Id } from "@/root/convex/_generated/dataModel";
import { deleteCourse, getCourseById } from "@/lib/convex/courses";
import {
  createTaxonomyRelationship,
  removeTaxonomyRelationshipByCourseAndTaxonomy,
} from "@/lib/convex/taxonomyRelationships";
import { getTaxonomiesByAuthorId, removeTaxonomy } from "@/lib/convex/taxonomies";
import { getUserByEmail } from "@/lib/convex/users";

export async function setSetInFolder(
  courseId: Id<"courses">,
  folderSlug: string,
  linked: boolean,
): Promise<{ ok: true } | { ok: false }> {
  const session = await auth();
  const email = session?.user?.email;

  if (!email) {
    return { ok: false };
  }

  const user = await getUserByEmail(email);

  if (!user?._id) {
    return { ok: false };
  }

  const [course, folders] = await Promise.all([
    getCourseById(courseId),
    getTaxonomiesByAuthorId(user._id, "folder"),
  ]);

  const folder = folders.find((item) => item.slug === folderSlug);

  if (!course || course.authorId !== user._id || !folder || folder.authorId !== user._id) {
    return { ok: false };
  }

  if (linked) {
    await createTaxonomyRelationship(course._id, folder._id);
  } else {
    await removeTaxonomyRelationshipByCourseAndTaxonomy(course._id, folder._id);
  }

  revalidatePath("/dashboard/library");
  return { ok: true };
}

export async function deleteFolder(
  folderSlug: string,
): Promise<{ ok: true } | { ok: false }> {
  const session = await auth();
  const email = session?.user?.email;

  if (!email) {
    return { ok: false };
  }

  const user = await getUserByEmail(email);

  if (!user?._id) {
    return { ok: false };
  }

  const folders = await getTaxonomiesByAuthorId(user._id, "folder");
  const folder = folders.find((item) => item.slug === folderSlug);

  if (!folder || folder.authorId !== user._id) {
    return { ok: false };
  }

  await removeTaxonomy(folder._id);
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/library");
  return { ok: true };
}

export async function deleteSet(
  courseId: Id<"courses">,
): Promise<{ ok: true } | { ok: false }> {
  const session = await auth();
  const email = session?.user?.email;

  if (!email) {
    return { ok: false };
  }

  const user = await getUserByEmail(email);

  if (!user?._id) {
    return { ok: false };
  }

  const deleted = await deleteCourse(user._id, courseId);

  if (!deleted) {
    return { ok: false };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/library");
  revalidatePath("/dashboard/progress");
  return { ok: true };
}
