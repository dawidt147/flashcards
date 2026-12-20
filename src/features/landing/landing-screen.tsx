"use client";

import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useTranslations } from "next-intl";
import { ArrowRight, Check, Menu, X } from "lucide-react";
import { KernelMark } from "@/components/shell/kernel-mark";
import { ThemeToggle } from "@/components/shell/theme";
import GoogleLogo from "@/components/icons/google-logo";

export function LandingScreen({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("LandingPage");
  const [menuOpen, setMenuOpen] = useState(false);
  const features = ["sets", "practice", "notes", "queue", "search", "progress"] as const;
  const questions = ["difference", "languages", "reviews"] as const;

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <KernelMark />
            <span className="font-semibold tracking-tight">{t("brand")}</span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-muted md:flex">
            <a href="#features" className="hover:text-ink">{t("features")}</a>
            <a href="#how" className="hover:text-ink">{t("how")}</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            {signedIn ? (
              <a href="/dashboard" className="inline-flex h-9 items-center rounded-md bg-cyan px-4 text-sm font-semibold text-onaccent">
                {t("openLab")}
              </a>
            ) : (
              <>
                <a href="/login" className="hidden h-9 items-center px-3 text-sm text-muted hover:text-ink sm:inline-flex">
                  {t("logIn")}
                </a>
                <a href="/sign-up" className="inline-flex h-9 items-center rounded-md bg-cyan px-4 text-sm font-semibold text-onaccent">
                  {t("getStarted")}
                </a>
              </>
            )}
            <button
              type="button"
              className="grid h-9 w-9 place-items-center rounded-md border border-line text-muted md:hidden"
              aria-label={t("menu")}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {menuOpen ? (
          <nav className="flex flex-col gap-1 border-t border-line px-4 py-3 text-sm md:hidden">
            <a href="#features" className="py-2 text-muted" onClick={() => setMenuOpen(false)}>{t("features")}</a>
            <a href="#how" className="py-2 text-muted" onClick={() => setMenuOpen(false)}>{t("how")}</a>
            {signedIn ? null : (
              <a href="/login" className="py-2 text-muted">{t("logIn")}</a>
            )}
          </nav>
        ) : null}
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgb(var(--cyan)/0.08),transparent_55%)]" />
          <div className="relative mx-auto grid max-w-[1200px] items-center gap-12 px-4 pt-16 pb-16 sm:px-6 sm:pt-24 lg:grid-cols-[1.05fr_1fr]">
            <div>
              <p className="inline-flex h-7 items-center gap-2 rounded-full border border-line bg-surface px-3 font-mono text-[11px] text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-mint" />
                {t("eyebrow")}
              </p>
              <h1 className="mt-5 text-[40px] leading-[1.04] font-semibold tracking-tight sm:text-[56px]">
                {t("headline")} <span className="text-muted">{t("headlineMuted")}</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">{t("description")}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href={signedIn ? "/dashboard" : "/sign-up"} className="inline-flex h-12 items-center gap-2 rounded-lg bg-cyan px-6 font-semibold text-onaccent">
                  {signedIn ? t("openLab") : t("getStartedFree")}
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
                <a href="#how" className="inline-flex h-12 items-center rounded-lg border border-line bg-surface px-5 font-medium hover:bg-raised">
                  {t("seeHow")}
                </a>
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-surface shadow-2xl shadow-black/20">
              <div className="flex h-11 items-center gap-3 border-b border-line px-4">
                <span className="font-mono text-[11px] text-faint">{t("previewLabel")}</span>
              </div>
              <div className="px-5 py-6 sm:px-7">
                <p className="font-mono text-[10px] tracking-wider text-mint uppercase">{t("previewKind")}</p>
                <p className="mt-4 text-2xl font-semibold tracking-tight">{t("previewTerm")}</p>
                <p className="mt-4 flex h-12 items-center rounded-lg border border-amber/40 bg-bg px-4 text-lg">{t("previewAnswer")}</p>
                <div className="mt-3 rounded-lg border border-amber/40 bg-amber/10 p-4">
                  <p className="text-sm font-medium text-amber">{t("previewMark")}</p>
                  <p className="mt-2 text-xl">{t("previewExpected")}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="border-t border-line">
          <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
            <h2 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">{t("featuresTitle")}</h2>
            <p className="mt-3 max-w-2xl text-lg text-muted">{t("featuresBody")}</p>
            <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
              {features.map((feature) => (
                <article key={feature} className="bg-surface p-6">
                  <h3 className="font-semibold">{t(`feature.${feature}.title`)}</h3>
                  <p className="mt-1.5 text-sm text-muted">{t(`feature.${feature}.body`)}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="how" className="border-t border-line bg-surface/40">
          <div className="mx-auto grid max-w-[1200px] gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2">
            <div>
              <p className="font-mono text-[11px] tracking-wider text-cyan uppercase">{t("how")}</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{t("howTitle")}</h2>
              <ol className="mt-8 space-y-6">
                {(["one", "two", "three"] as const).map((step, index) => (
                  <li key={step} className="flex gap-4">
                    <span className="pt-0.5 font-mono text-sm text-cyan">0{index + 1}</span>
                    <div>
                      <h3 className="font-semibold">{t(`steps.${step}.title`)}</h3>
                      <p className="mt-1 text-muted">{t(`steps.${step}.body`)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-6">
              <p className="font-mono text-[10px] tracking-wider text-faint uppercase">{t("scheduleTitle")}</p>
              <ul className="mt-5 space-y-3 text-sm">
                {(["again", "hard", "good", "easy"] as const).map((grade) => (
                  <li key={grade} className="flex items-center justify-between gap-4 border-b border-line py-2">
                    <span>{t(`grades.${grade}`)}</span>
                    <span className="font-mono text-muted">{t(`grades.${grade}When`)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-muted">{t("scheduleBody")}</p>
            </div>
          </div>
        </section>

        <section className="border-t border-line">
          <div className="mx-auto max-w-[820px] px-4 py-20 sm:px-6">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t("questions")}</h2>
            <div className="mt-8 divide-y divide-line border-y border-line">
              {questions.map((question) => (
                <details key={question} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                    {t(`faq.${question}.q`)}
                  </summary>
                  <p className="mt-3 leading-relaxed text-muted">{t(`faq.${question}.a`)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-line">
          <div className="mx-auto max-w-[1200px] px-4 py-24 text-center sm:px-6">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-5xl">{t("ctaTitle")}</h2>
            <p className="mt-4 text-lg text-muted">{t("ctaBody")}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {signedIn ? (
                <a href="/dashboard" className="inline-flex h-12 items-center gap-2 rounded-lg bg-cyan px-6 font-semibold text-onaccent">
                  {t("openLab")}
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              ) : (
                <>
                  <a href="/sign-up" className="inline-flex h-12 items-center gap-2 rounded-lg bg-cyan px-6 font-semibold text-onaccent">
                    {t("getStartedFree")}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => signIn("google", { callbackUrl: "/dashboard" })}
                    className="inline-flex h-12 items-center gap-2 rounded-lg border border-line bg-surface px-5 font-medium hover:bg-raised"
                  >
                    <GoogleLogo width={16} height={16} />
                    {t("google")}
                  </button>
                </>
              )}
            </div>
            <p className="mt-6 flex items-center justify-center gap-2 text-sm text-muted">
              <Check className="h-3.5 w-3.5 text-mint" />
              {t("free")}
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-2 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="font-semibold">{t("brand")}</span>
            <span className="font-mono text-[11px] text-faint">{t("footer")}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
