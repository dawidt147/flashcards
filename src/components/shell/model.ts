export type ShellUser = {
  name?: string | null;
  email?: string | null;
  subtitle?: string | null;
  avatarUrl?: string | null;
};

export type ShellSection =
  | "home"
  | "library"
  | "search"
  | "progress"
  | "newFlashcardSet"
  | "editSet"
  | "study"
  | "set"
  | "newNote"
  | "editNote"
  | "note"
  | "settings";

export const folderColors = [
  "bg-mint",
  "bg-cyan",
  "bg-violet",
  "bg-amber",
  "bg-rose",
] as const;

export function isSessionPath(pathname: string) {
  return (
    pathname === "/dashboard/review" ||
    /^\/dashboard\/flashcards\/[^/]+\/[^/]+\/(study|practice)$/.test(pathname)
  );
}

export function sectionKey(pathname: string): ShellSection {
  if (pathname.startsWith("/dashboard/library")) {
    return "library";
  }

  if (pathname.startsWith("/dashboard/search")) {
    return "search";
  }

  if (pathname.startsWith("/dashboard/progress")) {
    return "progress";
  }

  if (pathname.startsWith("/dashboard/settings")) {
    return "settings";
  }

  if (pathname.startsWith("/dashboard/create-set")) {
    return "newFlashcardSet";
  }

  if (pathname.startsWith("/dashboard/notes/new")) {
    return "newNote";
  }

  if (pathname.startsWith("/dashboard/notes") && pathname.endsWith("/edit")) {
    return "editNote";
  }

  if (pathname.startsWith("/dashboard/notes")) {
    return "note";
  }

  if (pathname.includes("/edit")) {
    return "editSet";
  }

  if (pathname.endsWith("/study")) {
    return "study";
  }

  if (pathname.startsWith("/dashboard/flashcards")) {
    return "set";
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
