"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcrypt";
import { auth } from "@/root/auth";
import { getUserByEmail, updatePassword, updateUsername } from "@/lib/convex/users";
import { addUserMetaRow, getUserMeta, removeUserMeta } from "@/lib/convex/userMeta";
import {
  generateAvatarUploadUrl,
  resetAvatar,
  saveUploadedAvatar,
} from "@/lib/convex/avatars";
import { languageSchema, type Language } from "@/types/interfaces";
import type { Id } from "@/root/convex/_generated/dataModel";

const AVATAR_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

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

export async function uploadAvatar(formData: FormData): Promise<
  | { ok: true; avatarUrl: string }
  | { ok: false; error: "unauthorized" | "avatarType" | "avatarSize" | "avatarUpload" }
> {
  const user = await currentUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "avatarUpload" };
  }

  if (!AVATAR_MIME_TYPES.has(file.type)) {
    return { ok: false, error: "avatarType" };
  }

  if (file.size > MAX_AVATAR_BYTES) {
    return { ok: false, error: "avatarSize" };
  }

  try {
    const uploadUrl = await generateAvatarUploadUrl();
    const uploadResponse = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": file.type },
      body: await file.arrayBuffer(),
    });

    if (!uploadResponse.ok) {
      return { ok: false, error: "avatarUpload" };
    }

    const body = (await uploadResponse.json()) as { storageId?: Id<"_storage"> };
    if (!body.storageId) {
      return { ok: false, error: "avatarUpload" };
    }

    const saved = await saveUploadedAvatar(user._id, body.storageId);
    revalidatePath("/dashboard", "layout");
    return { ok: true, avatarUrl: saved.url };
  } catch {
    return { ok: false, error: "avatarUpload" };
  }
}

export async function resetUserAvatar(
  mode: "google" | "initials",
): Promise<{ ok: true; avatarUrl: string | null } | { ok: false; error: "unauthorized" | "avatarUpload" }> {
  const user = await currentUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  try {
    const result = await resetAvatar(user._id, mode);
    revalidatePath("/dashboard", "layout");
    return { ok: true, avatarUrl: result.url };
  } catch {
    return { ok: false, error: "avatarUpload" };
  }
}

export type SettingsAccount = {
  email: string;
  userName: string;
  displayName: string;
  nativeLanguage: Language;
  learningLanguage: Language;
  source: string;
  avatarUrl: string | null;
  googleAvatarUrl: string | null;
};

export async function getSettingsAccount(): Promise<SettingsAccount | null> {
  const session = await auth();
  const email = session?.user?.email;
  const user = email ? await getUserByEmail(email) : null;

  if (!user) {
    return null;
  }

  const [
    displayName,
    nativeLanguage,
    learningLanguage,
    source,
    avatarUrl,
    googleAvatarUrl,
    avatarSource,
  ] = await Promise.all([
    getUserMeta(user._id, "displayName"),
    getUserMeta(user._id, "nativeLanguage"),
    getUserMeta(user._id, "learningLanguage"),
    getUserMeta(user._id, "source"),
    getUserMeta(user._id, "avatarUrl"),
    getUserMeta(user._id, "googleAvatarUrl"),
    getUserMeta(user._id, "avatarSource"),
  ]);

  const native = languageSchema.safeParse(nativeLanguage?.value);
  const learning = languageSchema.safeParse(learningLanguage?.value);
  const resolvedGoogleAvatar =
    googleAvatarUrl?.value ??
    (source?.value === "google" ? (session?.user?.image ?? null) : null);
  const resolvedAvatar =
    avatarUrl?.value ??
    (avatarSource?.value === "initials" ? null : resolvedGoogleAvatar);

  return {
    email: user.email,
    userName: user.userName,
    displayName: displayName?.value ?? "",
    nativeLanguage: native.success ? native.data : "english",
    learningLanguage: learning.success ? learning.data : "polish",
    source: source?.value ?? "credentials",
    avatarUrl: resolvedAvatar,
    googleAvatarUrl: resolvedGoogleAvatar,
  };
}
