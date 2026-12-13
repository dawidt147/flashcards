"use server";

import { redirect } from "next/navigation";
import { auth } from "@/root/auth";
import { getUserByEmail } from "@/lib/convex/users";
import {
  addUserMetaRow,
  getUserMeta,
  removeUserMeta,
} from "@/lib/convex/userMeta";
import { languageSchema } from "@/types/interfaces";
import type { Id } from "@/root/convex/_generated/dataModel";

export type OnboardingState = {
  error?: "unauthorized" | "name" | "language" | "sameLanguage";
};

async function currentUserId() {
  const session = await auth();
  const email = session?.user?.email;

  if (!email) {
    return null;
  }

  const user = await getUserByEmail(email);
  return user?._id ?? null;
}

async function upsertMeta(userId: Id<"users">, name: string, value: string) {
  const existing = await getUserMeta(userId, name);

  if (existing) {
    await removeUserMeta(userId, name);
  }

  await addUserMetaRow(userId, name, value);
}

export async function completeOnboarding(
  _prev: OnboardingState | undefined,
  formData: FormData,
): Promise<OnboardingState> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "unauthorized" };
  }

  const displayName = String(formData.get("displayName") ?? "").trim();
  const native = languageSchema.safeParse(formData.get("nativeLanguage"));
  const learning = languageSchema.safeParse(formData.get("learningLanguage"));

  if (displayName.length < 1 || displayName.length > 80) {
    return { error: "name" };
  }

  if (!native.success || !learning.success) {
    return { error: "language" };
  }

  if (native.data === learning.data) {
    return { error: "sameLanguage" };
  }

  await upsertMeta(userId, "displayName", displayName);
  await upsertMeta(userId, "nativeLanguage", native.data);
  await upsertMeta(userId, "learningLanguage", learning.data);
  await removeUserMeta(userId, "needsOnboarding");
  redirect("/dashboard");
}

export async function skipOnboarding() {
  const userId = await currentUserId();

  if (!userId) {
    redirect("/login");
  }

  await removeUserMeta(userId, "needsOnboarding");
  redirect("/dashboard");
}
