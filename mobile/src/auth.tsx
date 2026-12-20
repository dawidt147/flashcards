import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Constants from "expo-constants";
import * as Linking from "expo-linking";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { ConvexProviderWithAuth, ConvexReactClient } from "convex/react";

WebBrowser.maybeCompleteAuthSession();

const SESSION_KEY = "kernel_mobile_session_v1";
const API_URL_KEY = "kernel_mobile_api_url_v1";

function resolveDefaultApiUrl() {
  const configured =
    process.env.EXPO_PUBLIC_API_URL ||
    (Constants.expoConfig?.extra?.apiUrl as string | undefined);
  if (configured && !configured.includes("localhost") && !configured.includes("127.0.0.1")) {
    return configured;
  }

  const hostUri = Constants.expoConfig?.hostUri;
  const host = hostUri?.split(":")[0];
  const isLanHost =
    Boolean(host) &&
    (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host!) || host!.endsWith(".local"));
  if (isLanHost) {
    return `http://${host}:3000`;
  }

  return configured ?? "https://flashcards-neon-eight.vercel.app";
}

const DEFAULT_API_URL = resolveDefaultApiUrl();
const CONVEX_URL =
  process.env.EXPO_PUBLIC_CONVEX_URL ||
  (Constants.expoConfig?.extra?.convexUrl as string | undefined) ||
  "https://focused-dove-293.eu-west-1.convex.cloud";

const CONVEX_SITE_URL =
  process.env.EXPO_PUBLIC_CONVEX_SITE_URL ||
  (Constants.expoConfig?.extra?.convexSiteUrl as string | undefined) ||
  CONVEX_URL.replace(/\.convex\.cloud$/, ".convex.site");

const convex = new ConvexReactClient(CONVEX_URL, {
  unsavedChangesWarning: false,
});

export type MobileSession = {
  token: string;
  email: string;
  userName: string;
};

type AuthContextValue = {
  session: MobileSession | null;
  isLoading: boolean;
  apiUrl: string;
  signIn: (email: string, password: string, customApiUrl?: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  signInWithGoogle: () => Promise<{ ok: true } | { ok: false; error: string }>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<MobileSession | null>(null);
  const [apiUrl, setApiUrl] = useState(DEFAULT_API_URL);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const [storedSession, storedUrl] = await Promise.all([
          SecureStore.getItemAsync(SESSION_KEY),
          SecureStore.getItemAsync(API_URL_KEY),
        ]);

        if (!active) return;

        if (storedUrl) {
          setApiUrl(storedUrl);
        }

        if (storedSession) {
          const parsed = JSON.parse(storedSession) as MobileSession;
          if (parsed?.token) {
            setSession(parsed);
          }
        }
      } catch {
        // Ignore malformed storage and start signed out.
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(
    async (
      email: string,
      password: string,
      customApiUrl?: string,
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      const baseUrl = (customApiUrl?.trim() || apiUrl).replace(/\/+$/, "");

      try {
        const response = await fetch(`${baseUrl}/api/mobile/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        });

        const data = (await response.json().catch(() => null)) as
          | { token?: string; user?: { email: string; userName: string }; error?: string }
          | null;

        if (!response.ok || !data?.token || !data?.user) {
          return { ok: false, error: data?.error ?? "Sign in failed." };
        }

        const nextSession: MobileSession = {
          token: data.token,
          email: data.user.email,
          userName: data.user.userName,
        };

        await Promise.all([
          SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(nextSession)),
          SecureStore.setItemAsync(API_URL_KEY, baseUrl),
        ]);

        setApiUrl(baseUrl);
        setSession(nextSession);
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: `Could not reach ${baseUrl}. Check that the Next.js server is running and reachable from your phone.`,
        };
      }
    },
    [apiUrl],
  );

  const signInWithGoogle = useCallback(async (): Promise<
    { ok: true } | { ok: false; error: string }
  > => {
    try {
      const returnUrl = Linking.createURL("auth-callback");
      const startUrl = `${CONVEX_SITE_URL.replace(/\/+$/, "")}/mobile-auth/google/start?returnUrl=${encodeURIComponent(returnUrl)}`;

      const result = await WebBrowser.openAuthSessionAsync(startUrl, returnUrl);

      if (result.type !== "success" || !result.url) {
        return { ok: false, error: "Google sign-in was cancelled." };
      }

      const parsed = Linking.parse(result.url);
      const query = parsed.queryParams ?? {};
      const getParam = (key: string) => {
        const val = query[key];
        return Array.isArray(val) ? val[0] : val;
      };

      const error = getParam("error");
      if (error) {
        return { ok: false, error };
      }

      const token = getParam("token");
      const email = getParam("email");
      const userName = getParam("userName") || email;

      if (!token || !email || !userName) {
        return { ok: false, error: "Incomplete Google sign-in response." };
      }

      const nextSession: MobileSession = { token, email, userName };
      await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(nextSession));
      setSession(nextSession);
      return { ok: true };
    } catch {
      return { ok: false, error: "Could not complete Google sign-in." };
    }
  }, []);

  const signOut = useCallback(async () => {
    await SecureStore.deleteItemAsync(SESSION_KEY);
    setSession(null);
  }, []);

  const value = useMemo(
    () => ({ session, isLoading, apiUrl, signIn, signInWithGoogle, signOut }),
    [session, isLoading, apiUrl, signIn, signInWithGoogle, signOut],
  );

  return (
    <AuthContext.Provider value={value}>
      <ConvexAuthBridge>{children}</ConvexAuthBridge>
    </AuthContext.Provider>
  );
}

function useConvexMobileAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("AuthProvider missing");
  }

  const token = ctx.session?.token ?? null;
  const fetchAccessToken = useCallback(async () => token, [token]);

  return useMemo(
    () => ({
      isLoading: ctx.isLoading,
      isAuthenticated: Boolean(token),
      fetchAccessToken,
    }),
    [ctx.isLoading, token, fetchAccessToken],
  );
}

function ConvexAuthBridge({ children }: { children: ReactNode }) {
  return (
    <ConvexProviderWithAuth client={convex} useAuth={useConvexMobileAuth}>
      {children}
    </ConvexProviderWithAuth>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
