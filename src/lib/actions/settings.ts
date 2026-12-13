"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcrypt";
import { auth } from "@/root/auth";
import { getUserByEmail, updatePassword, updateUsername } from "@/lib/convex/users";
import { addUserMetaRow, getUserMeta, removeUserMeta } from "@/lib/convex/userMeta";
import { languageSchema, type Language } from "@/types/interfaces";
import type { Id } from "@/root/convex/_generated/dataModel";

async function currentUser() {
  const session = await auth();
  const email = session?.user?.email;

  if (!email) {
    return null;
  }

  return await getUserByEmail(email);
}

async function upsertMeta(userId: Id<"users">, name: string, value: string) {
  const existing = await getUserMeta(userId, name);

  if (existing) {
    await removeUserMeta(userId, name);
  }

  await addUserMetaRow(userId, name, value);
}

export async function saveProfile(input: {
  displayName: string;
  userName: string;
}): Promise<{ ok: true } | { ok: false; error: "unauthorized" | "name" | "username" | "taken" }> {
  const user = await currentUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const displayName = input.displayName.trim();
  const userName = input.userName.trim();

  if (displayName.length < 1 || displayName.length > 80) {
    return { ok: false, error: "name" };
  }

  if (userName.length < 5 || userName.length > 80 || /\s/.test(userName)) {
    return { ok: false, error: "username" };
  }

  const savedName = await updateUsername(user._id, userName);

  if (!savedName) {
    return { ok: false, error: "taken" };
  }

  await upsertMeta(user._id, "displayName", displayName);
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}

export async function saveLanguages(input: {
  nativeLanguage: string;
  learningLanguage: string;
}): Promise<{ ok: true } | { ok: false; error: "unauthorized" | "language" | "sameLanguage" }> {
  const user = await currentUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const native = languageSchema.safeParse(input.nativeLanguage);
  const learning = languageSchema.safeParse(input.learningLanguage);

  if (!native.success || !learning.success) {
    return { ok: false, error: "language" };
  }

  if (native.data === learning.data) {
    return { ok: false, error: "sameLanguage" };
  }

  await upsertMeta(user._id, "nativeLanguage", native.data);
  await upsertMeta(user._id, "learningLanguage", learning.data);
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}

export async function changePassword(input: {
  currentPassword: string;
  nextPassword: string;
}): Promise<{ ok: true } | { ok: false; error: "unauthorized" | "current" | "next" | "save" }> {
  const user = await currentUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  if (input.nextPassword.length < 6) {
    return { ok: false, error: "next" };
  }

  const matches = await bcrypt.compare(input.currentPassword, user.password);

  if (!matches) {
    return { ok: false, error: "current" };
  }

  const hash = await bcrypt.hash(input.nextPassword, 10);
  const saved = await updatePassword(user._id, hash);

  if (!saved) {
    return { ok: false, error: "save" };
  }

  return { ok: true };
}

export type SettingsAccount = {
  email: string;
  userName: string;
  displayName: string;
  nativeLanguage: Language;
  learningLanguage: Language;
  source: string;
};

export async function getSettingsAccount(): Promise<SettingsAccount | null> {
  const user = await currentUser();

  if (!user) {
    return null;
  }

  const [displayName, nativeLanguage, learningLanguage, source] = await Promise.all([
    getUserMeta(user._id, "displayName"),
    getUserMeta(user._id, "nativeLanguage"),
    getUserMeta(user._id, "learningLanguage"),
    getUserMeta(user._id, "source"),
  ]);

  const native = languageSchema.safeParse(nativeLanguage?.value);
  const learning = languageSchema.safeParse(learningLanguage?.value);

  return {
    email: user.email,
    userName: user.userName,
    displayName: displayName?.value ?? "",
    nativeLanguage: native.success ? native.data : "english",
    learningLanguage: learning.success ? learning.data : "polish",
    source: source?.value ?? "credentials",
  };
}
