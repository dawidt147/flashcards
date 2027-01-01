import { redirect } from "next/navigation";
import { auth } from "@/root/auth";
import { ConnectScreen } from "@/features/connect/connect-screen";
import { ThemeProvider } from "@/components/shell/theme";

export default async function ConnectPage({
  searchParams,
}: {
  searchParams: Promise<{ request?: string }>;
}) {
  const session = await auth();
  const params = await searchParams;
  const requestId = params.request ?? null;
  const returnTo = requestId ? `/connect?request=${encodeURIComponent(requestId)}` : "/connect";

  if (!session?.user?.email) {
    redirect(`/login?callbackUrl=${encodeURIComponent(returnTo)}`);
  }

  return (
    <ThemeProvider>
      <ConnectScreen requestId={requestId} />
    </ThemeProvider>
  );
}
