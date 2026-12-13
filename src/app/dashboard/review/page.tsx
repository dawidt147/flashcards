import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { auth } from "@/root/auth";
import { SessionScreen } from "@/features/study/session-screen";
import { getUserByEmail } from "@/lib/convex/users";
import { getCardsById, getDueCards } from "@/lib/scheduler/queue";

type ReviewPageProps = {
  searchParams: Promise<{ cards?: string }>;
};

export default async function ReviewPage({ searchParams }: ReviewPageProps) {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;

  if (!user?._id) {
    redirect("/dashboard");
  }

  const { cards: cardsParam } = await searchParams;
  const requested = cardsParam?.split(",").filter(Boolean) ?? [];

  if (requested.length === 0) {
    const due = await getDueCards(user._id);
    if (due.length === 0) {
      redirect("/dashboard");
    }
    redirect(`/dashboard/review?cards=${due.map((card) => card.id).join(",")}`);
  }

  const cards = await getCardsById(user._id, requested);
  if (cards.length === 0) {
    redirect("/dashboard");
  }

  const t = await getTranslations("DashboardPage");
  const setIds = new Set(cards.map((card) => card.courseId));
  const oneSet = setIds.size === 1 ? cards[0] : null;

  return (
    <SessionScreen
      title={oneSet ? oneSet.setTitle : t("reviewTitle")}
      courseId={cards[0].courseId}
      editHref={oneSet?.editHref}
      exitHref="/dashboard"
      dashboardHref="/dashboard"
      cards={cards.map((card) => ({
        id: card.id,
        courseId: card.courseId,
        term: card.term,
        definition: card.definition,
        termLanguage: card.termLanguage,
        definitionLanguage: card.definitionLanguage,
      }))}
    />
  );
}
