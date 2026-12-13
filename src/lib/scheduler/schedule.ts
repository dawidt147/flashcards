import type { ReviewGrade } from "@/lib/convex/reviews";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const AGAIN_MS = 10 * MINUTE;
const HARD_MS = 12 * HOUR;
const GOOD_MS = DAY;
const EASY_MS = 4 * DAY;
const MAX_MS = 180 * DAY;

export type ScheduleReview = {
  cardId: string;
  grade: ReviewGrade;
  at: number;
};

export type CardSchedule = {
  cardId: string;
  dueAt: number;
  intervalMs: number;
};

function nextInterval(previousMs: number | null, grade: ReviewGrade) {
  const learning = previousMs === null || previousMs <= AGAIN_MS;

  if (grade === "again") {
    return AGAIN_MS;
  }

  if (learning) {
    if (grade === "hard") {
      return HARD_MS;
    }
    if (grade === "good") {
      return GOOD_MS;
    }
    return EASY_MS;
  }

  const factor = grade === "hard" ? 1.2 : grade === "good" ? 2.5 : 3;
  return Math.min(MAX_MS, Math.round(previousMs * factor));
}

export function scheduleCards(reviews: ScheduleReview[]): CardSchedule[] {
  const ordered = [...reviews].sort((left, right) => left.at - right.at);
  const state = new Map<string, CardSchedule>();

  for (const review of ordered) {
    const previous = state.get(review.cardId);
    const intervalMs = nextInterval(previous?.intervalMs ?? null, review.grade);
    state.set(review.cardId, {
      cardId: review.cardId,
      intervalMs,
      dueAt: review.at + intervalMs,
    });
  }

  return [...state.values()];
}

export function dueSchedules(reviews: ScheduleReview[], now: number) {
  return scheduleCards(reviews).filter((card) => card.dueAt <= now);
}
