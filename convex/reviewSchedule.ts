export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const AGAIN_MS = 10 * MINUTE;
export const HARD_MS = 12 * HOUR;
export const GOOD_MS = DAY;
export const EASY_MS = 4 * DAY;
export const MAX_MS = 180 * DAY;

export const languageLabels: Record<string, string> = {
  english: "EN",
  polish: "PL",
};

export type ReviewGrade = "again" | "hard" | "good" | "easy";

export type ReviewEvent = {
  cardId: string;
  grade: ReviewGrade;
  _creationTime: number;
  courseId?: string;
  term?: string;
  sessionId?: string;
  elapsedMs?: number;
};

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function nextInterval(previousMs: number | null, grade: ReviewGrade) {
  const learning = previousMs === null || previousMs <= AGAIN_MS;

  if (grade === "again") {
    return AGAIN_MS;
  }

  if (learning) {
    if (grade === "hard") return HARD_MS;
    if (grade === "good") return GOOD_MS;
    return EASY_MS;
  }

  if (grade === "hard") {
    return Math.min(Math.max(Math.round(previousMs * 1.2), HARD_MS), MAX_MS);
  }

  if (grade === "good") {
    return Math.min(Math.max(Math.round(previousMs * 2.5), GOOD_MS), MAX_MS);
  }

  return Math.min(Math.max(Math.round(previousMs * 3), EASY_MS), MAX_MS);
}

export function computeDueCardIds(reviews: Array<ReviewEvent>, now: number) {
  const ordered = [...reviews].sort((a, b) => a._creationTime - b._creationTime);
  const state = new Map<string, { dueAt: number; intervalMs: number }>();

  for (const review of ordered) {
    const previous = state.get(review.cardId);
    const intervalMs = nextInterval(previous?.intervalMs ?? null, review.grade);
    state.set(review.cardId, {
      dueAt: review._creationTime + intervalMs,
      intervalMs,
    });
  }

  const due = new Map<string, number>();
  for (const [cardId, schedule] of state.entries()) {
    if (schedule.dueAt <= now) {
      due.set(cardId, schedule.dueAt);
    }
  }
  return due;
}

export function sortCards<T extends { order?: number | null; id: string }>(cards: T[]) {
  return [...cards].sort((left, right) => {
    const a = left.order ?? Number.MAX_SAFE_INTEGER;
    const b = right.order ?? Number.MAX_SAFE_INTEGER;
    return a - b || left.id.localeCompare(right.id);
  });
}

export function utcDayKey(ms: number, tzOffsetMinutes = 0) {
  const d = new Date(ms - tzOffsetMinutes * MINUTE);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export function computeProgress(
  reviews: Array<{
    cardId: string;
    courseId: string;
    term: string;
    grade: ReviewGrade;
    sessionId: string;
    elapsedMs: number;
    _creationTime: number;
  }>,
  courseTitleById: Map<string, string>,
  now: number,
  tzOffsetMinutes = 0,
) {
  const ordered = [...reviews].sort((a, b) => a._creationTime - b._creationTime);

  let passedCount = 0;
  const dayCounts = new Map<string, number>();
  const cardState = new Map<string, { dueAt: number; intervalMs: number }>();
  const missesByCard = new Map<
    string,
    { cardId: string; courseId: string; term: string; misses: number }
  >();
  const sessionsMap = new Map<
    string,
    {
      sessionId: string;
      courseId: string;
      reviewedAt: number;
      total: number;
      passed: number;
      elapsedMs: number;
    }
  >();

  for (const review of ordered) {
    const isPass = review.grade === "good" || review.grade === "easy";
    if (isPass) passedCount += 1;

    const dayKey = utcDayKey(review._creationTime, tzOffsetMinutes);
    dayCounts.set(dayKey, (dayCounts.get(dayKey) ?? 0) + 1);

    const previous = cardState.get(review.cardId);
    const intervalMs = nextInterval(previous?.intervalMs ?? null, review.grade);
    cardState.set(review.cardId, {
      dueAt: review._creationTime + intervalMs,
      intervalMs,
    });

    if (!isPass) {
      const current = missesByCard.get(review.cardId);
      if (current) {
        current.misses += 1;
      } else {
        missesByCard.set(review.cardId, {
          cardId: review.cardId,
          courseId: review.courseId,
          term: review.term,
          misses: 1,
        });
      }
    }

    const existingSession = sessionsMap.get(review.sessionId);
    if (existingSession) {
      existingSession.total += 1;
      if (isPass) existingSession.passed += 1;
      existingSession.reviewedAt = Math.max(existingSession.reviewedAt, review._creationTime);
      existingSession.elapsedMs = Math.max(existingSession.elapsedMs, review.elapsedMs);
    } else {
      sessionsMap.set(review.sessionId, {
        sessionId: review.sessionId,
        courseId: review.courseId,
        reviewedAt: review._creationTime,
        total: 1,
        passed: isPass ? 1 : 0,
        elapsedMs: review.elapsedMs,
      });
    }
  }

  let streakDays = 0;
  const todayKey = utcDayKey(now, tzOffsetMinutes);
  const yesterdayKey = utcDayKey(now - DAY, tzOffsetMinutes);
  let cursorMs = dayCounts.has(todayKey)
    ? now
    : dayCounts.has(yesterdayKey)
      ? now - DAY
      : 0;

  while (cursorMs > 0 && dayCounts.has(utcDayKey(cursorMs, tzOffsetMinutes))) {
    streakDays += 1;
    cursorMs -= DAY;
  }

  const last7Days = Array.from({ length: 7 }, (_, idx) => {
    const dayMs = now - (6 - idx) * DAY;
    const key = utcDayKey(dayMs, tzOffsetMinutes);
    const label = DAY_LABELS[new Date(dayMs - tzOffsetMinutes * MINUTE).getUTCDay()];
    return {
      key,
      label,
      count: dayCounts.get(key) ?? 0,
      isToday: idx === 6,
    };
  });

  let dueCount = 0;
  let masteredCount = 0;
  let learningCount = 0;
  for (const schedule of cardState.values()) {
    if (schedule.dueAt <= now) {
      dueCount += 1;
    } else if (schedule.intervalMs >= EASY_MS) {
      masteredCount += 1;
    } else {
      learningCount += 1;
    }
  }

  const troubleTerms = [...missesByCard.values()]
    .filter((item) => courseTitleById.has(item.courseId))
    .sort((a, b) => b.misses - a.misses || a.term.localeCompare(b.term))
    .slice(0, 6)
    .map((item) => ({
      ...item,
      setTitle: courseTitleById.get(item.courseId) ?? "Set",
    }));

  const recentSessions = [...sessionsMap.values()]
    .sort((a, b) => b.reviewedAt - a.reviewedAt)
    .slice(0, 8)
    .map((session) => ({
      ...session,
      setTitle: courseTitleById.get(session.courseId) ?? "Deleted set",
      hasSet: courseTitleById.has(session.courseId),
    }));

  return {
    totalReviews: reviews.length,
    sessionCount: sessionsMap.size,
    accuracy: reviews.length > 0 ? Math.round((passedCount / reviews.length) * 100) : null,
    streakDays,
    dueCount,
    masteredCount,
    learningCount,
    last7Days,
    troubleTerms,
    recentSessions,
  };
}
