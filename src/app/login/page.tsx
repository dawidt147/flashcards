import { Suspense } from "react";
import { AuthScreen } from "@/features/auth/auth-screen";
import { ThemeProvider } from "@/components/shell/theme";

export default function LoginPage() {
  return (
    <ThemeProvider>
      <Suspense>
        <AuthScreen />
      </Suspense>
    </ThemeProvider>
  );
}
