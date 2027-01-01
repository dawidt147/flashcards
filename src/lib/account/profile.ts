import { getUserByEmail } from "@/lib/convex/users";
import { getUserMeta } from "@/lib/convex/userMeta";

const languageLabels: Record<string, string> = {
  english: "EN",
  polish: "PL",
};

export type AccountProfile = {
  needsOnboarding: boolean;
  displayName: string | null;
  subtitle: string | null;
  avatarUrl: string | null;
  avatarSource: string | null;
};

export function languagePair(
  native: string | null | undefined,
  learning: string | null | undefined,
) {
  const from = native ? languageLabels[native] : undefined;
  const to = learning ? languageLabels[learning] : undefined;

  if (!from || !to) {
    return null;
  }

  return `${from} → ${to}`;
}

export async function getAccountProfile(email: string): Promise<AccountProfile> {
  const user = await getUserByEmail(email);

  if (!user) {
    return {
      needsOnboarding: false,
      displayName: null,
      subtitle: null,
      avatarUrl: null,
      avatarSource: null,
    };
  }

  const [flag, displayName, nativeLanguage, learningLanguage, avatarUrl, avatarSource] =
    await Promise.all([
      getUserMeta(user._id, "needsOnboarding"),
      getUserMeta(user._id, "displayName"),
      getUserMeta(user._id, "nativeLanguage"),
      getUserMeta(user._id, "learningLanguage"),
      getUserMeta(user._id, "avatarUrl"),
      getUserMeta(user._id, "avatarSource"),
    ]);

  return {
    needsOnboarding: flag?.value === "1",
    displayName: displayName?.value ?? null,
    subtitle: languagePair(nativeLanguage?.value, learningLanguage?.value),
    avatarUrl: avatarUrl?.value ?? null,
    avatarSource: avatarSource?.value ?? null,
  };
}
