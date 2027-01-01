"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Volume2, X } from "lucide-react";
import { saveStudySession } from "@/lib/actions/reviews";
import { speak } from "@/lib/actions/speach";
import { gradeForMark, markAnswer, type Mark } from "@/lib/practice/mark";
import { ThemeToggle } from "@/components/shell/theme";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/ui/cn";
import type { Language } from "@/types/interfaces";

export type PracticeCard = {
  id: string;
  term: string;
  definition: string;
  termLanguage?: Language;
  definitionLanguage?: Language;
};

type Attempt = {
  cardId: string;
  prompt: string;
  given: string;
  expected: string;
  mark: Mark;
};

const polishLetters = ["ą", "ć", "ę", "ł", "ń", "ó", "ś", "ź", "ż"];

const markTone: Record<Mark, string> = {
  correct: "border-mint/40 bg-mint/10 text-mint",
  partial: "border-amber/40 bg-amber/10 text-amber",
  incorrect: "border-rose/40 bg-rose/10 text-rose",
};

const dotTone: Record<Mark, string> = {
  correct: "bg-mint",
  partial: "bg-amber",
  incorrect: "bg-rose",
};

function clock(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function PracticeScreen({
  title,
  courseId,
  cards,
  editHref,
  exitHref,
}: {
  title: string;
  courseId: string;
  cards: PracticeCard[];
  editHref: string;
  exitHref: string;
}) {
  const t = useTranslations("PracticePage");
  const languages = useTranslations("Common");
  const [index, setIndex] = useState(0);
  const [promptSide, setPromptSide] = useState<"term" | "definition">("term");
  const [value, setValue] = useState("");
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [log, setLog] = useState<Attempt[]>([]);
  const [phase, setPhase] = useState<"practice" | "results">(cards.length ? "practice" : "results");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [saveState, setSaveState] = useState<"idle" | "saved" | "error">("idle");
  const startedAt = useRef(Date.now());
  const sessionId = useRef(crypto.randomUUID());
  const savedSession = useRef<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  const card = cards[index];
  const answerSide = promptSide === "term" ? "definition" : "term";
  const prompt = card ? card[promptSide] : "";
  const expected = card ? card[answerSide] : "";
  const promptLanguage = card
    ? promptSide === "term"
      ? card.termLanguage
      : card.definitionLanguage
    : undefined;
  const answerLanguage = card
    ? answerSide === "term"
      ? card.termLanguage
      : card.definitionLanguage
    : undefined;

  useEffect(() => {
    if (phase !== "practice" || attempt) {
      return;
    }

    const tick = () => setElapsedMs(Date.now() - startedAt.current);
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [phase, attempt]);

  useEffect(() => {
    if (phase !== "results" || log.length === 0 || savedSession.current === sessionId.current) {
      return;
    }

    const id = sessionId.current;
    savedSession.current = id;
    void saveStudySession({
      courseId,
      sessionId: id,
      elapsedMs: Date.now() - startedAt.current,
      reviews: log.map((item) => ({
        cardId: item.cardId,
        term: cards.find((card) => card.id === item.cardId)?.term ?? item.prompt,
        grade: gradeForMark(item.mark),
      })),
    }).then(
      (result) => setSaveState(result.ok ? "saved" : "error"),
      () => setSaveState("error"),
    );
  }, [phase, courseId, log, cards]);

  const keyHandlerRef = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyHandlerRef.current = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        window.location.assign(exitHref);
        return;
      }

      if (event.key !== "Enter" || event.shiftKey || phase !== "practice") {
        return;
      }

      event.preventDefault();
      if (attempt) {
        advance();
        return;
      }
      check();
    };
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keyHandlerRef.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function check(force = false) {
    if (!card || attempt) {
      return;
    }

    const given = value.trim();
    if (!given && !force) {
      return;
    }

    setAttempt({
      cardId: card.id,
      prompt,
      given,
      expected,
      mark: given ? markAnswer(given, expected) : "incorrect",
    });
  }

  function advance() {
    if (!attempt) {
      return;
    }

    const next = [...log, attempt];
    setLog(next);
    setAttempt(null);
    setValue("");

    if (index + 1 >= cards.length) {
      setPhase("results");
      return;
    }

    setIndex(index + 1);
  }

  function insertLetter(letter: string) {
    const node = field.current;
    if (!node || attempt) {
      return;
    }

    const start = node.selectionStart ?? value.length;
    const end = node.selectionEnd ?? value.length;
    const next = value.slice(0, start) + letter + value.slice(end);
    setValue(next);
    requestAnimationFrame(() => {
      node.focus();
      node.setSelectionRange(start + letter.length, start + letter.length);
    });
  }

  function playPrompt() {
    if (!prompt) {
      return;
    }

    try {
      speak(prompt, promptLanguage ?? "english");
    } catch {
      // Speech is optional.
    }
  }

  if (cards.length === 0) {
    return (
      <Chrome title={title} exitHref={exitHref}>
        <div className="mx-auto w-full max-w-lg px-4 py-16">
          <EmptyState
            title={t("emptyTitle")}
            body={t("emptyBody")}
            action={
              <a href={editHref} className="inline-flex h-9 items-center rounded-md bg-cyan px-3 text-sm font-medium text-onaccent">
                {t("edit")}
              </a>
            }
          />
        </div>
      </Chrome>
    );
  }

  if (phase === "results") {
    const correct = log.filter((item) => item.mark === "correct").length;
    const partial = log.filter((item) => item.mark === "partial").length;

    return (
      <Chrome title={title} exitHref={exitHref} elapsed={clock(elapsedMs)}>
        <div className="mx-auto w-full max-w-xl px-4 py-10">
          <p className="font-mono text-[11px] tracking-wider text-mint uppercase">{t("complete")}</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight">{t("score", { correct, total: log.length })}</h1>
          <p className="mt-2 text-sm text-muted">
            {saveState === "error" ? t("saveError") : saveState === "saved" ? t("saved") : t("saving")}
          </p>
          {partial > 0 ? <p className="mt-2 text-sm text-amber">{t("almost", { count: partial })}</p> : null}
          <a
            href={exitHref}
            className="mt-6 inline-flex h-10 items-center rounded-lg bg-cyan px-4 text-sm font-semibold text-onaccent"
          >
            {t("back")}
          </a>
          <ul className="mt-8 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {log.map((item) => (
              <li key={item.cardId} className="px-4 py-3">
                <p className="text-sm font-medium">{item.prompt}</p>
                <p className={cn("mt-1 text-sm", item.mark === "correct" ? "text-mint" : item.mark === "partial" ? "text-amber" : "text-rose")}>
                  {item.given || "—"}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </Chrome>
    );
  }

  return (
    <Chrome
      title={title}
      exitHref={exitHref}
      elapsed={clock(elapsedMs)}
      progress={
        <div className="flex items-center gap-3">
          <div className="flex flex-1 gap-1" aria-hidden="true">
            {cards.map((item, itemIndex) => {
              const done = log.find((entry) => entry.cardId === item.id);
              return (
                <span
                  key={item.id}
                  className={cn(
                    "h-1.5 flex-1 rounded-full",
                    done ? dotTone[done.mark] : itemIndex === index ? "bg-cyan" : "bg-raised",
                  )}
                />
              );
            })}
          </div>
          <span className="font-mono text-xs text-muted">
            {index + 1} / {cards.length}
          </span>
        </div>
      }
    >
      <div className="mx-auto grid w-full max-w-5xl flex-1 gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:py-8">
        <article className="mx-auto w-full max-w-2xl rounded-2xl border border-line bg-surface">
          <div className="flex items-center gap-3 border-b border-line px-5 py-3">
            <span className="font-mono text-[10px] tracking-wider text-cyan uppercase">{t("type")}</span>
            <div className="ml-auto flex rounded-lg border border-line p-0.5 text-xs">
              {(["term", "definition"] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  aria-pressed={promptSide === side}
                  disabled={Boolean(attempt)}
                  onClick={() => {
                    setPromptSide(side);
                    setValue("");
                  }}
                  className={cn(
                    "rounded-md px-2.5 py-1",
                    promptSide === side ? "bg-raised text-ink" : "text-muted",
                  )}
                >
                  {t(side)}
                </button>
              ))}
            </div>
          </div>
          <div className="px-5 py-8 sm:px-8">
            <p className="font-mono text-[10px] tracking-wider text-faint uppercase">
              {promptLanguage ? languages(`language.${promptLanguage}`) : t("promptSide")}
            </p>
            <div className="mt-2 flex items-start gap-3">
              <h1 className="text-3xl font-semibold tracking-tight">{prompt}</h1>
              <button
                type="button"
                onClick={playPrompt}
                aria-label={t("speak")}
                className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-muted hover:text-ink"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-muted">
              {t("prompt", { language: answerLanguage ? languages(`language.${answerLanguage}`) : "" })}
            </p>
            <label className="mt-6 flex flex-col gap-1.5">
              <span className="font-mono text-[10px] tracking-wider text-faint uppercase">{t("answerLabel")}</span>
              <textarea
                ref={field}
                value={value}
                rows={2}
                disabled={Boolean(attempt)}
                spellCheck={false}
                placeholder={t("placeholder")}
                onChange={(event) => setValue(event.target.value)}
                className="!min-h-24 !resize-none !rounded-xl !text-lg"
              />
            </label>
            {answerLanguage === "polish" && !attempt ? (
              <div className="mt-3 flex gap-1.5 overflow-x-auto" aria-label={t("letters")}>
                {polishLetters.map((letter) => (
                  <button
                    key={letter}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => insertLetter(letter)}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-bg text-base hover:bg-raised"
                  >
                    {letter}
                  </button>
                ))}
              </div>
            ) : null}
            {attempt ? (
              <div className={cn("mt-5 rounded-xl border px-4 py-3", markTone[attempt.mark])}>
                <p className="font-semibold">{t(attempt.mark)}</p>
                <p className="mt-1 text-sm text-ink">
                  {t("expected")}: {attempt.expected}
                </p>
                {attempt.given ? (
                  <p className="mt-1 text-sm text-muted">
                    {t("youWrote")}: {attempt.given}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className="flex items-center gap-2 border-t border-line px-5 py-4">
            {attempt ? (
              <Button className="ml-auto" onClick={advance}>
                {t("continue")}
              </Button>
            ) : (
              <>
                <Button variant="ghost" onClick={() => check(true)}>
                  {t("dontKnow")}
                </Button>
                <Button className="ml-auto" disabled={!value.trim()} onClick={() => check()}>
                  {t("check")}
                </Button>
              </>
            )}
          </div>
        </article>
        <aside className="hidden lg:block">
          <section className="rounded-xl border border-line bg-surface">
            <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">{t("log")}</h2>
            {log.length === 0 ? (
              <p className="px-4 py-4 text-sm text-muted">{t("note")}</p>
            ) : (
              <ol className="divide-y divide-line">
                {log.map((item) => (
                  <li key={item.cardId} className="px-4 py-3">
                    <p className="truncate text-sm">{item.prompt}</p>
                    <p className={cn("mt-1 truncate font-mono text-[11px]", item.mark === "correct" ? "text-mint" : item.mark === "partial" ? "text-amber" : "text-rose")}>
                      {item.given || "—"}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </Chrome>
  );
}

function Chrome({
  title,
  exitHref,
  elapsed,
  progress,
  children,
}: {
  title: string;
  exitHref: string;
  elapsed?: string;
  progress?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("PracticePage");

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-bg/80 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <a
            href={exitHref}
            aria-label={t("exit")}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </a>
          <p className="min-w-0 flex-1 truncate text-sm font-medium">{title}</p>
          {elapsed ? <span className="font-mono text-xs text-muted">{elapsed}</span> : null}
          <ThemeToggle variant="ghost" />
        </div>
        {progress ? <div className="mt-3">{progress}</div> : null}
      </header>
      {children}
    </div>
  );
}
