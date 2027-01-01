"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Undo2, Volume2, X } from "lucide-react";
import { saveCardReview } from "@/lib/actions/reviews";
import { speak } from "@/lib/actions/speach";
import {
  formatInterval,
  nextFsrsPreviewState,
  previewFsrsIntervals,
  type FsrsCardState,
} from "@/lib/fsrs";
import { ThemeToggle } from "@/components/shell/theme";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { sanitizeRichText, stripRichText } from "@/lib/richtext/sanitize";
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
  imageUrl?: string;
  imageAlt?: string;
  imageCredit?: string;
  fsrsState?: FsrsCardState | null;
};

type GradeKey = "again" | "hard" | "good" | "easy";

type Grade = {
  cardId: string;
  grade: GradeKey;
  requeued?: boolean;
};

import type { StudySettingsValue } from "@/lib/convex/studySettings";

type SessionScreenProps = {
  title: string;
  courseId: string;
  cards: StudyCard[];
  editHref?: string;
  exitHref: string;
  dashboardHref: string;
  studySettings?: StudySettingsValue;
};

const MAX_REQUEUES_PER_CARD = 3;
const REQUEUE_OFFSET = 3;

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
  studySettings,
}: SessionScreenProps) {
  const t = useTranslations("SessionPage");
  const languages = useTranslations("Common");
  const showIntervalPreviews = studySettings?.showIntervalPreviews ?? true;
  const requeueAgain = studySettings?.requeueAgain ?? true;
  const targetRetention = studySettings?.targetRetention ?? 0.9;
  const [queue, setQueue] = useState<StudyCard[]>(cards);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [revealedAt, setRevealedAt] = useState(0);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [phase, setPhase] = useState<"session" | "results">(cards.length ? "session" : "results");
  const [promptSide, setPromptSide] = useState<"term" | "definition">(
    studySettings?.defaultPromptSide ?? "term",
  );
  const startedAt = useRef(0);
  const sessionId = useRef("");
  const requeueCounts = useRef<Map<string, number>>(new Map());
  const [elapsedMs, setElapsedMs] = useState(0);
  const [pendingSaves, setPendingSaves] = useState(0);
  const [hadSaveError, setHadSaveError] = useState(false);

  useEffect(() => {
    if (!startedAt.current) {
      startedAt.current = Date.now();
    }
    if (!sessionId.current) {
      sessionId.current = crypto.randomUUID();
    }
  }, []);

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

  const intervals = useMemo(() => {
    if (!showIntervalPreviews || !card || !revealed || !revealedAt) {
      return null;
    }
    return previewFsrsIntervals(card.fsrsState ?? null, revealedAt, targetRetention);
  }, [showIntervalPreviews, card, revealed, revealedAt, targetRetention]);

  useEffect(() => {
    if (phase !== "session") {
      return;
    }

    const tick = () => {
      if (startedAt.current) {
        setElapsedMs(Date.now() - startedAt.current);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  function revealCard() {
    setRevealedAt(Date.now());
    setRevealed(true);
  }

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

    const now = Date.now();
    const owner = card.courseId ?? courseId;
    const activeSessionId = sessionId.current || crypto.randomUUID();
    sessionId.current = activeSessionId;
    const currentElapsed = startedAt.current ? now - startedAt.current : 0;

    // Save incrementally per card so closing the tab mid-session never loses progress
    setPendingSaves((count) => count + 1);
    void saveCardReview({
      courseId: owner,
      cardId: card.id,
      term: card.term,
      grade,
      sessionId: activeSessionId,
      elapsedMs: currentElapsed,
    }).then(
      (result) => {
        setPendingSaves((count) => Math.max(0, count - 1));
        if (!result.ok) {
          setHadSaveError(true);
        }
      },
      () => {
        setPendingSaves((count) => Math.max(0, count - 1));
        setHadSaveError(true);
      },
    );

    const predictedState = nextFsrsPreviewState(card.fsrsState ?? null, grade, now, targetRetention);
    let nextQueue = queue;
    let requeued = false;

    // Re-queue "Again" cards within the current Lesson so the user actively recalls them
    if (grade === "again" && requeueAgain) {
      const seenRequeues = requeueCounts.current.get(card.id) ?? 0;
      if (seenRequeues < MAX_REQUEUES_PER_CARD) {
        requeueCounts.current.set(card.id, seenRequeues + 1);
        const insertAt = Math.min(index + 1 + REQUEUE_OFFSET, queue.length);
        nextQueue = [
          ...queue.slice(0, insertAt),
          { ...card, fsrsState: predictedState },
          ...queue.slice(insertAt),
        ];
        setQueue(nextQueue);
        requeued = true;
      }
    }

    const nextGrades = [...grades, { cardId: card.id, grade, requeued }];
    setGrades(nextGrades);

    if (index + 1 >= nextQueue.length) {
      setElapsedMs(currentElapsed);
      setPhase("results");
      return;
    }

    setIndex(index + 1);
    setRevealed(false);
  }

  // Keep latest keyboard handler in a ref so the listener is attached once
  const keyHandlerRef = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyHandlerRef.current = (event: KeyboardEvent) => {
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
          revealCard();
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
    };
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keyHandlerRef.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function undo() {
    if (grades.length === 0) {
      return;
    }

    const last = grades[grades.length - 1];
    const next = grades.slice(0, -1);

    // If the last action re-queued a card further ahead in the queue, remove that added copy
    if (last?.requeued) {
      const prevCount = requeueCounts.current.get(last.cardId) ?? 1;
      requeueCounts.current.set(last.cardId, Math.max(0, prevCount - 1));
      const removeIdx = queue.findIndex((item, idx) => idx > next.length && item.id === last.cardId);
      if (removeIdx !== -1) {
        setQueue([...queue.slice(0, removeIdx), ...queue.slice(removeIdx + 1)]);
      }
    }

    setGrades(next);
    setIndex(next.length);
    setRevealedAt(Date.now());
    setRevealed(true);
    setPhase("session");
  }

  function reviewMistakes() {
    const missedIds = new Set(grades.filter((item) => item.grade === "again").map((item) => item.cardId));
    const seen = new Set<string>();
    const missed = queue.filter((item) => {
      if (!missedIds.has(item.id) || seen.has(item.id)) {
        return false;
      }
      seen.add(item.id);
      return true;
    });

    if (missed.length === 0) {
      return;
    }

    startedAt.current = Date.now();
    sessionId.current = crypto.randomUUID();
    requeueCounts.current.clear();
    setHadSaveError(false);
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

  const saveState: "idle" | "saved" | "error" = hadSaveError
    ? "error"
    : pendingSaves > 0
      ? "idle"
      : "saved";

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
          {card.imageUrl && !revealed ? (
            <div className="mx-auto mt-5 max-w-sm overflow-hidden rounded-xl border border-line bg-bg">
              <img
                src={card.imageUrl}
                alt={card.imageAlt ?? stripRichText(card.term)}
                className="max-h-52 w-full object-cover"
              />
              {card.imageCredit ? (
                <p className="border-t border-line px-2.5 py-1 font-mono text-[10px] text-faint">
                  {card.imageCredit}
                </p>
              ) : null}
            </div>
          ) : null}
          <div className="mt-6 flex items-center justify-center gap-3">
            <div
              className="rte text-3xl font-semibold tracking-tight sm:text-5xl [&_code]:rounded [&_code]:bg-raised [&_code]:px-2 [&_code]:font-mono [&_code]:text-[0.8em] [&_code]:text-cyan"
              dangerouslySetInnerHTML={{
                __html: sanitizeRichText(revealed ? answer : prompt),
              }}
            />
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
                  "flex h-14 flex-col items-center justify-center gap-0.5 rounded-lg border bg-surface text-sm font-medium",
                  gradeButton[grade],
                )}
              >
                <span className="inline-flex items-center gap-1.5">
                  {t(grade)}
                  <kbd className="rounded border border-current/30 px-1 font-mono text-[10px]">
                    {gradeIndex + 1}
                  </kbd>
                </span>
                {intervals ? (
                  <span className="font-mono text-[10px] opacity-75">
                    {formatInterval(intervals[grade])}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={revealCard}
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
  const seenMistakes = new Set<string>();
  const mistakes = grades
    .filter((item) => item.grade === "again")
    .map((item) => queue.find((card) => card.id === item.cardId))
    .filter((card): card is StudyCard => {
      if (!card || seenMistakes.has(card.id)) return false;
      seenMistakes.add(card.id);
      return true;
    });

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
