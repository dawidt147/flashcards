import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { languageCardData } from "./cardData";

// Define a messages table with an index.
export default defineSchema({
  counters: defineTable({
    name: v.string(),
    value: v.number(),
  }).index("byName", ["name"]),

  courses: defineTable({
    key: v.number(),
    authorId: v.id("users"),
    type: v.union(v.literal("flashcards"), v.literal("tests")),
    slug: v.string(),
    permalink: v.string(),
    visibility: v.union(v.literal("public"), v.literal("private")),
    title: v.string(),
    description: v.string(),
    tags: v.optional(v.array(v.string())),
    coverPreset: v.optional(v.string()),
    coverImageUrl: v.optional(v.string()),
    coverStorageId: v.optional(v.id("_storage")),
  })
    .index("bySlug", ["slug"])
    .index("byAuthorId", ["authorId"])
    .index("byKey", ["key"]),

  flashcards: defineTable({
    courseId: v.id("courses"),
    //templateId: v.id("templates"),
    data: languageCardData,
  }).index("byCourseId", ["courseId"]),

  notes: defineTable({
    authorId: v.id("users"),
    slug: v.string(),
    title: v.string(),
    titleSecondary: v.string(),
    primaryLanguage: v.union(v.literal("english"), v.literal("polish")),
    secondaryLanguage: v.union(v.literal("english"), v.literal("polish")),
    folderId: v.optional(v.id("taxonomies")),
    tags: v.optional(v.array(v.string())),
    updatedAt: v.number(),
    readAt: v.optional(v.number()),
  })
    .index("byAuthorId", ["authorId"])
    .index("byAuthorIdAndSlug", ["authorId", "slug"])
    .index("byAuthorIdAndFolderId", ["authorId", "folderId"]),

  noteParagraphs: defineTable({
    noteId: v.id("notes"),
    order: v.number(),
    type: v.optional(
      v.union(
        v.literal("heading"),
        v.literal("paragraph"),
        v.literal("quote"),
        v.literal("code"),
        v.literal("image"),
      ),
    ),
    primary: v.string(),
    secondary: v.string(),
    language: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    imageStorageId: v.optional(v.id("_storage")),
    imageCredit: v.optional(v.string()),
  }).index("byNoteId", ["noteId"]),

  reviews: defineTable({
    userId: v.id("users"),
    courseId: v.id("courses"),
    cardId: v.string(),
    term: v.string(),
    grade: v.union(
      v.literal("again"),
      v.literal("hard"),
      v.literal("good"),
      v.literal("easy"),
    ),
    sessionId: v.string(),
    elapsedMs: v.number(),
  })
    .index("byUserId", ["userId"])
    .index("byUserIdAndSessionId", ["userId", "sessionId"]),

  cardStates: defineTable({
    userId: v.id("users"),
    courseId: v.id("courses"),
    cardId: v.string(),
    dueAt: v.number(),
    stability: v.number(),
    difficulty: v.number(),
    scheduledDays: v.number(),
    learningSteps: v.number(),
    reps: v.number(),
    lapses: v.number(),
    state: v.number(),
    lastReviewAt: v.optional(v.number()),
  })
    .index("byUserIdAndDueAt", ["userId", "dueAt"])
    .index("byUserIdAndCardId", ["userId", "cardId"])
    .index("byUserIdAndCourseId", ["userId", "courseId"]),

  options: defineTable({
    name: v.string(),
    value: v.string(),
  }).index("byOption", ["name"]),

  taxonomies: defineTable({
    authorId: v.id("users"),
    type: v.string(),
    slug: v.string(),
    title: v.string(),
    description: v.string(),
    parentId: v.optional(v.id("taxonomies")),
    color: v.optional(
      v.union(
        v.literal("mint"),
        v.literal("cyan"),
        v.literal("violet"),
        v.literal("amber"),
        v.literal("rose"),
      ),
    ),
  })
    .index("byAuthorId", ["authorId"])
    .index("byAuthorIdAndType", ["authorId", "type"])
    .index("byAuthorIdAndParentId", ["authorId", "parentId"])
    .index("bySlug", ["slug"]),

  taxonomyRelationships: defineTable({
    courseId: v.id("courses"),
    taxonomyId: v.id("taxonomies"),
  })
    .index("byCourseId", ["courseId"])
    .index("byTaxonomyId", ["taxonomyId"]),

  templates: defineTable({
    authorId: v.id("users"),
    courseType: v.string(),
    title: v.string(),
    fields: v.any(),
  }),

  tests: defineTable({
    courseId: v.id("courses"),
    templateId: v.id("templates"),
    data: v.any(),
  }),

  users: defineTable({
    userName: v.string(),
    password: v.string(),
    email: v.string(),
    status: v.string(),
  })
    .index("byEmail", ["email"])
    .index("byUsername", ["userName"]),

  userMeta: defineTable({
    userId: v.id("users"),
    name: v.string(),
    value: v.string(),
  })
    .index("byUserMeta", ["userId", "name"])
    .index("byNameAndValue", ["name", "value"]),

  pushDevices: defineTable({
    userId: v.id("users"),
    platform: v.union(v.literal("web"), v.literal("ios")),
    endpoint: v.string(),
    p256dh: v.optional(v.string()),
    auth: v.optional(v.string()),
    label: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("byUserId", ["userId"])
    .index("byUserIdAndEndpoint", ["userId", "endpoint"]),

  reminderSettings: defineTable({
    userId: v.id("users"),
    enabled: v.boolean(),
    reminderHour: v.number(),
    timezone: v.string(),
    streakSaver: v.boolean(),
    lastNotifiedDay: v.optional(v.string()),
    lastStreakNotifiedDay: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("byUserId", ["userId"])
    .index("byEnabled", ["enabled"]),

  studySettings: defineTable({
    userId: v.id("users"),
    cardsPerLesson: v.number(),
    newCardsPerLesson: v.number(),
    defaultPromptSide: v.union(v.literal("term"), v.literal("definition")),
    showIntervalPreviews: v.boolean(),
    requeueAgain: v.boolean(),
    targetRetention: v.number(),
    updatedAt: v.number(),
  }).index("byUserId", ["userId"]),
});
