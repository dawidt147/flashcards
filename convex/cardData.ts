import { v } from "convex/values";

const languageName = v.union(v.literal("english"), v.literal("polish"));

export const languageCardData = v.object({
  kind: v.optional(v.literal("language")),
  id: v.optional(v.string()),
  term: v.string(),
  definition: v.string(),
  termExample: v.optional(v.string()),
  definitionExample: v.optional(v.string()),
  termLanguage: languageName,
  definitionLanguage: languageName,
  order: v.optional(v.number()),
  imageUrl: v.optional(v.string()),
  imageStorageId: v.optional(v.id("_storage")),
  imageAlt: v.optional(v.string()),
  imageCredit: v.optional(v.string()),
});
