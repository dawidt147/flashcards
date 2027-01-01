import { api } from "@/root/convex/_generated/api";
import type { Id } from "@/root/convex/_generated/dataModel";
import { getConvexClient } from "./client";

export async function generateAvatarUploadUrl(): Promise<string> {
  return await getConvexClient().mutation(api.avatars.generateUploadUrl, {});
}

export async function saveUploadedAvatar(
  userId: Id<"users">,
  storageId: Id<"_storage">,
): Promise<{ url: string }> {
  return await getConvexClient().mutation(api.avatars.saveUploadedAvatar, {
    userId,
    storageId,
  });
}

export async function syncGoogleAvatar(
  userId: Id<"users">,
  pictureUrl: string,
): Promise<{ url: string | null }> {
  return await getConvexClient().mutation(api.avatars.syncGoogleAvatar, {
    userId,
    pictureUrl,
  });
}

export async function resetAvatar(
  userId: Id<"users">,
  mode: "google" | "initials",
): Promise<{ url: string | null; source: string }> {
  return await getConvexClient().mutation(api.avatars.resetAvatar, {
    userId,
    mode,
  });
}
