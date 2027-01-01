import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireAuth, requireCourseAccess, requireTaxonomyAccess } from "./authHelpers";

export const createTaxonomyRelationship = mutation({
  args: {
    courseId: v.id("courses"),
    taxonomyId: v.id("taxonomies"),
  },
  handler: async (ctx, args) => {
    const course = await requireCourseAccess(ctx, args.courseId, { write: true });
    const taxonomy = await requireTaxonomyAccess(ctx, args.taxonomyId);

    if (!course || !taxonomy) {
      throw new Error("Course or taxonomy not found");
    }

    if (course.authorId !== taxonomy.authorId) {
      throw new Error("Forbidden");
    }

    const existing = await ctx.db
      .query("taxonomyRelationships")
      .withIndex("byCourseId", (q) => q.eq("courseId", args.courseId))
      .filter((q) => q.eq(q.field("taxonomyId"), args.taxonomyId))
      .first();

    if (existing) {
      return existing._id;
    }

    return await ctx.db.insert("taxonomyRelationships", {
      courseId: args.courseId,
      taxonomyId: args.taxonomyId,
    });
  },
});

export const getTaxonomyRelationshipsByCourseId = query({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    const course = await requireCourseAccess(ctx, args.courseId);
    if (!course) {
      return [];
    }
    return await ctx.db
      .query("taxonomyRelationships")
      .withIndex("byCourseId", (q) => q.eq("courseId", args.courseId))
      .collect();
  },
});

export const getTaxonomyRelationshipsByTaxonomyId = query({
  args: {
    taxonomyId: v.id("taxonomies"),
  },
  handler: async (ctx, args) => {
    const taxonomy = await requireTaxonomyAccess(ctx, args.taxonomyId);
    if (!taxonomy) {
      return [];
    }
    return await ctx.db
      .query("taxonomyRelationships")
      .withIndex("byTaxonomyId", (q) => q.eq("taxonomyId", args.taxonomyId))
      .collect();
  },
});

export const removeTaxonomyRelationship = mutation({
  args: {
    relationshipId: v.id("taxonomyRelationships"),
  },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    const relationship = await ctx.db.get("taxonomyRelationships", args.relationshipId);
    if (!relationship) {
      return;
    }
    await requireCourseAccess(ctx, relationship.courseId, { write: true });
    await ctx.db.delete("taxonomyRelationships", args.relationshipId);
  },
});

export const removeTaxonomyRelationshipByCourseAndTaxonomy = mutation({
  args: {
    courseId: v.id("courses"),
    taxonomyId: v.id("taxonomies"),
  },
  handler: async (ctx, args) => {
    await requireCourseAccess(ctx, args.courseId, { write: true });
    await requireTaxonomyAccess(ctx, args.taxonomyId);

    const relationship = await ctx.db
      .query("taxonomyRelationships")
      .withIndex("byCourseId", (q) => q.eq("courseId", args.courseId))
      .filter((q) => q.eq(q.field("taxonomyId"), args.taxonomyId))
      .first();

    if (relationship) {
      await ctx.db.delete("taxonomyRelationships", relationship._id);
    }
  },
});
