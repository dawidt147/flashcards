import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import * as SecureStore from "expo-secure-store";

export type AppLocale = "en" | "pl";

const STORAGE_KEY = "kernel_app_locale";

const dictionary = {
  en: {
    settings: "Settings",
    account: "ACCOUNT",
    signedIn: "Signed in",
    useGooglePhoto: "Google photo",
    useInitials: "Use initials",
    avatarHint: "Custom photo upload is available in web settings.",
    appLanguage: "APP LANGUAGE",
    studyLanguages: "STUDY LANGUAGES",
    studyFsrs: "STUDY & FSRS",
    cardsPerLesson: "Cards per lesson",
    newCardsPerLesson: "New cards per lesson",
    targetRetention: "Target retention (FSRS)",
    defaultFrontSide: "Default front side",
    term: "Term",
    definition: "Definition",
    showIntervalPreviews: "Show interval previews",
    retestMissedCards: "Re-test missed cards",
    reminders: "REMINDERS",
    dailyReminders: "Daily study reminders",
    reminderHour: "Reminder hour",
    eveningStreakSaver: "Evening streak saver",
    appearance: "APPEARANCE",
    system: "System",
    dark: "Dark",
    light: "Light",
    app: "APP",
    version: "Version",
    webServer: "Web server",
    signOut: "Sign out",
  },
  pl: {
    settings: "Ustawienia",
    account: "KONTO",
    signedIn: "Zalogowano",
    useGooglePhoto: "Zdjęcie Google",
    useInitials: "Inicjały",
    avatarHint: "Wgrywanie własnego zdjęcia dostępne jest w ustawieniach w przeglądarce.",
    appLanguage: "JĘZYK APLIKACJI",
    studyLanguages: "JĘZYKI NAUKI",
    studyFsrs: "NAUKA I FSRS",
    cardsPerLesson: "Fiszki na lekcję",
    newCardsPerLesson: "Nowe fiszki na lekcję",
    targetRetention: "Docelowa pamięć (FSRS)",
    defaultFrontSide: "Domyślna strona fiszki",
    term: "Pojęcie",
    definition: "Definicja",
    showIntervalPreviews: "Podgląd odstępów",
    retestMissedCards: "Powtarzaj błędne fiszki",
    reminders: "PRZYPOMNIENIA",
    dailyReminders: "Codzienne przypomnienia",
    reminderHour: "Godzina przypomnienia",
    eveningStreakSaver: "Wieczorna ochrona serii",
    appearance: "WYGLĄD",
    system: "System",
    dark: "Ciemny",
    light: "Jasny",
    app: "APLIKACJA",
    version: "Wersja",
    webServer: "Serwer WWW",
    signOut: "Wyloguj się",
  },
} as const;

export type TranslationKey = keyof typeof dictionary.en;

type LocaleContextValue = {
  locale: AppLocale;
  setLocale: (next: AppLocale) => void;
  t: (key: TranslationKey) => string;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>("en");

  useEffect(() => {
    void SecureStore.getItemAsync(STORAGE_KEY).then((stored) => {
      if (stored === "pl" || stored === "en") {
        setLocaleState(stored);
      }
    });
  }, []);

  function setLocale(next: AppLocale) {
    setLocaleState(next);
    void SecureStore.setItemAsync(STORAGE_KEY, next);
  }

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      setLocale,
      t: (key) => dictionary[locale][key],
    }),
    [locale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error("useLocale must be used inside LocaleProvider");
  }
  return ctx;
}
