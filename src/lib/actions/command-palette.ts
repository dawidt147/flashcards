"use server";

import { auth } from "@/root/auth";
import { api } from "@/root/convex/_generated/api";
import { getConvexClient } from "@/lib/convex/client";
import { getUserByEmail } from "@/lib/convex/users";
import { stripRichText } from "@/lib/richtext/sanitize";

export type CommandPaletteItem = {
  id: string;
  group: "Sets" | "Cards" | "Notes";
  title: string;
  meta: string;
  href: string;
};

export async function getCommandPaletteData(): Promise<CommandPaletteItem[]> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return [];

  const user = await getUserByEmail(email);
  if (!user?._id) return [];

  const client = getConvexClient();
  const [corpus, notes] = await Promise.all([
    client.query(api.search.getAuthorSearchCorpus, { authorId: user._id }),
    client.query(api.notes.listNotesByAuthor, { authorId: user._id }),
  ]);

  const items: CommandPaletteItem[] = [];

  for (const set of corpus.sets) {
    items.push({
      id: `set-${set.id}`,
      group: "Sets",
      title: set.title,
      meta: `${set.termCount} ${set.termCount === 1 ? "term" : "terms"}`,
      href: set.href,
    });
  }

  for (const note of notes) {
    const langCode = (lang: string) => (lang === "polish" ? "PL" : "EN");
    items.push({
      id: `note-${note.id}`,
      group: "Notes",
      title: note.title,
      meta: `${langCode(note.primaryLanguage)} → ${langCode(note.secondaryLanguage)}`,
      href: `/dashboard/notes/${note.slug}`,
    });
  }

  let cardCount = 0;
  for (const set of corpus.sets) {
    for (const card of set.cards) {
      if (cardCount >= 120) break;
      const term = stripRichText(card.term);
      const def = stripRichText(card.definition);
      if (!term) continue;
      items.push({
        id: `card-${card.id}`,
        group: "Cards",
        title: term,
        meta: def || set.title,
        href: set.href,
      });
      cardCount++;
    }
    if (cardCount >= 120) break;
  }

  return items;
}
