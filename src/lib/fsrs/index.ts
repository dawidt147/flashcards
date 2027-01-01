import { createEmptyCard, fsrs, Rating, type Card, type Grade, type State } from "ts-fsrs";
import type { ReviewGrade } from "@/lib/convex/reviews";

export type FsrsCardState = {
  dueAt: number;
  stability: number;
  difficulty: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  state: number;
  lastReviewAt?: number;
};

function getPreviewScheduler(requestRetention = 0.9) {
  return fsrs({
    enable_fuzz: false,
    maximum_interval: 365,
    request_retention: requestRetention,
  });
}

const ratingMap: Record<ReviewGrade, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

function toFsrsCard(state: FsrsCardState | null, now: number): Card {
  if (!state) {
    return createEmptyCard(new Date(now));
  }
  return {
    due: new Date(state.dueAt),
    stability: state.stability,
    difficulty: state.difficulty,
    scheduled_days: state.scheduledDays,
    learning_steps: state.learningSteps,
    reps: state.reps,
    lapses: state.lapses,
    state: state.state as State,
    last_review: state.lastReviewAt ? new Date(state.lastReviewAt) : undefined,
  };
}

function fromFsrsCard(card: Card): FsrsCardState {
  return {
    dueAt: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    lastReviewAt: card.last_review ? card.last_review.getTime() : undefined,
  };
}

export function previewFsrsIntervals(
  existing: FsrsCardState | null | undefined,
  now: number,
  requestRetention = 0.9,
): Record<ReviewGrade, number> {
  const card = toFsrsCard(existing ?? null, now);
  const record = getPreviewScheduler(requestRetention).repeat(card, new Date(now));
  return {
    again: Math.max(60_000, record[Rating.Again].card.due.getTime() - now),
    hard: Math.max(60_000, record[Rating.Hard].card.due.getTime() - now),
    good: Math.max(60_000, record[Rating.Good].card.due.getTime() - now),
    easy: Math.max(60_000, record[Rating.Easy].card.due.getTime() - now),
  };
}

export function nextFsrsPreviewState(
  existing: FsrsCardState | null | undefined,
  grade: ReviewGrade,
  now: number,
  requestRetention = 0.9,
): FsrsCardState {
  const card = toFsrsCard(existing ?? null, now);
  const result = getPreviewScheduler(requestRetention).next(card, new Date(now), ratingMap[grade]);
  return fromFsrsCard(result.card);
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function formatInterval(ms: number): string {
  if (ms < HOUR) {
    return `${Math.max(1, Math.round(ms / MINUTE))}m`;
  }
  if (ms < DAY) {
    return `${Math.max(1, Math.round(ms / HOUR))}h`;
  }
  const days = Math.round(ms / DAY);
  if (days < 30) {
    return `${days}d`;
  }
  if (days < 365) {
    const months = Math.max(1, Math.round(days / 30));
    return `${months}mo`;
  }
  const years = Math.max(1, Math.round(days / 365));
  return `${years}y`;
}
