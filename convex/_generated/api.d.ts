/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as agentLibrary from "../agentLibrary.js";
import type * as authHelpers from "../authHelpers.js";
import type * as avatars from "../avatars.js";
import type * as cardData from "../cardData.js";
import type * as counters from "../counters.js";
import type * as courses from "../courses.js";
import type * as crons from "../crons.js";
import type * as flashcards from "../flashcards.js";
import type * as fsrs from "../fsrs.js";
import type * as http from "../http.js";
import type * as library from "../library.js";
import type * as mcp from "../mcp.js";
import type * as media from "../media.js";
import type * as mobile from "../mobile.js";
import type * as mobileAuth from "../mobileAuth.js";
import type * as mobileAuthNode from "../mobileAuthNode.js";
import type * as notes from "../notes.js";
import type * as options from "../options.js";
import type * as reminders from "../reminders.js";
import type * as remindersNode from "../remindersNode.js";
import type * as reviewSchedule from "../reviewSchedule.js";
import type * as reviews from "../reviews.js";
import type * as search from "../search.js";
import type * as studySettings from "../studySettings.js";
import type * as taxonomies from "../taxonomies.js";
import type * as taxonomyRelationships from "../taxonomyRelationships.js";
import type * as userMeta from "../userMeta.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  agentLibrary: typeof agentLibrary;
  authHelpers: typeof authHelpers;
  avatars: typeof avatars;
  cardData: typeof cardData;
  counters: typeof counters;
  courses: typeof courses;
  crons: typeof crons;
  flashcards: typeof flashcards;
  fsrs: typeof fsrs;
  http: typeof http;
  library: typeof library;
  mcp: typeof mcp;
  media: typeof media;
  mobile: typeof mobile;
  mobileAuth: typeof mobileAuth;
  mobileAuthNode: typeof mobileAuthNode;
  notes: typeof notes;
  options: typeof options;
  reminders: typeof reminders;
  remindersNode: typeof remindersNode;
  reviewSchedule: typeof reviewSchedule;
  reviews: typeof reviews;
  search: typeof search;
  studySettings: typeof studySettings;
  taxonomies: typeof taxonomies;
  taxonomyRelationships: typeof taxonomyRelationships;
  userMeta: typeof userMeta;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  mcp: import("@convex-dev/mcp/_generated/component.js").ComponentApi<"mcp">;
};
