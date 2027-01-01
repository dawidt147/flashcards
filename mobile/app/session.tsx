import { useEffect, useMemo, useRef, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery } from "convex/react";
import * as Haptics from "expo-haptics";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Undo2, Volume2, X } from "lucide-react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { speakText } from "@/speech";
import { useThemeColors } from "@/theme";

type GradeKey = "again" | "hard" | "good" | "easy";

type StudyCard = {
  id: string;
  courseId: Id<"courses">;
  term: string;
  definition: string;
  termExample?: string;
  definitionExample?: string;
  termLanguage?: "english" | "polish";
  definitionLanguage?: "english" | "polish";
  imageUrl?: string;
  imageAlt?: string;
  imageCredit?: string;
  intervalPreviews?: Record<GradeKey, number>;
};

const REQUEUE_OFFSET = 3;
const MAX_REQUEUES_PER_CARD = 2;

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function formatInterval(ms: number): string {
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
    return `${Math.max(1, Math.round(days / 30))}mo`;
  }
  return `${Math.max(1, Math.round(days / 365))}y`;
}

function makeSessionId() {
  return `m-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function SessionScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ courseId?: string; mode?: string }>();
  const isDueMode = params.mode === "due";

  const setResult = useQuery(
    api.mobile.getSetForStudy,
    !isDueMode && params.courseId ? { courseId: params.courseId as Id<"courses"> } : "skip",
  );
  const dueResult = useQuery(api.mobile.getDueQueue, isDueMode ? {} : "skip");
  const recordSession = useMutation(api.mobile.recordMobileSession);

  // Pin cards once loaded so revalidation after saving doesn't clear the results screen.
  const [pinnedCards, setPinnedCards] = useState<StudyCard[] | null>(null);
  const [title, setTitle] = useState("Review");
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [grades, setGrades] = useState<Array<{ cardId: string; grade: GradeKey; requeued?: boolean }>>([]);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const startedAt = useRef(Date.now());
  const sessionId = useRef(makeSessionId());
  const savedOnce = useRef(false);
  const requeueCounts = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    if (pinnedCards !== null) return;
    if (isDueMode && dueResult) {
      setTitle("Review");
      setPinnedCards(dueResult.cards);
    } else if (!isDueMode && setResult) {
      setTitle(setResult.title);
      setPinnedCards(setResult.cards);
    }
  }, [isDueMode, dueResult, setResult, pinnedCards]);

  const cards = pinnedCards ?? [];
  const finished = pinnedCards !== null && cards.length > 0 && index >= cards.length;
  const current = !finished ? cards[index] : null;

  useEffect(() => {
    if (!finished || savedOnce.current || grades.length === 0) {
      return;
    }

    savedOnce.current = true;
    const elapsedMs = Date.now() - startedAt.current;
    const cardMap = new Map(cards.map((card) => [card.id, card]));
    const reviews = grades.flatMap((entry) => {
      const card = cardMap.get(entry.cardId);
      if (!card) return [];
      return [
        {
          courseId: card.courseId,
          cardId: card.id,
          term: card.term,
          grade: entry.grade,
        },
      ];
    });

    if (reviews.length === 0) return;

    setSaveState("saving");
    recordSession({
      sessionId: sessionId.current,
      elapsedMs,
      reviews,
    })
      .then((ok) => setSaveState(ok ? "saved" : "error"))
      .catch(() => setSaveState("error"));
  }, [finished, grades, cards, recordSession]);

  const counts = useMemo(() => {
    const out: Record<GradeKey, number> = { again: 0, hard: 0, good: 0, easy: 0 };
    for (const item of grades) {
      out[item.grade] += 1;
    }
    return out;
  }, [grades]);

  function onFlip() {
    Haptics.selectionAsync().catch(() => {});
    setFlipped((value) => !value);
  }

  function onGrade(grade: GradeKey) {
    if (!current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    let requeued = false;
    if (grade === "again" && pinnedCards) {
      const seen = requeueCounts.current.get(current.id) ?? 0;
      if (seen < MAX_REQUEUES_PER_CARD) {
        requeueCounts.current.set(current.id, seen + 1);
        const insertAt = Math.min(index + 1 + REQUEUE_OFFSET, pinnedCards.length);
        setPinnedCards([
          ...pinnedCards.slice(0, insertAt),
          current,
          ...pinnedCards.slice(insertAt),
        ]);
        requeued = true;
      }
    }

    setGrades((list) => [...list, { cardId: current.id, grade, requeued }]);
    setFlipped(false);
    setIndex((i) => i + 1);
  }

  function onUndo() {
    if (grades.length === 0) return;
    Haptics.selectionAsync().catch(() => {});
    const last = grades[grades.length - 1];
    const nextGrades = grades.slice(0, -1);

    if (last?.requeued && pinnedCards) {
      const prevCount = requeueCounts.current.get(last.cardId) ?? 1;
      requeueCounts.current.set(last.cardId, Math.max(0, prevCount - 1));
      const removeIdx = pinnedCards.findIndex(
        (item, idx) => idx > nextGrades.length && item.id === last.cardId,
      );
      if (removeIdx >= 0) {
        setPinnedCards([
          ...pinnedCards.slice(0, removeIdx),
          ...pinnedCards.slice(removeIdx + 1),
        ]);
      }
    }

    setGrades(nextGrades);
    setIndex((i) => Math.max(0, i - 1));
    setFlipped(true);
  }

  if (pinnedCards === null) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.cyan} />
      </SafeAreaView>
    );
  }

  if (cards.length === 0) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.closeBtn}>
            <X color={colors.muted} size={22} />
          </Pressable>
        </View>
        <View style={styles.center}>
          <Text style={[styles.emptyTitle, { color: colors.ink }]}>Nothing to study</Text>
          <Pressable
            onPress={() => router.back()}
            style={[styles.doneBtn, { backgroundColor: colors.cyan, marginTop: 16 }]}
          >
            <Text style={[styles.doneBtnText, { color: colors.onaccent }]}>Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (finished) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
        <View style={styles.resultsContainer}>
          <Text style={[styles.eyebrow, { color: colors.faint }]}>SESSION COMPLETE</Text>
          <Text style={[styles.resultsTitle, { color: colors.ink }]}>{title}</Text>
          <Text style={[styles.resultsSub, { color: colors.muted }]}>
            {saveState === "saving"
              ? "Saving reviews…"
              : saveState === "saved"
                ? "Reviews saved to your schedule."
                : saveState === "error"
                  ? "Could not save reviews."
                  : ""}
          </Text>

          <View style={[styles.statsCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            {(["again", "hard", "good", "easy"] as const).map((key) => (
              <View key={key} style={styles.statItem}>
                <Text style={[styles.statValue, { color: colors.ink }]}>{counts[key]}</Text>
                <Text style={[styles.statLabel, { color: colors.muted }]}>{key}</Text>
              </View>
            ))}
          </View>

          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.doneBtn,
              { backgroundColor: colors.cyan, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={[styles.doneBtnText, { color: colors.onaccent }]}>Done</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const activeText = flipped ? current!.definition : current!.term;
  const activeExample = flipped ? current!.definitionExample : current!.termExample;
  const activeLanguage = flipped ? current!.definitionLanguage : current!.termLanguage;

  const gradeButtons: Array<{ key: GradeKey; label: string; color: string }> = [
    { key: "again", label: "Again", color: colors.rose },
    { key: "hard", label: "Hard", color: colors.amber },
    { key: "good", label: "Good", color: colors.cyan },
    { key: "easy", label: "Easy", color: colors.mint },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.closeBtn} accessibilityLabel="Exit">
          <X color={colors.muted} size={22} />
        </Pressable>
        <View style={styles.topCenter}>
          <Text style={[styles.headerTitle, { color: colors.ink }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[styles.progressText, { color: colors.faint }]}>
            {index + 1} / {cards.length}
          </Text>
        </View>
        <Pressable
          onPress={onUndo}
          disabled={grades.length === 0}
          style={[styles.closeBtn, { opacity: grades.length === 0 ? 0.35 : 1 }]}
          accessibilityLabel="Undo"
        >
          <Undo2 color={colors.muted} size={20} />
        </Pressable>
      </View>

      <View style={styles.cardStage}>
        <Pressable
          onPress={onFlip}
          style={[styles.flashcard, { backgroundColor: colors.surface, borderColor: colors.line }]}
        >
          <View style={styles.cardTop}>
            <Text style={[styles.sideTag, { color: colors.faint }]}>
              {flipped ? "DEFINITION" : "TERM"}
              {activeLanguage ? ` · ${activeLanguage.toUpperCase()}` : ""}
            </Text>
          </View>

          <View style={styles.cardBody}>
            {!flipped && current?.imageUrl ? (
              <Image
                source={{ uri: current.imageUrl }}
                style={{
                  width: "100%",
                  height: 160,
                  borderRadius: 12,
                  marginBottom: 14,
                  backgroundColor: colors.raised,
                }}
                resizeMode="cover"
              />
            ) : null}
            <View style={styles.inlineAudioRow}>
              <Text style={[styles.cardText, { color: colors.ink }]}>{activeText}</Text>
              <Pressable
                onPress={(event) => {
                  event.stopPropagation();
                  speakText(activeText, activeLanguage);
                }}
                hitSlop={10}
                style={[styles.inlineAudioBtn, { borderColor: colors.line }]}
                accessibilityLabel="Play audio"
              >
                <Volume2 color={colors.cyan} size={17} />
              </Pressable>
            </View>
            {activeExample ? (
              <View style={styles.exampleRow}>
                <Text style={[styles.cardExample, { color: colors.muted }]}>
                  {activeExample}
                </Text>
                <Pressable
                  onPress={(event) => {
                    event.stopPropagation();
                    speakText(activeExample, activeLanguage);
                  }}
                  hitSlop={10}
                  style={[styles.inlineAudioBtnSm, { borderColor: colors.line }]}
                  accessibilityLabel="Play example audio"
                >
                  <Volume2 color={colors.muted} size={15} />
                </Pressable>
              </View>
            ) : null}
          </View>

          <Text style={[styles.tapHint, { color: colors.faint }]}>
            {flipped ? "Rate how well you knew it" : "Tap card to reveal"}
          </Text>
        </Pressable>
      </View>

      <View style={styles.bottomBar}>
        {flipped ? (
          <View style={styles.gradeGrid}>
            {gradeButtons.map((btn) => {
              const previewMs = current?.intervalPreviews?.[btn.key];
              return (
                <Pressable
                  key={btn.key}
                  onPress={() => onGrade(btn.key)}
                  style={({ pressed }) => [
                    styles.gradeBtn,
                    {
                      borderColor: btn.color,
                      backgroundColor: colors.surface,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.gradeText, { color: btn.color }]}>{btn.label}</Text>
                  {previewMs !== undefined ? (
                    <Text style={[styles.gradeInterval, { color: colors.faint }]}>
                      {formatInterval(previewMs)}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Pressable
            onPress={onFlip}
            style={({ pressed }) => [
              styles.doneBtn,
              { backgroundColor: colors.cyan, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={[styles.doneBtnText, { color: colors.onaccent }]}>Show answer</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  closeBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  topCenter: { flex: 1, alignItems: "center" },
  headerTitle: { fontSize: 15, fontWeight: "600" },
  progressText: { marginTop: 2, fontSize: 12 },
  cardStage: { flex: 1, paddingHorizontal: 20, justifyContent: "center" },
  flashcard: {
    minHeight: 360,
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    justifyContent: "space-between",
  },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sideTag: { fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  audioBtn: {
    width: 38,
    height: 38,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cardBody: { flex: 1, justifyContent: "center", alignItems: "center", paddingVertical: 24, gap: 16 },
  inlineAudioRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  inlineAudioBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  exampleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 8,
  },
  inlineAudioBtnSm: {
    width: 30,
    height: 30,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cardText: { fontSize: 30, fontWeight: "600", textAlign: "center", letterSpacing: -0.5, flexShrink: 1 },
  cardExample: { fontSize: 16, fontStyle: "italic", textAlign: "center", lineHeight: 23, flexShrink: 1 },
  tapHint: { textAlign: "center", fontSize: 12 },
  bottomBar: { padding: 20, paddingBottom: 24 },
  gradeGrid: { flexDirection: "row", gap: 8 },
  gradeBtn: {
    flex: 1,
    height: 58,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  gradeText: { fontSize: 14, fontWeight: "700" },
  gradeInterval: { fontSize: 11, fontWeight: "500" },
  resultsContainer: { flex: 1, justifyContent: "center", padding: 24 },
  eyebrow: { fontSize: 11, fontWeight: "700", letterSpacing: 1.1 },
  resultsTitle: { marginTop: 8, fontSize: 30, fontWeight: "700" },
  resultsSub: { marginTop: 6, fontSize: 15 },
  statsCard: {
    marginTop: 24,
    marginBottom: 24,
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  statItem: { alignItems: "center", flex: 1 },
  statValue: { fontSize: 24, fontWeight: "700" },
  statLabel: { marginTop: 4, fontSize: 12, textTransform: "capitalize" },
  emptyTitle: { fontSize: 20, fontWeight: "600" },
  doneBtn: {
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  doneBtnText: { fontSize: 16, fontWeight: "600" },
});
