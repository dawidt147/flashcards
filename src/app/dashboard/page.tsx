import { getTranslations } from "next-intl/server";
import { auth } from "@/root/auth";
import { DashboardScreen } from "@/features/home/dashboard-screen";
import { ReviewHotkey } from "@/features/home/queue-panel";
import { TodayScreen } from "@/features/home/today-screen";
import type { DueFolder, HomeSet } from "@/features/home/model";
import { getAccountProfile } from "@/lib/account/profile";
import { getAuthorLibrary } from "@/lib/convex/library";
import { getUserByEmail } from "@/lib/convex/users";
import { getDueCards } from "@/lib/scheduler/queue";

export default async function DashboardPage() {
  const t = await getTranslations("DashboardPage");
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;
  const profile = email ? await getAccountProfile(email) : null;
  const library = user?._id ? await getAuthorLibrary(user._id) : { folders: [], sets: [] };
  const due = user?._id ? await getDueCards(user._id) : [];
  const dueBySet = new Map<string, number>();
  for (const card of due) {
    dueBySet.set(card.courseId, (dueBySet.get(card.courseId) ?? 0) + 1);
  }
  const folderTitle = new Map(library.folders.map((folder) => [folder.slug, folder.title]));
  const sets: HomeSet[] = [...library.sets]
    .sort((left, right) => right.creationTime - left.creationTime)
    .map((set) => ({
      id: set.id,
      title: set.title,
      description: set.description,
      termCount: set.termCount,
      dueCount: dueBySet.get(set.id) ?? 0,
      href: set.href,
      folderTitle:
        set.folderSlugs.map((slug) => folderTitle.get(slug)).find((title) => title) ?? null,
    }));
  const folderCounts = new Map<string, number>();
  for (const set of sets) {
    if (set.dueCount === 0) {
      continue;
    }
    const title = set.folderTitle ?? t("unfiled");
    folderCounts.set(title, (folderCounts.get(title) ?? 0) + set.dueCount);
  }
  const dueByFolder: DueFolder[] = [...folderCounts]
    .map(([title, count]) => ({ title, count }))
    .sort((left, right) => right.count - left.count);

  const props = {
    name: profile?.displayName || session?.user?.name || "",
    languagePair: profile?.subtitle ?? null,
    dueCount: due.length,
    dueByFolder,
    sets,
  };

  return (
    <>
      <ReviewHotkey enabled={due.length > 0} />
      <DashboardScreen {...props} />
      <TodayScreen {...props} />
    </>
  );
}
