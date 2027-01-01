import { query } from "./_generated/server";
import { v } from "convex/values";
import { requireServerOrUser } from "./authHelpers";

export const getAuthorSearchCorpus = query({
  args: {
    authorId: v.id("users"),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.authorId);
    const [courses, folders] = await Promise.all([
      ctx.db
        .query("courses")
        .withIndex("byAuthorId", (q) => q.eq("authorId", args.authorId))
        .collect(),
      ctx.db
        .query("taxonomies")
        .withIndex("byAuthorIdAndType", (q) =>
          q.eq("authorId", args.authorId).eq("type", "folder"),
        )
        .collect(),
    ]);

    const folderSlugById = new Map(folders.map((folder) => [folder._id, folder.slug]));
    const flashcardCourses = courses.filter((course) => course.type === "flashcards");

    const sets = await Promise.all(
      flashcardCourses.map(async (course) => {
        const [cardDocs, links] = await Promise.all([
          ctx.db
            .query("flashcards")
            .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
            .collect(),
          ctx.db
            .query("taxonomyRelationships")
            .withIndex("byCourseId", (q) => q.eq("courseId", course._id))
            .collect(),
        ]);

        const folderSlugs = links
          .map((link) => folderSlugById.get(link.taxonomyId))
          .filter((slug): slug is string => Boolean(slug));

        const cards = cardDocs
          .map((doc, index) => ({
            id: doc._id,
            term: typeof doc.data.term === "string" ? doc.data.term : "",
            definition: typeof doc.data.definition === "string" ? doc.data.definition : "",
            order: typeof doc.data.order === "number" ? doc.data.order : index,
            created: doc._creationTime,
          }))
          .sort((a, b) => a.order - b.order || a.created - b.created)
          .map(({ id, term, definition }) => ({ id, term, definition }));

        return {
          id: course._id,
          title: course.title,
          description: course.description,
          termCount: cards.length,
          href: course.permalink,
          folderSlugs,
          cards,
        };
      }),
    );

    return {
      folders: folders.map((folder) => ({
        id: folder._id,
        slug: folder.slug,
        title: folder.title,
        parentId: folder.parentId ?? null,
        parentSlug: folder.parentId ? (folderSlugById.get(folder.parentId) ?? null) : null,
      })),
      sets,
    };
  },
});
