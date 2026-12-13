export type ShellUser = {
  name?: string | null;
  email?: string | null;
  subtitle?: string | null;
};

export type ShellSection =
  | "home"
  | "library"
  | "newFlashcardSet"
  | "editSet"
  | "study";

export const subjectColors = [
  "bg-mint",
  "bg-cyan",
  "bg-violet",
  "bg-amber",
  "bg-rose",
] as const;

export function isSessionPath(pathname: string) {
  return /^\/dashboard\/flashcards\/[^/]+\/(?!edit$)[^/]+$/.test(pathname);
}

export function sectionKey(pathname: string): ShellSection {
  if (pathname.startsWith("/dashboard/library")) {
    return "library";
  }

  if (pathname.startsWith("/dashboard/create-set")) {
    return "newFlashcardSet";
  }

  if (pathname.includes("/edit")) {
    return "editSet";
  }

  if (pathname.startsWith("/dashboard/flashcards")) {
    return "study";
  }

  return "home";
}

export function displayName(user: ShellUser) {
  if (user.name) {
    return user.name;
  }

  if (user.email) {
    return user.email.split("@")[0] ?? user.email;
  }

  return "";
}

export function initial(user: ShellUser) {
  const source = displayName(user) || user.email || "?";
  return source.slice(0, 1).toUpperCase();
}
