import { useColorScheme } from "react-native";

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

export function useThemeColors(): KernelColors {
  const scheme = useColorScheme();
  return scheme === "light" ? lightColors : darkColors;
}
