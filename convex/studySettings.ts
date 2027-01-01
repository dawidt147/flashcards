import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { requireAuth, requireServerOrUser } from "./authHelpers";

export type StudySettingsValue = {
  cardsPerLesson: number;
  newCardsPerLesson: number;
  defaultPromptSide: "term" | "definition";
  showIntervalPreviews: boolean;
  requeueAgain: boolean;
  targetRetention: number;
};

export const DEFAULT_STUDY_SETTINGS: StudySettingsValue = {
  cardsPerLesson: 20,
  newCardsPerLesson: 10,
  defaultPromptSide: "term",
  showIntervalPreviews: true,
  requeueAgain: true,
  targetRetention: 0.9,
};

function clampRetention(value: number) {
  if (value <= 0.86) return 0.85;
  if (value >= 0.94) return 0.95;
  return 0.9;
}

export async function readStudySettings(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
): Promise<StudySettingsValue> {
  const row = await ctx.db
    .query("studySettings")
    .withIndex("byUserId", (q) => q.eq("userId", userId))
    .first();

  if (!row) {
    return DEFAULT_STUDY_SETTINGS;
  }

  return {
    cardsPerLesson: row.cardsPerLesson,
    newCardsPerLesson: row.newCardsPerLesson,
    defaultPromptSide: row.defaultPromptSide,
    showIntervalPreviews: row.showIntervalPreviews,
    requeueAgain: row.requeueAgain,
    targetRetention: row.targetRetention,
  };
}

async function writeStudySettings(
  ctx: MutationCtx,
  userId: Id<"users">,
  input: StudySettingsValue,
) {
  const cardsPerLesson = Math.max(5, Math.min(100, Math.round(input.cardsPerLesson)));
  const newCardsPerLesson = Math.max(0, Math.min(cardsPerLesson, Math.round(input.newCardsPerLesson)));
  const targetRetention = clampRetention(input.targetRetention);
  const now = Date.now();

  const existing = await ctx.db
    .query("studySettings")
    .withIndex("byUserId", (q) => q.eq("userId", userId))
    .first();

  const payload = {
    cardsPerLesson,
    newCardsPerLesson,
    defaultPromptSide: input.defaultPromptSide,
    showIntervalPreviews: Boolean(input.showIntervalPreviews),
    requeueAgain: Boolean(input.requeueAgain),
    targetRetention,
    updatedAt: now,
  };

  if (existing) {
    await ctx.db.patch("studySettings", existing._id, payload);
  } else {
    await ctx.db.insert("studySettings", { userId, ...payload });
  }

  return { ok: true as const };
}

export const getStudySettings = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    return await readStudySettings(ctx, args.userId);
  },
});

export const saveStudySettings = mutation({
  args: {
    userId: v.id("users"),
    cardsPerLesson: v.number(),
    newCardsPerLesson: v.number(),
    defaultPromptSide: v.union(v.literal("term"), v.literal("definition")),
    showIntervalPreviews: v.boolean(),
    requeueAgain: v.boolean(),
    targetRetention: v.number(),
  },
  handler: async (ctx, args) => {
    await requireServerOrUser(ctx, args.userId);
    return await writeStudySettings(ctx, args.userId, args);
  },
});

export const getMobileStudySettings = query({
  args: {},
  handler: async (ctx) => {
    const identity = await requireAuth(ctx);
    return await readStudySettings(ctx, identity.subject as Id<"users">);
  },
});

export const saveMobileStudySettings = mutation({
  args: {
    cardsPerLesson: v.number(),
    newCardsPerLesson: v.number(),
    defaultPromptSide: v.union(v.literal("term"), v.literal("definition")),
    showIntervalPreviews: v.boolean(),
    requeueAgain: v.boolean(),
    targetRetention: v.number(),
  },
  handler: async (ctx, args) => {
    const identity = await requireAuth(ctx);
    return await writeStudySettings(ctx, identity.subject as Id<"users">, args);
  },
});
