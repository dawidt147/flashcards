"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/root/auth";
import { saveStudySettings, type StudySettingsValue } from "@/lib/convex/studySettings";
import { getUserByEmail } from "@/lib/convex/users";

export async function setAppLocale(locale: "en" | "pl"): Promise<{ ok: boolean }> {
  if (locale !== "en" && locale !== "pl") {
    return { ok: false };
  }

  const store = await cookies();
  store.set("locale", locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateStudySettings(
  input: StudySettingsValue,
): Promise<{ ok: boolean }> {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;
  if (!user?._id) {
    return { ok: false };
  }

  await saveStudySettings({
    userId: user._id,
    cardsPerLesson: input.cardsPerLesson,
    newCardsPerLesson: input.newCardsPerLesson,
    defaultPromptSide: input.defaultPromptSide,
    showIntervalPreviews: input.showIntervalPreviews,
    requeueAgain: input.requeueAgain,
    targetRetention: input.targetRetention,
  });

  revalidatePath("/dashboard/settings/study");
  revalidatePath("/dashboard/review");
  return { ok: true };
}
