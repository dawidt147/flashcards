"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/ui/cn";
import { KERNEL_THEME_KEY } from "@/components/shell/theme-boot";

export type ThemePreference = "light" | "dark" | "system";
type ThemeName = "light" | "dark";

type ThemeContextValue = {
  theme: ThemeName;
  preference: ThemePreference;
  toggleTheme: () => void;
  setTheme: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function systemTheme(): ThemeName {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function resolveTheme(preference: ThemePreference): ThemeName {
  return preference === "system" ? systemTheme() : preference;
}

function readPreference(): ThemePreference {
  const stored = localStorage.getItem(KERNEL_THEME_KEY);
  if (stored === "light" || stored === "dark" || stored === "system") {
    return stored;
  }
  return "system";
}

function applyTheme(preference: ThemePreference) {
  const theme = resolveTheme(preference);
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.style.colorScheme = theme;
  localStorage.setItem(KERNEL_THEME_KEY, preference);
  document.cookie = `${KERNEL_THEME_KEY}=${preference};path=/;max-age=31536000;samesite=lax`;
  return theme;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>("dark");
  const [theme, setResolved] = useState<ThemeName>("dark");

  useLayoutEffect(() => {
    const next = readPreference();
    setPreference(next);
    setResolved(applyTheme(next));
  }, []);

  useEffect(() => {
    if (preference !== "system") {
      return;
    }

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setResolved(applyTheme("system"));
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [preference]);

  const setTheme = useCallback((next: ThemePreference) => {
    setPreference(next);
    setResolved(applyTheme(next));
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeName = document.documentElement.classList.contains("dark") ? "light" : "dark";
    setTheme(next);
  }, [setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, preference, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return value;
}

export function ThemeToggle({
  className,
  variant = "outline",
}: {
  className?: string;
  variant?: "outline" | "ghost";
}) {
  const { theme, toggleTheme } = useTheme();
  const t = useTranslations("Shell");
  const dark = theme === "dark";

  return (
    <IconButton
      variant={variant}
      className={className}
      aria-label={t("toggleTheme")}
      aria-pressed={dark}
      onClick={toggleTheme}
    >
      {dark ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
    </IconButton>
  );
}
