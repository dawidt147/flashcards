"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Undo2, Volume2, X } from "lucide-react";
import { saveStudySession } from "@/lib/actions/reviews";
import { speak } from "@/lib/actions/speach";
import { ThemeToggle } from "@/components/shell/theme";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/ui/cn";
import type { Language } from "@/types/interfaces";

export type StudyCard = {
  id: string;
  courseId?: string;
  term: string;
  definition: string;
  termExample?: string;
  definitionExample?: string;
  termLanguage?: Language;
  definitionLanguage?: Language;
};

type GradeKey = "again" | "hard" | "good" | "easy";

type Grade = {
  cardId: string;
  grade: GradeKey;
};

type SessionScreenProps = {
  title: string;
  courseId: string;
  cards: StudyCard[];
  editHref?: string;
  exitHref: string;
  dashboardHref: string;
};

const gradeOrder: GradeKey[] = ["again", "hard", "good", "easy"];

const gradeTone: Record<GradeKey, string> = {
  again: "bg-rose",
  hard: "bg-amber",
  good: "bg-cyan",
  easy: "bg-mint",
};

const gradeButton: Record<GradeKey, string> = {
  again: "border-rose/40 text-rose hover:bg-rose/10",
  hard: "border-amber/40 text-amber hover:bg-amber/10",
  good: "border-cyan/40 text-cyan hover:bg-cyan/10",
  easy: "border-mint/40 text-mint hover:bg-mint/10",
};

function formatDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function SessionScreen({
  title,
  courseId,
  cards,
  editHref,
  exitHref,
  dashboardHref,
}: SessionScreenProps) {
  const t = useTranslations("SessionPage");
  const languages = useTranslations("Common");
  const [queue, setQueue] = useState(cards);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [phase, setPhase] = useState<"session" | "results">(cards.length ? "session" : "results");
  const [promptSide, setPromptSide] = useState<"term" | "definition">("term");
  const startedAt = useRef(Date.now());
  const sessionId = useRef(crypto.randomUUID());
  const savedSession = useRef<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [saveState, setSaveState] = useState<"idle" | "saved" | "error">("idle");

  const card = queue[index];
  const answerSide = promptSide === "term" ? "definition" : "term";
  const prompt = card ? card[promptSide] : "";
  const answer = card ? card[answerSide] : "";
  const promptExample = card
    ? promptSide === "term"
      ? card.termExample
      : card.definitionExample
    : undefined;
  const answerExample = card
    ? answerSide === "term"
      ? card.termExample
      : card.definitionExample
    : undefined;
  const promptLanguage = card
    ? promptSide === "term"
      ? card.termLanguage
      : card.definitionLanguage
    : undefined;

  useEffect(() => {
    if (phase !== "session") {
      return;
    }

    const tick = () => setElapsedMs(Date.now() - startedAt.current);
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target;
      if (target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }

      if (event.key === "Escape") {
        window.location.assign(exitHref);
        return;
      }

      if (phase !== "session" || !card) {
        return;
      }

      if (event.key === " ") {
        event.preventDefault();
        if (!revealed) {
          setRevealed(true);
        }
        return;
      }

      if (event.key === "p" || event.key === "P") {
        speakSide(
          revealed ? answer : prompt,
          revealed ? sideLanguage(card, answerSide) : promptLanguage,
        );
        return;
      }

      if (event.key === "d" || event.key === "D") {
        setPromptSide((side) => (side === "term" ? "definition" : "term"));
        setRevealed(false);
        return;
      }

      if (!revealed) {
        return;
      }

      const grade = gradeOrder[Number(event.key) - 1];
      if (grade) {
        event.preventDefault();
        record(grade);
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function speakSide(text: string, language: Language | undefined) {
    if (!text) {
      return;
    }

    try {
      speak(text, language ?? "english");
    } catch {
      // Speech is optional. A browser without it should still grade the card.
    }
  }

  function record(grade: GradeKey) {
    if (!card || !revealed) {
      return;
    }

    const next = [...grades, { cardId: card.id, grade }];
    setGrades(next);

    if (index + 1 >= queue.length) {
      setPhase("results");
      return;
    }

    setIndex(index + 1);
    setRevealed(false);
  }

  useEffect(() => {
    if (phase !== "results" || grades.length === 0 || savedSession.current === sessionId.current) {
      return;
    }

    const id = sessionId.current;
    savedSession.current = id;
    const elapsedMs = Date.now() - startedAt.current;
    const groups = new Map<string, Array<{ cardId: string; term: string; grade: GradeKey }>>();

    for (const grade of grades) {
      const card = queue.find((item) => item.id === grade.cardId);
      const owner = card?.courseId ?? courseId;
      const bucket = groups.get(owner) ?? [];
      bucket.push({
        cardId: grade.cardId,
        term: card?.term ?? "",
        grade: grade.grade,
      });
      groups.set(owner, bucket);
    }

    void Promise.all(
      [...groups].map(([owner, reviews]) =>
        saveStudySession({
          courseId: owner,
          sessionId: id,
          elapsedMs,
          reviews,
        }),
      ),
    ).then(
      (results) => setSaveState(results.every((result) => result.ok) ? "saved" : "error"),
      () => setSaveState("error"),
    );
  }, [phase, courseId, grades, queue]);

  function undo() {
    if (grades.length === 0) {
      return;
    }

    if (phase === "results") {
      sessionId.current = crypto.randomUUID();
      savedSession.current = null;
      setSaveState("idle");
    }

    const next = grades.slice(0, -1);
    setGrades(next);
    setIndex(next.length);
    setRevealed(true);
    setPhase("session");
  }

  function reviewMistakes() {
    const missedIds = new Set(grades.filter((item) => item.grade === "again").map((item) => item.cardId));
    const missed = queue.filter((item) => missedIds.has(item.id));

    if (missed.length === 0) {
      return;
    }

    startedAt.current = Date.now();
    sessionId.current = crypto.randomUUID();
    savedSession.current = null;
    setSaveState("idle");
    setElapsedMs(0);
    setQueue(missed);
    setGrades([]);
    setIndex(0);
    setRevealed(false);
    setPhase("session");
  }

  if (cards.length === 0) {
    return (
      <SessionChrome title={title} editHref={editHref} exitHref={exitHref}>
        <div className="mx-auto flex w-full max-w-lg flex-1 items-center px-4">
          <EmptyState
            title={t("emptyTitle")}
            body={t("emptyBody")}
            action={
              <a
                href={editHref}
                className="inline-flex h-9 items-center rounded-md border border-line bg-surface px-3 text-sm font-medium hover:bg-raised"
              >
                {t("edit")}
              </a>
            }
          />
        </div>
      </SessionChrome>
    );
  }

  if (phase === "results") {
    return (
      <Results
        title={title}
        queue={queue}
        grades={grades}
        elapsedMs={elapsedMs}
        saveState={saveState}
        editHref={editHref}
        exitHref={exitHref}
        dashboardHref={dashboardHref}
        onReview={reviewMistakes}
        onUndo={undo}
      />
    );
  }

  const counts = countGrades(grades);
  const progress = queue.length === 0 ? 0 : (grades.length / queue.length) * 100;

  return (
    <SessionChrome
      title={title}
      editHref={editHref}
      exitHref={exitHref}
      progress={
        <div className="mt-3">
          <div className="flex items-center gap-3">
            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-raised">
              <div className="h-full bg-cyan" style={{ width: `${progress}%` }} />
            </div>
            <p className="shrink-0 font-mono text-xs text-muted">
              {index + 1} / {queue.length}
              <span className="text-faint"> · {formatDuration(elapsedMs)}</span>
            </p>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {gradeOrder.map((grade) => (
              <span key={grade} className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted">
                <span className={cn("h-1.5 w-1.5 rounded-full", gradeTone[grade])} />
                {counts[grade]}
              </span>
            ))}
          </div>
        </div>
      }
    >
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-8">
        <article className="w-full rounded-2xl border border-line bg-surface px-6 py-14 text-center sm:px-10">
          <p className="font-mono text-[11px] tracking-wider text-faint uppercase">
            {sideCaption(
              t,
              languages,
              revealed ? answerSide : promptSide,
              revealed ? sideLanguage(card, answerSide) : promptLanguage,
            )}
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <p className="text-3xl font-semibold tracking-tight sm:text-5xl">
              {revealed ? answer : prompt}
            </p>
            <button
              type="button"
              aria-label={t("speak")}
              onClick={() =>
                speakSide(
                  revealed ? answer : prompt,
                  revealed ? sideLanguage(card, answerSide) : promptLanguage,
                )
              }
              className="inline-grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-muted hover:text-ink"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>
          {(revealed ? answerExample : promptExample) ? (
            <div className="mt-5 flex items-center justify-center gap-2.5">
              <p className="max-w-xl text-base italic text-muted sm:text-lg">
                {revealed ? answerExample : promptExample}
              </p>
              <button
                type="button"
                aria-label={t("speak")}
                onClick={() =>
                  speakSide(
                    (revealed ? answerExample : promptExample) ?? "",
                    revealed ? sideLanguage(card, answerSide) : promptLanguage,
                  )
                }
                className="inline-grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-muted hover:text-ink"
              >
                <Volume2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}
          {revealed ? <p className="mt-6 text-sm text-faint">{prompt}</p> : null}
        </article>

        <div className="mt-6 flex w-full items-center gap-3">
          <button
            type="button"
            onClick={undo}
            disabled={grades.length === 0}
            className="inline-flex h-9 items-center gap-1.5 text-sm text-muted hover:text-ink disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
            {t("undo")}
          </button>
          <div className="ml-auto flex h-9 rounded-md border border-line p-0.5 font-mono text-[11px]">
            {(["term", "definition"] as const).map((side) => (
              <button
                key={side}
                type="button"
                aria-pressed={promptSide === side}
                onClick={() => {
                  setPromptSide(side);
                  setRevealed(false);
                }}
                className={cn(
                  "rounded px-2.5",
                  promptSide === side ? "bg-raised text-ink" : "text-muted",
                )}
              >
                {t(side)}
              </button>
            ))}
          </div>
        </div>

        {revealed ? (
          <div className="mt-4 grid w-full grid-cols-4 gap-2">
            {gradeOrder.map((grade, gradeIndex) => (
              <button
                key={grade}
                type="button"
                onClick={() => record(grade)}
                className={cn(
                  "flex h-12 items-center justify-center gap-2 rounded-lg border bg-surface text-sm font-medium",
                  gradeButton[grade],
                )}
              >
                {t(grade)}
                <kbd className="rounded border border-current/30 px-1 font-mono text-[10px]">{gradeIndex + 1}</kbd>
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-xl border border-line bg-raised text-sm font-medium hover:border-faint sm:mx-auto sm:w-auto sm:min-w-64"
          >
            {t("showAnswer")}
            <kbd className="rounded border border-line px-1.5 font-mono text-[10px] text-faint">space</kbd>
          </button>
        )}
      </div>

      <p className="hidden items-center justify-center gap-4 px-4 pb-6 font-mono text-[11px] text-faint md:flex">
        <span>space {t("showAnswer")}</span>
        <span>1–4 {t("rate")}</span>
        <span>P {t("speak")}</span>
        <span>D {t("direction")}</span>
        <span>esc {t("exit")}</span>
      </p>
    </SessionChrome>
  );
}

function Results({
  title,
  queue,
  grades,
  elapsedMs,
  saveState,
  editHref,
  exitHref,
  dashboardHref,
  onReview,
  onUndo,
}: {
  title: string;
  queue: StudyCard[];
  grades: Grade[];
  elapsedMs: number;
  saveState: "idle" | "saved" | "error";
  editHref?: string;
  exitHref: string;
  dashboardHref: string;
  onReview: () => void;
  onUndo: () => void;
}) {
  const t = useTranslations("SessionPage");
  const counts = countGrades(grades);
  const known = counts.good + counts.easy;
  const percent = grades.length === 0 ? 0 : Math.round((known / grades.length) * 100);
  const mistakes = grades
    .filter((item) => item.grade === "again")
    .map((item) => queue.find((card) => card.id === item.cardId))
    .filter((card): card is StudyCard => Boolean(card));

  return (
    <SessionChrome title={title} editHref={editHref} exitHref={exitHref}>
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <p className="font-mono text-[11px] tracking-wider text-mint uppercase">{t("complete")}</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">{t("reviewed", { count: grades.length })}</h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          {saveState === "error" ? t("saveError") : saveState === "saved" ? t("saved") : t("saving")}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {mistakes.length > 0 ? (
            <Button variant="secondary" onClick={onReview}>
              {t("reviewMistakes", { count: mistakes.length })}
            </Button>
          ) : null}
          <a
            href={dashboardHref}
            className="inline-flex h-9 items-center justify-center rounded-md bg-cyan px-3 text-sm font-medium text-onaccent hover:brightness-110"
          >
            {t("back")}
          </a>
          <Button variant="ghost" onClick={onUndo}>
            {t("undo")}
          </Button>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <Stat label={t("known")} value={`${percent}%`} detail={t("knownDetail", { known, total: grades.length })} />
          <Stat label={t("time")} value={formatDuration(elapsedMs)} />
          <Stat label={t("ratings")} value={String(grades.length)} detail={gradeOrder.map((grade) => `${t(grade)} ${counts[grade]}`).join(" · ")} />
        </div>

        <div className="mt-4 h-2 overflow-hidden rounded-full bg-raised">
          <div className="flex h-full">
            {gradeOrder.map((grade) => (
              <div
                key={grade}
                className={gradeTone[grade]}
                style={{ width: grades.length ? `${(counts[grade] / grades.length) * 100}%` : "0%" }}
              />
            ))}
          </div>
        </div>

        <section className="mt-6 rounded-xl border border-line bg-surface p-4">
          <h2 className="font-mono text-[11px] tracking-wider text-faint uppercase">{t("mistakes")}</h2>
          {mistakes.length === 0 ? (
            <p className="mt-3 text-sm text-muted">{t("noMistakes")}</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {mistakes.map((card) => (
                <li key={card.id} className="py-3">
                  <p className="font-medium">{card.term}</p>
                  <p className="text-sm text-muted">{card.definition}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </SessionChrome>
  );
}

function SessionChrome({
  title,
  editHref,
  exitHref,
  progress,
  children,
}: {
  title: string;
  editHref?: string;
  exitHref: string;
  progress?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("SessionPage");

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
          {editHref ? (
            <a href={editHref} className="text-sm text-muted hover:text-ink">
              {t("edit")}
            </a>
          ) : null}
          <ThemeToggle variant="ghost" />
        </div>
        {progress}
      </header>
      {children}
    </div>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="font-mono text-[11px] tracking-wider text-faint uppercase">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      {detail ? <p className="mt-1 text-xs text-muted">{detail}</p> : null}
    </div>
  );
}

function countGrades(grades: Grade[]) {
  return {
    again: grades.filter((item) => item.grade === "again").length,
    hard: grades.filter((item) => item.grade === "hard").length,
    good: grades.filter((item) => item.grade === "good").length,
    easy: grades.filter((item) => item.grade === "easy").length,
  };
}

function sideLanguage(card: StudyCard | undefined, side: "term" | "definition") {
  if (!card) {
    return undefined;
  }

  return side === "term" ? card.termLanguage : card.definitionLanguage;
}

function sideCaption(
  t: (key: "term" | "definition") => string,
  languages: (key: `language.${Language}`) => string,
  side: "term" | "definition",
  language: Language | undefined,
) {
  const name = t(side);
  if (!language) {
    return name;
  }

  return `${name} · ${languages(`language.${language}`)}`;
}
