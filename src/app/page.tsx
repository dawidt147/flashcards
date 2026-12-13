import { auth } from "@/root/auth";
import { ThemeProvider } from "@/components/shell/theme";
import { LandingScreen } from "@/features/landing/landing-screen";

export default async function Home() {
  const session = await auth();

  return (
    <ThemeProvider>
      <LandingScreen signedIn={Boolean(session?.user?.email)} />
    </ThemeProvider>
  );
}
