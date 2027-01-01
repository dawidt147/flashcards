"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { KernelMark } from "@/components/shell/kernel-mark";
import { ThemeToggle } from "@/components/shell/theme";
import {
  decideConnectRequest,
  findConnectRequest,
  getConnectRequest,
  type AuthRequestView,
} from "@/lib/actions/mcp";

const emptySubscribe = () => () => {};

function getRedirectInfo(redirectUri?: string) {
  if (!redirectUri) return null;
  try {
    const parsed = new URL(redirectUri);
    const hostname = parsed.hostname.toLowerCase();
    const isLoopback =
      hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname === "::1";
    return { host: parsed.host, isLoopback };
  } catch {
    return { host: redirectUri, isLoopback: false };
  }
}

export function ConnectScreen({ requestId }: { requestId: string | null }) {
  const t = useTranslations("ConnectPage");
  const framed = useSyncExternalStore(
    emptySubscribe,
    () => window.top !== window.self,
    () => false,
  );
  const [request, setRequest] = useState<AuthRequestView | null>(null);
  const [activeRequestId, setActiveRequestId] = useState(requestId);
  const [loadedRequestId, setLoadedRequestId] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState("");
  const [codeConfirmed, setCodeConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState<"approved-device" | "denied" | null>(null);

  const loading = Boolean(requestId) && loadedRequestId !== requestId;

  useEffect(() => {
    if (!requestId) {
      return;
    }

    let cancelled = false;
    getConnectRequest(requestId).then((result) => {
      if (cancelled) return;
      setLoadedRequestId(requestId);
      if (!result.ok) {
        setError(t("errors.unauthorized"));
        return;
      }
      setRequest(result.request);
      setActiveRequestId(requestId);
    });

    return () => {
      cancelled = true;
    };
  }, [requestId, t]);

  const redirectInfo = getRedirectInfo(request?.redirectUri);

  async function lookupCode() {
    setPending(true);
    setError(null);
    const found = await findConnectRequest(codeInput);
    setPending(false);
    if (!found.ok) {
      setError(t("errors.unauthorized"));
      return;
    }
    if (!found.requestId) {
      setError(t("errors.code"));
      return;
    }
    const result = await getConnectRequest(found.requestId);
    if (!result.ok || !result.request) {
      setError(t("errors.code"));
      return;
    }
    setActiveRequestId(found.requestId);
    setRequest(result.request);
  }

  async function decide(approve: boolean) {
    if (!activeRequestId || !request) return;
    if (approve && request.kind === "device" && !codeConfirmed) {
      setError(t("errors.confirmCode"));
      return;
    }

    setPending(true);
    setError(null);
    const result = await decideConnectRequest({
      requestId: activeRequestId,
      approve,
      userCode: request.kind === "device" ? request.userCode : undefined,
    });
    setPending(false);

    if (!result.ok) {
      setError(t(`errors.${result.error}`));
      return;
    }

    if (!approve) {
      if (result.redirectUrl) {
        window.location.assign(result.redirectUrl);
        return;
      }
      setDone("denied");
      return;
    }

    if (result.redirectUrl) {
      window.location.assign(result.redirectUrl);
      return;
    }

    setDone("approved-device");
  }

  if (framed) {
    return (
      <main className="grid min-h-dvh place-items-center bg-bg px-5 text-ink">
        <p>{t("framed")}</p>
      </main>
    );
  }

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <header className="flex items-center justify-between px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2">
          <KernelMark />
          <span className="font-semibold">kernel</span>
        </div>
        <ThemeToggle />
      </header>

      <main className="mx-auto w-full max-w-lg px-5 pb-16">
        <p className="font-mono text-[11px] tracking-wider text-faint uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-1.5 text-[15px] text-muted">{t("body")}</p>

        {done === "approved-device" ? (
          <p className="mt-8 rounded-xl border border-line bg-surface p-5 text-sm">{t("deviceDone")}</p>
        ) : null}
        {done === "denied" ? (
          <p className="mt-8 rounded-xl border border-line bg-surface p-5 text-sm">{t("denied")}</p>
        ) : null}

        {!done && !requestId && !request ? (
          <form
            className="mt-8 space-y-4 rounded-xl border border-line bg-surface p-5"
            onSubmit={(event) => {
              event.preventDefault();
              void lookupCode();
            }}
          >
            <label className="block text-sm font-medium" htmlFor="user-code">
              {t("codeLabel")}
            </label>
            <input
              id="user-code"
              value={codeInput}
              onChange={(event) => setCodeInput(event.target.value)}
              className="h-11 w-full rounded-lg border border-line bg-bg px-3 text-sm"
              autoComplete="one-time-code"
            />
            <Button type="submit" disabled={pending || !codeInput.trim()}>
              {t("codeSubmit")}
            </Button>
          </form>
        ) : null}

        {loading ? <p className="mt-8 text-sm text-muted">{t("loading")}</p> : null}

        {!loading && requestId && !request && !done ? (
          <p className="mt-8 rounded-xl border border-line bg-surface p-5 text-sm">{t("missing")}</p>
        ) : null}

        {request && !done ? (
          <section className="mt-8 rounded-xl border border-line bg-surface p-5">
            <p className="text-sm text-muted">{t("clientUnverified")}</p>
            <p className="mt-1 text-lg font-semibold">{request.clientName || t("unknownClient")}</p>
            {redirectInfo ? (
              <>
                <p className="mt-1 text-sm text-muted">
                  {t("redirectHost", { host: redirectInfo.host })}
                </p>
                {redirectInfo.isLoopback ? (
                  <p className="mt-1 text-xs text-muted">{t("loopbackWarning")}</p>
                ) : null}
              </>
            ) : null}

            {request.kind === "device" && request.userCode ? (
              <div className="mt-5 rounded-lg border border-line bg-bg p-4">
                <p className="text-sm text-muted">{t("deviceCode")}</p>
                <p className="mt-1 font-mono text-xl tracking-widest">{request.userCode}</p>
                <p className="mt-2 text-xs text-muted">{t("deviceWarning")}</p>
                <label className="mt-3 flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={codeConfirmed}
                    onChange={(event) => setCodeConfirmed(event.target.checked)}
                    className="mt-0.5"
                  />
                  <span>{t("deviceConfirm")}</span>
                </label>
              </div>
            ) : null}

            <ul className="mt-5 space-y-2">
              {request.scopes.map((scope) => (
                <li key={scope.name} className="rounded-lg border border-line bg-bg px-3 py-2">
                  <p className="text-sm font-medium">{scope.description}</p>
                  <p className="font-mono text-[11px] text-faint">{scope.name}</p>
                </li>
              ))}
            </ul>

            {request.status !== "pending" ? (
              <p className="mt-5 text-sm text-muted">{t("alreadySettled")}</p>
            ) : (
              <div className="mt-6 flex gap-2">
                <Button
                  type="button"
                  disabled={pending || (request.kind === "device" && !codeConfirmed)}
                  onClick={() => void decide(true)}
                >
                  {t("allow")}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={pending}
                  onClick={() => void decide(false)}
                >
                  {t("deny")}
                </Button>
              </div>
            )}
          </section>
        ) : null}

        {error ? (
          <p className="mt-4 text-sm text-rose" role="alert">
            {error}
          </p>
        ) : null}
      </main>
    </div>
  );
}
