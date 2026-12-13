import { redirect } from "next/navigation";
import { auth } from "@/root/auth";
import { getAccountProfile } from "@/lib/account/profile";
import { OnboardingScreen } from "@/features/onboarding/onboarding-screen";
import { ThemeProvider } from "@/components/shell/theme";

export default async function OnboardingPage() {
  const session = await auth();
  const email = session?.user?.email;

  if (!email) {
    redirect("/login");
  }

  const profile = await getAccountProfile(email);

  if (!profile.needsOnboarding) {
    redirect("/dashboard");
  }

  return (
    <ThemeProvider>
      <OnboardingScreen />
    </ThemeProvider>
  );
}
