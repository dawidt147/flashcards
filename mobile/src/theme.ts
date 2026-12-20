import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useColorScheme } from "react-native";
import * as SecureStore from "expo-secure-store";

export type ThemePreference = "system" | "dark" | "light";

const THEME_PREF_KEY = "kernel_mobile_theme_pref_v1";

export type KernelColors = {
  bg: string;
  surface: string;
  raised: string;
  line: string;
  ink: string;
  muted: string;
  faint: string;
  cyan: string;
  violet: string;
  mint: string;
  amber: string;
  rose: string;
  onaccent: string;
};

export const darkColors: KernelColors = {
  bg: "#090d17",
  surface: "#0e1320",
  raised: "#161d2f",
  line: "#222a40",
  ink: "#edf1f9",
  muted: "#8c96ae",
  faint: "#59627a",
  cyan: "#5edcf0",
  violet: "#a78bfa",
  mint: "#34d399",
  amber: "#fbbf24",
  rose: "#fb7185",
  onaccent: "#061018",
};

export const lightColors: KernelColors = {
  bg: "#f4f6fa",
  surface: "#ffffff",
  raised: "#e8ecf4",
  line: "#dce1eb",
  ink: "#111625",
  muted: "#535d73",
  faint: "#8b94a8",
  cyan: "#0684a8",
  violet: "#6d28d9",
  mint: "#059669",
  amber: "#b45309",
  rose: "#e11d48",
  onaccent: "#ffffff",
};

type ThemeContextValue = {
  preference: ThemePreference;
  resolved: "dark" | "light";
  colors: KernelColors;
  setPreference: (next: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>("system");

  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync(THEME_PREF_KEY)
      .then((stored) => {
        if (!active) return;
        if (stored === "system" || stored === "dark" || stored === "light") {
          setPreferenceState(stored);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    SecureStore.setItemAsync(THEME_PREF_KEY, next).catch(() => {});
  }, []);

  const resolved: "dark" | "light" =
    preference === "system"
      ? systemScheme === "light"
        ? "light"
        : "dark"
      : preference;

  const colors = resolved === "light" ? lightColors : darkColors;

  const value = useMemo(
    () => ({ preference, resolved, colors, setPreference }),
    [preference, resolved, colors, setPreference],
  );

  return createElement(ThemeContext.Provider, { value }, children);
}

export function useThemeColors(): KernelColors {
  const ctx = useContext(ThemeContext);
  const scheme = useColorScheme();
  if (ctx) return ctx.colors;
  return scheme === "light" ? lightColors : darkColors;
}

export function useThemePreference() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useThemePreference must be used inside ThemeProvider");
  }
  return ctx;
}
