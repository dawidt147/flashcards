import { createEmptyCard, fsrs, Rating, type Card, type Grade, type State } from "ts-fsrs";

export type ReviewGrade = "again" | "hard" | "good" | "easy";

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

function getScheduler(enableFuzz: boolean, requestRetention = 0.9) {
  return fsrs({
    enable_fuzz: enableFuzz,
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

export function applyFsrsReview(
  existing: FsrsCardState | null,
  grade: ReviewGrade,
  now: number,
  requestRetention = 0.9,
): FsrsCardState {
  const card = toFsrsCard(existing, now);
  const result = getScheduler(true, requestRetention).next(card, new Date(now), ratingMap[grade]);
  return fromFsrsCard(result.card);
}

export function previewFsrsIntervals(
  existing: FsrsCardState | null,
  now: number,
  requestRetention = 0.9,
): Record<ReviewGrade, number> {
  const card = toFsrsCard(existing, now);
  const record = getScheduler(false, requestRetention).repeat(card, new Date(now));
  return {
    again: Math.max(60_000, record[Rating.Again].card.due.getTime() - now),
    hard: Math.max(60_000, record[Rating.Hard].card.due.getTime() - now),
    good: Math.max(60_000, record[Rating.Good].card.due.getTime() - now),
    easy: Math.max(60_000, record[Rating.Easy].card.due.getTime() - now),
  };
}

export function replayReviewsToFsrsState(
  reviews: Array<{ grade: ReviewGrade; at: number }>,
): FsrsCardState | null {
  if (reviews.length === 0) {
    return null;
  }
  const ordered = [...reviews].sort((a, b) => a.at - b.at);
  let state: FsrsCardState | null = null;
  for (const review of ordered) {
    state = applyFsrsReview(state, review.grade, review.at);
  }
  return state;
}
