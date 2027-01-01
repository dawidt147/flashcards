import { redirect } from "next/navigation";
import { auth } from "@/root/auth";
import { DashboardFrame } from "@/components/shell/dashboard-frame";
import { getFolders } from "@/lib/actions/taxonomies";
import { getAccountProfile } from "@/lib/account/profile";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [folders, session] = await Promise.all([getFolders(), auth()]);
  const email = session?.user?.email ?? "";
  const profile = email ? await getAccountProfile(email) : null;

  if (profile?.needsOnboarding) {
    redirect("/onboarding");
  }

  return (
    <DashboardFrame
      folders={folders}
      user={{
        name: profile?.displayName ?? session?.user?.name,
        email: session?.user?.email,
        subtitle: profile?.subtitle,
        avatarUrl:
          profile?.avatarUrl ??
          (profile?.avatarSource === "initials" ? null : session?.user?.image),
      }}
    >
      {children}
    </DashboardFrame>
  );
}
