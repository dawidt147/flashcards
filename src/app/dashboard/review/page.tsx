import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { auth } from "@/root/auth";
import type { Id } from "@/root/convex/_generated/dataModel";
import { SessionScreen } from "@/features/study/session-screen";
import { getUserByEmail } from "@/lib/convex/users";
import { getStudySettings } from "@/lib/convex/studySettings";
import { getLessonCards } from "@/lib/scheduler/queue";

type ReviewPageProps = {
  searchParams: Promise<{ set?: string }>;
};

export default async function ReviewPage({ searchParams }: ReviewPageProps) {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;

  if (!user?._id) {
    redirect("/dashboard");
  }

  const { set: setParam } = await searchParams;
  const [studySettings, lesson] = await Promise.all([
    getStudySettings(user._id),
    getLessonCards(user._id, {
      courseId: setParam ? (setParam as Id<"courses">) : undefined,
    }),
  ]);

  if (lesson.cards.length === 0) {
    redirect("/dashboard");
  }

  const t = await getTranslations("DashboardPage");
  const setIds = new Set(lesson.cards.map((card) => card.courseId));
  const oneSet = setIds.size === 1 ? lesson.cards[0] : null;

  return (
    <SessionScreen
      title={oneSet ? oneSet.setTitle : t("reviewTitle")}
      courseId={lesson.cards[0].courseId}
      editHref={oneSet?.editHref}
      exitHref="/dashboard"
      dashboardHref="/dashboard"
      studySettings={studySettings}
      cards={lesson.cards.map((card) => ({
        id: card.id,
        courseId: card.courseId,
        term: card.term,
        definition: card.definition,
        termExample: card.termExample,
        definitionExample: card.definitionExample,
        termLanguage: card.termLanguage,
        definitionLanguage: card.definitionLanguage,
        fsrsState: card.fsrsState,
      }))}
    />
  );
}
