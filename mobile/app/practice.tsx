import { useMemo, useRef, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery } from "convex/react";
import * as Haptics from "expo-haptics";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Check, RotateCcw, Volume2, X } from "lucide-react-native";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import { speakText } from "@/speech";
import { useThemeColors } from "@/theme";

type QuizMode = "choice" | "typed";

type AnswerRecord = {
  courseId: Id<"courses">;
  cardId: string;
  term: string;
  correct: boolean;
};

function normalizeAnswer(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:'"()]/g, "")
    .replace(/\s+/g, " ");
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function PracticeScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const { courseId } = useLocalSearchParams<{ courseId?: string }>();
  const set = useQuery(
    api.mobile.getSetForStudy,
    courseId ? { courseId: courseId as Id<"courses"> } : "skip",
  );
  const recordSession = useMutation(api.mobile.recordMobileSession);

  const [mode, setMode] = useState<QuizMode>("choice");
  const [round, setRound] = useState(0);
  const [index, setIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [typedValue, setTypedValue] = useState("");
  const [checked, setChecked] = useState<null | { correct: boolean }>(null);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [finished, setFinished] = useState(false);

  const startedAt = useRef(Date.now());
  const sessionIdRef = useRef(`practice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const deck = useMemo(() => {
    if (!set?.cards) return [];
    return shuffle(set.cards);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [set?.courseId, set?.cards.length, round]);

  const current = deck[index];

  const choices = useMemo(() => {
    if (!current || deck.length === 0) return [];
    const distractors = shuffle(
      deck
        .filter((c) => c.id !== current.id && c.definition.trim() !== current.definition.trim())
        .map((c) => c.definition),
    ).slice(0, 3);
    return shuffle([current.definition, ...distractors]);
  }, [current, deck]);

  if (set === undefined) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.cyan} />
      </SafeAreaView>
    );
  }

  if (!set || deck.length === 0) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg, padding: 24 }]}>
        <Text style={[styles.emptyTitle, { color: colors.ink }]}>No cards to practice</Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.doneButton, { backgroundColor: colors.cyan }]}
        >
          <Text style={{ color: colors.onaccent, fontWeight: "600" }}>Close</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  function switchMode(nextMode: QuizMode) {
    setMode(nextMode);
    setIndex(0);
    setSelectedChoice(null);
    setTypedValue("");
    setChecked(null);
    setAnswers([]);
    setFinished(false);
    startedAt.current = Date.now();
    sessionIdRef.current = `practice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function restart() {
    setRound((r) => r + 1);
    setIndex(0);
    setSelectedChoice(null);
    setTypedValue("");
    setChecked(null);
    setAnswers([]);
    setFinished(false);
    startedAt.current = Date.now();
    sessionIdRef.current = `practice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  async function pickChoice(option: string) {
    if (checked || !current) return;
    const correct = option === current.definition;
    setSelectedChoice(option);
    setChecked({ correct });
    await Haptics.notificationAsync(
      correct
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Error,
    );
  }

  async function checkTyped() {
    if (checked || !current || !typedValue.trim()) return;
    const correct = normalizeAnswer(typedValue) === normalizeAnswer(current.definition);
    setChecked({ correct });
    await Haptics.notificationAsync(
      correct
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Error,
    );
  }

  async function advance(overrideCorrect?: boolean) {
    if (!current || !checked) return;
    const finalCorrect = overrideCorrect ?? checked.correct;
    const nextAnswers: AnswerRecord[] = [
      ...answers,
      {
        courseId: current.courseId,
        cardId: current.id,
        term: current.term,
        correct: finalCorrect,
      },
    ];
    setAnswers(nextAnswers);

    if (index + 1 >= deck.length) {
      setFinished(true);
      const elapsedMs = Date.now() - startedAt.current;
      await recordSession({
        sessionId: sessionIdRef.current,
        elapsedMs,
        reviews: nextAnswers.map((a) => ({
          courseId: a.courseId,
          cardId: a.cardId,
          term: a.term,
          grade: a.correct ? "good" : "again",
        })),
      }).catch(() => {});
      return;
    }

    setIndex((i) => i + 1);
    setSelectedChoice(null);
    setTypedValue("");
    setChecked(null);
  }

  if (finished) {
    const correctCount = answers.filter((a) => a.correct).length;
    const pct = answers.length > 0 ? Math.round((correctCount / answers.length) * 100) : 0;

    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
        <View style={styles.resultWrap}>
          <Text style={[styles.eyebrow, { color: colors.faint }]}>PRACTICE COMPLETE</Text>
          <Text style={[styles.resultScore, { color: pct >= 80 ? colors.mint : colors.cyan }]}>
            {pct}%
          </Text>
          <Text style={[styles.resultSub, { color: colors.muted }]}>
            {correctCount} of {answers.length} correct · {set.title}
          </Text>

          <View style={styles.resultActions}>
            <Pressable
              onPress={restart}
              style={[
                styles.resultSecondary,
                { backgroundColor: colors.surface, borderColor: colors.line },
              ]}
            >
              <RotateCcw color={colors.ink} size={16} />
              <Text style={[styles.resultSecondaryText, { color: colors.ink }]}>Practice again</Text>
            </Pressable>
            <Pressable
              onPress={() => router.back()}
              style={[styles.resultPrimary, { backgroundColor: colors.cyan }]}
            >
              <Text style={[styles.resultPrimaryText, { color: colors.onaccent }]}>Done</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const progressPct = Math.round(((index + (checked ? 1 : 0)) / deck.length) * 100);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        {/* Top bar */}
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            style={[styles.closeButton, { borderColor: colors.line, backgroundColor: colors.surface }]}
          >
            <X color={colors.ink} size={18} />
          </Pressable>

          <View style={[styles.modeToggle, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Pressable
              onPress={() => switchMode("choice")}
              style={[styles.modePill, mode === "choice" && { backgroundColor: colors.raised }]}
            >
              <Text style={[styles.modeText, { color: mode === "choice" ? colors.ink : colors.muted }]}>
                Choice
              </Text>
            </Pressable>
            <Pressable
              onPress={() => switchMode("typed")}
              style={[styles.modePill, mode === "typed" && { backgroundColor: colors.raised }]}
            >
              <Text style={[styles.modeText, { color: mode === "typed" ? colors.ink : colors.muted }]}>
                Type
              </Text>
            </Pressable>
          </View>

          <Text style={[styles.counter, { color: colors.muted }]}>
            {index + 1}/{deck.length}
          </Text>
        </View>

        <View style={[styles.progressTrack, { backgroundColor: colors.raised }]}>
          <View
            style={[styles.progressFill, { width: `${progressPct}%`, backgroundColor: colors.cyan }]}
          />
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Prompt card */}
          <View style={[styles.promptCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <View style={styles.promptHeader}>
              <Text style={[styles.eyebrow, { color: colors.faint }]}>TERM</Text>
              <Pressable
                onPress={() => speakText(current.term, current.termLanguage)}
                hitSlop={10}
                style={[styles.speakButton, { backgroundColor: colors.raised }]}
              >
                <Volume2 color={colors.cyan} size={16} />
              </Pressable>
            </View>
            <Text style={[styles.promptTerm, { color: colors.ink }]}>{current.term}</Text>
            {current.termExample ? (
              <Text style={[styles.promptExample, { color: colors.muted }]}>
                {current.termExample}
              </Text>
            ) : null}
          </View>

          {mode === "choice" ? (
            <View style={styles.choicesList}>
              {choices.map((option) => {
                const isSelected = selectedChoice === option;
                const isCorrectOption = option === current.definition;

                let borderColor = colors.line;
                let bgColor = colors.surface;
                if (checked) {
                  if (isCorrectOption) {
                    borderColor = colors.mint;
                    bgColor = colors.raised;
                  } else if (isSelected && !isCorrectOption) {
                    borderColor = colors.rose;
                  }
                }

                return (
                  <Pressable
                    key={option}
                    disabled={Boolean(checked)}
                    onPress={() => pickChoice(option)}
                    style={({ pressed }) => [
                      styles.choiceButton,
                      {
                        borderColor,
                        backgroundColor: bgColor,
                        opacity: !checked && pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.choiceText, { color: colors.ink }]}>{option}</Text>
                    {checked && isCorrectOption ? <Check color={colors.mint} size={16} /> : null}
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View style={styles.typedWrap}>
              <TextInput
                value={typedValue}
                onChangeText={setTypedValue}
                editable={!checked}
                placeholder="Type the definition…"
                placeholderTextColor={colors.faint}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={checkTyped}
                style={[
                  styles.typedInput,
                  {
                    backgroundColor: colors.surface,
                    borderColor: checked
                      ? checked.correct
                        ? colors.mint
                        : colors.rose
                      : colors.line,
                    color: colors.ink,
                  },
                ]}
              />

              {!checked ? (
                <Pressable
                  disabled={!typedValue.trim()}
                  onPress={checkTyped}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    {
                      backgroundColor: colors.cyan,
                      opacity: !typedValue.trim() ? 0.5 : pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.primaryButtonText, { color: colors.onaccent }]}>Check</Text>
                </Pressable>
              ) : null}
            </View>
          )}

          {checked ? (
            <View style={[styles.feedbackCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              <Text
                style={[
                  styles.feedbackTitle,
                  { color: checked.correct ? colors.mint : colors.rose },
                ]}
              >
                {checked.correct ? "Correct!" : "Not quite"}
              </Text>
              {!checked.correct ? (
                <Text style={[styles.feedbackAnswer, { color: colors.ink }]}>
                  Answer: {current.definition}
                </Text>
              ) : null}

              <View style={styles.feedbackActions}>
                {!checked.correct && mode === "typed" ? (
                  <Pressable
                    onPress={() => advance(true)}
                    style={[styles.overrideButton, { borderColor: colors.line }]}
                  >
                    <Text style={[styles.overrideText, { color: colors.muted }]}>
                      I was right
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => advance()}
                  style={[styles.nextButton, { backgroundColor: colors.cyan }]}
                >
                  <Text style={[styles.primaryButtonText, { color: colors.onaccent }]}>
                    {index + 1 >= deck.length ? "See results" : "Next"}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 18, fontWeight: "600", marginBottom: 14 },
  doneButton: { borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  modeToggle: {
    flexDirection: "row",
    borderRadius: 10,
    borderWidth: 1,
    padding: 3,
  },
  modePill: { borderRadius: 7, paddingHorizontal: 14, paddingVertical: 6 },
  modeText: { fontSize: 12, fontWeight: "600" },
  counter: { fontSize: 13, fontWeight: "600", minWidth: 36, textAlign: "right" },
  progressTrack: { height: 3, width: "100%" },
  progressFill: { height: 3 },
  content: { padding: 20, paddingBottom: 40 },
  eyebrow: { fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  promptCard: { borderRadius: 16, borderWidth: 1, padding: 20 },
  promptHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  speakButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  promptTerm: { fontSize: 24, fontWeight: "700", lineHeight: 32 },
  promptExample: { marginTop: 8, fontSize: 14, fontStyle: "italic", lineHeight: 20 },
  choicesList: { marginTop: 18, gap: 10 },
  choiceButton: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  choiceText: { fontSize: 15, fontWeight: "500", flex: 1 },
  typedWrap: { marginTop: 18, gap: 12 },
  typedInput: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  primaryButton: {
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: { fontSize: 15, fontWeight: "600" },
  feedbackCard: {
    marginTop: 18,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  feedbackTitle: { fontSize: 15, fontWeight: "700" },
  feedbackAnswer: { fontSize: 15, lineHeight: 22 },
  feedbackActions: { flexDirection: "row", gap: 10, marginTop: 4 },
  overrideButton: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  overrideText: { fontSize: 13, fontWeight: "600" },
  nextButton: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  resultWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  resultScore: { marginTop: 10, fontSize: 56, fontWeight: "700", letterSpacing: -1.5 },
  resultSub: { marginTop: 8, fontSize: 15, textAlign: "center" },
  resultActions: { marginTop: 32, flexDirection: "row", gap: 10, width: "100%" },
  resultSecondary: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  resultSecondaryText: { fontSize: 14, fontWeight: "600" },
  resultPrimary: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  resultPrimaryText: { fontSize: 15, fontWeight: "600" },
});
