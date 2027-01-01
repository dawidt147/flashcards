"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { signIn } from "next-auth/react";
import { useActionState } from "react";
import { authenticate, createAccount } from "@/lib/actions";
import { ThemeToggle } from "@/components/shell/theme";
import { KernelMark } from "@/components/shell/kernel-mark";
import { Button } from "@/components/ui/button";
import GoogleLogo from "@/components/icons/google-logo";
import { cn } from "@/lib/ui/cn";

type AuthMode = "login" | "register";

const loginErrors = ["invalidCredentials", "inactiveAccount", "unknown"] as const;
const registerErrors = [
  "accountExists",
  "invalidCredentials",
  "registerError",
  "signUpUnknown",
  "unknown",
] as const;

const emptySubscribe = () => () => {};

export function AuthScreen() {
  const params = useSearchParams();
  const initialMode: AuthMode = params.get("mode") === "register" ? "register" : "login";
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const t = useTranslations("Auth");
  const activated = params.get("activated");
  const origin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => null,
  );
  const callbackUrl = safeCallbackUrl(
    params.get("callbackUrl") ?? params.get("redirectTo"),
    origin,
  );

  return (
    <div className="grid min-h-dvh bg-bg text-ink lg:grid-cols-[1.05fr_1fr]">
      <AuthBrand />
      <section className="flex flex-col px-5 py-8 sm:px-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 lg:hidden">
            <KernelMark className="h-8 w-8" />
            <span className="font-semibold">{t("screen.brand")}</span>
          </div>
          <ThemeToggle className="ml-auto" />
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[400px]">
            <div className="grid grid-cols-2 rounded-lg border border-line bg-surface p-1 text-sm font-medium" role="tablist">
              <ModeTab active={mode === "login"} onClick={() => setMode("login")}>
                {t("screen.loginTab")}
              </ModeTab>
              <ModeTab active={mode === "register"} onClick={() => setMode("register")}>
                {t("screen.registerTab")}
              </ModeTab>
            </div>

            <div className="mt-8">
              <h1 className="text-2xl font-semibold tracking-tight">
                {mode === "login" ? t("screen.welcomeBack") : t("screen.createLab")}
              </h1>
              <p className="mt-1.5 text-[15px] text-muted">
                {mode === "login" ? t("screen.welcomeBody") : t("screen.createBody")}
              </p>
            </div>

            <button
              type="button"
              onClick={() => signIn("google", { callbackUrl })}
              className="mt-7 flex h-11 w-full items-center justify-center gap-3 rounded-lg border border-line bg-surface text-sm font-medium hover:bg-raised"
            >
              <GoogleLogo width={18} height={18} />
              {t("screen.google")}
            </button>

            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-line" />
              <span className="font-mono text-[10px] tracking-wider text-faint uppercase">
                {t("screen.orEmail")}
              </span>
              <div className="h-px flex-1 bg-line" />
            </div>

            {mode === "login" ? (
              <LoginPanel activated={activated} callbackUrl={callbackUrl} />
            ) : (
              <RegisterPanel onSwitch={() => setMode("login")} />
            )}
          </div>
        </div>

        <p className="text-center font-mono text-[11px] text-faint">{t("screen.copyright")}</p>
      </section>
    </div>
  );
}

function ModeTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "h-9 rounded-md",
        active ? "bg-raised text-ink" : "text-muted hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function safeCallbackUrl(value: string | null, origin: string | null) {
  if (!value) {
    return "/dashboard";
  }
  if (value.startsWith("/") && !value.startsWith("//")) {
    return value;
  }
  if (origin) {
    try {
      const parsed = new URL(value);
      if (parsed.origin === origin) {
        return `${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
    } catch {
      return "/dashboard";
    }
  }
  return "/dashboard";
}

function LoginPanel({
  activated,
  callbackUrl,
}: {
  activated: string | null;
  callbackUrl: string;
}) {
  const t = useTranslations("Auth");
  const [errorMessage, formAction, isPending] = useActionState(authenticate, undefined);
  const [showPassword, setShowPassword] = useState(false);
  const errorKey = loginErrors.find((key) => key === errorMessage);
  const activatedKey =
    activated === "1"
      ? "emailConfirmed"
      : activated === "already"
        ? "alreadyActive"
        : activated === "oauth-already-pending"
          ? "oauthAlreadyPending"
          : null;

  return (
    <form action={formAction} className="space-y-4">
      {activatedKey ? (
        <p className="rounded-lg border border-mint/40 bg-mint/10 px-3.5 py-3 text-sm text-ink">
          {t(`messages.${activatedKey}`)}
        </p>
      ) : null}
      {errorKey ? (
        <p className="rounded-lg border border-rose/40 bg-rose/10 px-3.5 py-3 text-sm text-ink" role="alert">
          {t(`messages.${errorKey}`)}
        </p>
      ) : null}
      <Field label={t("login.emailLabel")} id="email">
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder={t("screen.emailPlaceholder")}
          className={fieldClass}
        />
      </Field>
      <Field label={t("login.passwordLabel")} id="password">
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          shown={showPassword}
          onToggle={() => setShowPassword((value) => !value)}
          showLabel={t("screen.showPassword")}
          hideLabel={t("screen.hidePassword")}
        />
      </Field>
      <input type="hidden" name="redirectTo" value={callbackUrl} />
      <Button type="submit" disabled={isPending} className="h-11 w-full rounded-lg font-semibold">
        {t("login.submit")}
        <ArrowRight className="h-3.5 w-3.5" />
      </Button>
    </form>
  );
}

function RegisterPanel({ onSwitch }: { onSwitch: () => void }) {
  const t = useTranslations("Auth");
  const [state, formAction, isPending] = useActionState(createAccount, undefined);
  const [showPassword, setShowPassword] = useState(false);
  const errorKey = registerErrors.find((key) => key === state?.error);

  if (state?.success === "accountCreated") {
    return (
      <div className="space-y-4">
        <p className="rounded-lg border border-mint/40 bg-mint/10 px-3.5 py-3 text-sm text-ink">
          {t("messages.accountCreated")}
        </p>
        <Button type="button" variant="secondary" className="h-11 w-full" onClick={onSwitch}>
          {t("screen.loginTab")}
        </Button>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {errorKey ? (
        <p className="rounded-lg border border-rose/40 bg-rose/10 px-3.5 py-3 text-sm text-ink" role="alert">
          {t(`messages.${errorKey}`)}
        </p>
      ) : null}
      <Field label={t("signUp.emailLabel")} id="register-email">
        <input
          id="register-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder={t("screen.emailPlaceholder")}
          className={fieldClass}
        />
      </Field>
      <Field label={t("signUp.usernameLabel")} id="userName" hint={t("screen.usernameHint")}>
        <input
          id="userName"
          name="userName"
          type="text"
          autoComplete="username"
          required
          minLength={5}
          placeholder={t("signUp.usernamePlaceholder")}
          className={fieldClass}
        />
      </Field>
      <Field label={t("signUp.passwordLabel")} id="register-password" hint={t("screen.passwordHint")}>
        <PasswordInput
          id="register-password"
          name="password"
          autoComplete="new-password"
          minLength={6}
          shown={showPassword}
          onToggle={() => setShowPassword((value) => !value)}
          showLabel={t("screen.showPassword")}
          hideLabel={t("screen.hidePassword")}
        />
      </Field>
      <Button type="submit" disabled={isPending} className="h-11 w-full rounded-lg font-semibold">
        {t("signUp.submit")}
        <ArrowRight className="h-3.5 w-3.5" />
      </Button>
    </form>
  );
}

function AuthBrand() {
  const t = useTranslations("Auth");

  return (
    <section className="relative hidden flex-col overflow-hidden border-r border-line bg-surface p-12 lg:flex">
      <div
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            "linear-gradient(rgb(var(--line) / 0.5) 1px, transparent 1px), linear-gradient(90deg, rgb(var(--line) / 0.5) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
          maskImage: "radial-gradient(ellipse at 30% 40%, black 20%, transparent 75%)",
        }}
      />
      <div className="relative flex items-center gap-3">
        <KernelMark />
        <div>
          <div className="text-lg leading-none font-semibold tracking-tight">{t("screen.brand")}</div>
          <div className="mt-1 font-mono text-[10px] tracking-wider text-faint uppercase">
            {t("screen.brandTagline")}
          </div>
        </div>
      </div>
      <div className="relative mt-16 max-w-md">
        <p className="font-mono text-[11px] tracking-wider text-cyan uppercase">{t("screen.eyebrow")}</p>
        <h2 className="mt-3 text-4xl leading-[1.08] font-semibold tracking-tight">{t("screen.headline")}</h2>
        <p className="mt-4 text-[15px] leading-relaxed text-muted">{t("screen.description")}</p>
      </div>
      <div className="relative mt-12 h-[250px] max-w-[440px]">
        <article className="absolute top-0 left-10 w-[340px] origin-bottom-left rotate-[5deg] rounded-xl border border-line bg-raised/80 p-4">
          <p className="font-mono text-[10px] tracking-wider text-violet">{t("screen.sampleDefinition")}</p>
          <p className="mt-2 font-serif text-xl italic">S = k<sub>B</sub> ln Ω</p>
        </article>
        <article className="absolute top-8 left-5 w-[350px] origin-bottom-left rotate-[2deg] rounded-xl border border-line bg-surface p-4 shadow-xl">
          <p className="font-mono text-[10px] tracking-wider text-cyan">{t("screen.sampleCode")}</p>
          <pre className="mt-2 font-mono text-[12px] leading-5 text-muted">{`for (let i = 0; i < 3; i++)\n  hs.push(() => i);`}</pre>
        </article>
        <article className="absolute top-[92px] left-0 w-[360px] rounded-xl border border-line bg-surface p-5 shadow-2xl">
          <p className="font-mono text-[10px] tracking-wider text-mint">{t("screen.sampleVocab")}</p>
          <p className="mt-3 text-2xl font-semibold tracking-tight">aprovechar</p>
          <p className="mt-1 text-sm text-muted">to make the most of</p>
        </article>
      </div>
    </section>
  );
}

function Field({
  label,
  id,
  hint,
  children,
}: {
  label: string;
  id: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="mt-1.5">{children}</div>
      {hint ? <p className="mt-1.5 text-xs text-faint">{hint}</p> : null}
    </div>
  );
}

function PasswordInput({
  id,
  name,
  autoComplete,
  minLength,
  shown,
  onToggle,
  showLabel,
  hideLabel,
}: {
  id: string;
  name: string;
  autoComplete: string;
  minLength?: number;
  shown: boolean;
  onToggle: () => void;
  showLabel: string;
  hideLabel: string;
}) {
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={shown ? "text" : "password"}
        autoComplete={autoComplete}
        required
        minLength={minLength}
        placeholder="••••••••"
        className={cn(fieldClass, "pr-11")}
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={shown ? hideLabel : showLabel}
        className="absolute top-1/2 right-1.5 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-faint hover:text-ink"
      >
        {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

const fieldClass =
  "h-11 w-full rounded-lg border border-line bg-bg px-3.5 text-sm text-ink outline-none placeholder:text-faint focus:border-cyan focus:ring-4 focus:ring-cyan/15";
