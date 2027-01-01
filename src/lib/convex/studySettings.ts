import { api } from "@/root/convex/_generated/api";
import type { Id } from "@/root/convex/_generated/dataModel";
import { getConvexClient } from "./client";

export type StudySettingsValue = {
  cardsPerLesson: number;
  newCardsPerLesson: number;
  defaultPromptSide: "term" | "definition";
  showIntervalPreviews: boolean;
  requeueAgain: boolean;
  targetRetention: number;
};

export async function getStudySettings(userId: Id<"users">): Promise<StudySettingsValue> {
  return await getConvexClient().query(api.studySettings.getStudySettings, { userId });
}

export async function saveStudySettings(
  input: StudySettingsValue & { userId: Id<"users"> },
) {
  return await getConvexClient().mutation(api.studySettings.saveStudySettings, input);
}
