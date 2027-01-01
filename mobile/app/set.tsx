import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery } from "convex/react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowLeft, Brain, Pencil, Play, Trash2, Volume2 } from "lucide-react-native";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import { speakText } from "@/speech";
import { useThemeColors } from "@/theme";

const langBadge: Record<string, string> = {
  english: "EN",
  polish: "PL",
};

export default function SetDetailScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const { courseId } = useLocalSearchParams<{ courseId?: string }>();
  const set = useQuery(
    api.mobile.getSetForStudy,
    courseId ? { courseId: courseId as Id<"courses"> } : "skip",
  );
  const deleteSet = useMutation(api.mobile.deleteMobileSet);

  if (set === undefined) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.cyan} />
      </SafeAreaView>
    );
  }

  if (!set) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg, padding: 24 }]}>
        <Text style={[styles.notFound, { color: colors.ink }]}>Set not found</Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backButton, { borderColor: colors.line, backgroundColor: colors.surface }]}
        >
          <Text style={{ color: colors.ink, fontWeight: "600" }}>Go back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const firstCard = set.cards[0];
  const pairLabel =
    firstCard?.termLanguage && firstCard?.definitionLanguage
      ? `${langBadge[firstCard.termLanguage] ?? firstCard.termLanguage} → ${langBadge[firstCard.definitionLanguage] ?? firstCard.definitionLanguage}`
      : null;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
      <View style={[styles.topBar, { borderBottomColor: colors.line }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          style={[styles.iconButton, { borderColor: colors.line, backgroundColor: colors.surface }]}
        >
          <ArrowLeft color={colors.ink} size={18} />
        </Pressable>
        <Text style={[styles.topMeta, { color: colors.faint }]}>
          {set.cards.length} {set.cards.length === 1 ? "TERM" : "TERMS"}
          {pairLabel ? ` · ${pairLabel}` : ""}
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            onPress={() =>
              router.push({ pathname: "/editor", params: { courseId: set.courseId } })
            }
            hitSlop={10}
            accessibilityLabel="Edit set"
            style={[styles.iconButton, { borderColor: colors.line, backgroundColor: colors.surface }]}
          >
            <Pencil color={colors.ink} size={16} />
          </Pressable>
          <Pressable
            onPress={() =>
              Alert.alert(
                "Delete set?",
                `Delete “${set.title}”? All cards inside will be permanently removed.`,
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Delete",
                    style: "destructive",
                    onPress: async () => {
                      await deleteSet({ courseId: set.courseId });
                      router.back();
                    },
                  },
                ],
              )
            }
            hitSlop={10}
            accessibilityLabel="Delete set"
            style={[styles.iconButton, { borderColor: colors.line, backgroundColor: colors.surface }]}
          >
            <Trash2 color={colors.rose} size={16} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.eyebrow, { color: colors.faint }]}>FLASHCARD SET</Text>
        <Text style={[styles.title, { color: colors.ink }]}>{set.title}</Text>
        {set.description ? (
          <Text style={[styles.description, { color: colors.muted }]}>{set.description}</Text>
        ) : null}

        {set.dueCount > 0 ? (
          <View style={[styles.duePill, { backgroundColor: colors.raised }]}>
            <Text style={[styles.duePillText, { color: colors.cyan }]}>
              {set.dueCount} {set.dueCount === 1 ? "card" : "cards"} due for review
            </Text>
          </View>
        ) : null}

        {/* Actions */}
        <View style={styles.actionsRow}>
          <Pressable
            disabled={set.cards.length === 0}
            onPress={() =>
              router.push({ pathname: "/session", params: { courseId: set.courseId } })
            }
            style={({ pressed }) => [
              styles.actionPrimary,
              {
                backgroundColor: colors.cyan,
                opacity: set.cards.length === 0 ? 0.5 : pressed ? 0.85 : 1,
              },
            ]}
          >
            <Play color={colors.onaccent} size={15} fill={colors.onaccent} />
            <Text style={[styles.actionPrimaryText, { color: colors.onaccent }]}>Study</Text>
          </Pressable>

          <Pressable
            disabled={set.cards.length === 0}
            onPress={() =>
              router.push({ pathname: "/practice", params: { courseId: set.courseId } })
            }
            style={({ pressed }) => [
              styles.actionSecondary,
              {
                backgroundColor: colors.surface,
                borderColor: colors.line,
                opacity: set.cards.length === 0 ? 0.5 : pressed ? 0.8 : 1,
              },
            ]}
          >
            <Brain color={colors.violet} size={16} />
            <Text style={[styles.actionSecondaryText, { color: colors.ink }]}>Practice</Text>
          </Pressable>
        </View>

        {/* Terms */}
        <Text style={[styles.sectionTitle, { color: colors.faint }]}>TERMS</Text>
        {set.cards.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              This set has no cards yet.
            </Text>
          </View>
        ) : (
          <View style={styles.cardList}>
            {set.cards.map((card, index) => (
              <View
                key={card.id}
                style={[styles.termCard, { backgroundColor: colors.surface, borderColor: colors.line }]}
              >
                <View style={styles.termHeader}>
                  <Text style={[styles.termIndex, { color: colors.faint }]}>
                    {String(index + 1).padStart(2, "0")}
                  </Text>
                  <Pressable
                    onPress={() => speakText(card.term, card.termLanguage)}
                    hitSlop={10}
                    style={[styles.speakButton, { backgroundColor: colors.raised }]}
                  >
                    <Volume2 color={colors.cyan} size={15} />
                  </Pressable>
                </View>
                {card.imageUrl ? (
                  <Image
                    source={{ uri: card.imageUrl }}
                    style={{
                      width: "100%",
                      height: 150,
                      borderRadius: 10,
                      marginBottom: 10,
                      backgroundColor: colors.raised,
                    }}
                    resizeMode="cover"
                  />
                ) : null}
                <Text style={[styles.termText, { color: colors.ink }]}>{card.term}</Text>
                {card.termExample ? (
                  <Text style={[styles.exampleText, { color: colors.muted }]}>
                    {card.termExample}
                  </Text>
                ) : null}
                <View style={[styles.termDivider, { backgroundColor: colors.line }]} />
                <Text style={[styles.defText, { color: colors.muted }]}>{card.definition}</Text>
                {card.definitionExample ? (
                  <Text style={[styles.exampleText, { color: colors.faint }]}>
                    {card.definitionExample}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  notFound: { fontSize: 18, fontWeight: "600", marginBottom: 14 },
  backButton: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  topMeta: { fontSize: 11, fontWeight: "700", letterSpacing: 0.9 },
  content: { padding: 20, paddingBottom: 48 },
  eyebrow: { fontSize: 11, fontWeight: "600", letterSpacing: 1 },
  title: { marginTop: 6, fontSize: 28, fontWeight: "700", letterSpacing: -0.5 },
  description: { marginTop: 6, fontSize: 15, lineHeight: 22 },
  duePill: {
    marginTop: 12,
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  duePillText: { fontSize: 12, fontWeight: "600" },
  actionsRow: { marginTop: 20, flexDirection: "row", gap: 10 },
  actionPrimary: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  actionPrimaryText: { fontSize: 15, fontWeight: "600" },
  actionSecondary: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  actionSecondaryText: { fontSize: 15, fontWeight: "600" },
  sectionTitle: {
    marginTop: 26,
    marginBottom: 10,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  emptyCard: { borderRadius: 14, borderWidth: 1, padding: 18 },
  emptyText: { fontSize: 14, textAlign: "center" },
  cardList: { gap: 10 },
  termCard: { borderRadius: 14, borderWidth: 1, padding: 14 },
  termHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  termIndex: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  speakButton: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  termText: { fontSize: 16, fontWeight: "600", lineHeight: 22 },
  exampleText: { marginTop: 4, fontSize: 13, fontStyle: "italic", lineHeight: 19 },
  termDivider: { height: 1, marginVertical: 10 },
  defText: { fontSize: 15, lineHeight: 21 },
});
