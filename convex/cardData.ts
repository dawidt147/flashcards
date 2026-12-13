import { v } from "convex/values";

const languageName = v.union(v.literal("english"), v.literal("polish"));

export const languageCardData = v.object({
  kind: v.optional(v.literal("language")),
  id: v.optional(v.string()),
  term: v.string(),
  definition: v.string(),
  termLanguage: languageName,
  definitionLanguage: languageName,
  order: v.optional(v.number()),
});
