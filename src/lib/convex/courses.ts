import { api } from "@/root/convex/_generated/api";
import type { Id, Doc } from "@/root/convex/_generated/dataModel";
import { getConvexClient } from "./client";
import { createFlashcards, removeFlashcardsFromCourse } from "./flashcards";
import { Flashcard } from "@/types/interfaces";

export type CourseMetaOptions = {
  tags?: string[];
  coverPreset?: string;
  coverImageUrl?: string;
  coverStorageId?: Id<"_storage">;
};

export async function createCourse(
  authorId: Id<"users">,
  type: "flashcards" | "tests",
  generatedSlug: string,
  visibility: "public" | "private",
  title: string,
  description: string,
  courseData: Array<Flashcard>,
  meta?: CourseMetaOptions,
): Promise<Id<"courses">> {
  const client = getConvexClient();
  const slug = await getUniqueSlug(generatedSlug, authorId);
  const id = await client.mutation(api.courses.createCourse, {
    authorId,
    type,
    slug,
    visibility,
    title,
    description,
    ...(meta?.tags ? { tags: meta.tags } : {}),
    ...(meta?.coverPreset ? { coverPreset: meta.coverPreset } : {}),
    ...(meta?.coverImageUrl ? { coverImageUrl: meta.coverImageUrl } : {}),
    ...(meta?.coverStorageId ? { coverStorageId: meta.coverStorageId } : {}),
  });

  if (id) {
    await createFlashcards(id, courseData);
  }

  return id;
}

export async function updateCourse(
  courseId: Id<"courses">,
  authorId: Id<"users">,
  key: number,
  type: "flashcards" | "tests",
  generatedSlug: string,
  visibility: "public" | "private",
  title: string,
  description: string,
  courseData: Array<Flashcard>,
  meta?: CourseMetaOptions,
): Promise<Id<"courses">> {
  const client = getConvexClient();
  const current = await getCourseById(courseId);
  const slug =
    current?.slug === generatedSlug
      ? generatedSlug
      : await getUniqueSlug(generatedSlug, authorId);

  await client.mutation(api.courses.updateCourse, {
    key,
    slug,
    type,
    visibility,
    title,
    description,
    courseId,
    ...(meta?.tags ? { tags: meta.tags } : {}),
    ...(meta?.coverPreset ? { coverPreset: meta.coverPreset } : {}),
    ...(meta?.coverImageUrl ? { coverImageUrl: meta.coverImageUrl } : {}),
    ...(meta?.coverStorageId ? { coverStorageId: meta.coverStorageId } : {}),
  });
  await removeFlashcardsFromCourse(courseId);

  if (courseData.length > 0) {
    await createFlashcards(courseId, courseData);
  }

  return courseId;
}

export async function courseSlugExists(
  slug: string,
  userId: Id<"users">,
): Promise<boolean> {
  const client = getConvexClient();

  return await client.query(api.courses.courseSlugExists, {
    slug,
    userId,
  });
}

export async function getCourseById(
  courseId: Id<"courses">,
): Promise<Doc<"courses"> | null> {
  const client = getConvexClient();

  return await client.query(api.courses.getCourseById, {
    courseId,
  });
}

export async function getCourseByKey(
  key: number,
): Promise<Doc<"courses"> | null> {
  const client = getConvexClient();

  return await client.query(api.courses.getCourseByKey, {
    key,
  });
}

export async function getUniqueSlug(
  slug: string,
  authorId: Id<"users">,
): Promise<string> {
  const baseSlug = slug;
  let finalSlug = baseSlug;
  let counter = 1;

  while (await courseSlugExists(finalSlug, authorId)) {
    finalSlug = `${baseSlug}-${counter}`;
    counter++;
  }

  return finalSlug;
}

export async function getUserCourses(
  userId: Id<"users">,
): Promise<Array<Doc<"courses"> | null>> {
  const client = getConvexClient();

  return await client.query(api.courses.getUserCourses, {
    userId,
  });
}

export async function deleteCourse(
  authorId: Id<"users">,
  courseId: Id<"courses">,
): Promise<boolean> {
  const client = getConvexClient();

  return await client.mutation(api.courses.deleteCourse, {
    authorId,
    courseId,
  });
}
