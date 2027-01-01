import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { ConvexClientProvider } from "@/providers/ConvexClientProvider";
import { SessionClientProvider } from "@/providers/SessionClientProvider";
import { NextIntlClientProvider } from "next-intl";
import { ModalProvider } from "@/providers/ModalProvider";
import { KERNEL_THEME_KEY, themeBootScript } from "@/components/shell/theme-boot";
import { cn } from "@/lib/ui/cn";
import "@/assets/globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");

  return {
    title: t("title"),
    description: t("description"),
    manifest: "/manifest.json",
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const store = await cookies();
  const locale = store.get("locale")?.value || "en";
  const theme = store.get(KERNEL_THEME_KEY)?.value;

  return (
    <html
      lang={locale}
      className={cn(
        geistSans.variable,
        geistMono.variable,
        theme === "dark" && "dark",
        "h-full antialiased",
      )}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="flex min-h-full flex-col overflow-x-hidden">
        <SessionClientProvider>
          <ConvexClientProvider>
            <NextIntlClientProvider>
              <ModalProvider>{children}</ModalProvider>
            </NextIntlClientProvider>
          </ConvexClientProvider>
        </SessionClientProvider>
      </body>
    </html>
  );
}
