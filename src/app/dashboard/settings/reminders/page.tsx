import { redirect } from "next/navigation";
import { auth } from "@/root/auth";
import { RemindersScreen } from "@/features/settings/reminders-screen";
import { getReminderSettings } from "@/lib/convex/reminders";
import { getUserByEmail } from "@/lib/convex/users";

export default async function RemindersSettingsPage() {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;

  if (!user?._id) {
    redirect("/login");
  }

  const settings = await getReminderSettings(user._id);

  return (
    <RemindersScreen
      initialSettings={settings}
      vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""}
    />
  );
}
