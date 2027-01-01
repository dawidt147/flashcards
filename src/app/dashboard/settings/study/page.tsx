import { redirect } from "next/navigation";
import { auth } from "@/root/auth";
import { StudySettingsScreen } from "@/features/settings/study-screen";
import { getStudySettings } from "@/lib/convex/studySettings";
import { getUserByEmail } from "@/lib/convex/users";

export default async function StudySettingsPage() {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;

  if (!user?._id) {
    redirect("/login");
  }

  const settings = await getStudySettings(user._id);

  return <StudySettingsScreen initialSettings={settings} />;
}
