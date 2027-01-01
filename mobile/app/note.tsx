import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery } from "convex/react";
import * as Haptics from "expo-haptics";
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Folder,
  Pencil,
  Trash2,
  Volume2,
} from "lucide-react-native";
import { api } from "@convex/_generated/api";
import { HighlightedCode } from "@/code-highlight";
import { speakText } from "@/speech";
import { useThemeColors } from "@/theme";

const langBadge: Record<"english" | "polish", string> = {
  english: "EN",
  polish: "PL",
};

function looksLikeCodeBlock(block: string): boolean {
  const trimmed = block.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("```")) return true;
  if (!trimmed.includes("\n")) return false;
  return /^(import |export |const |let |var |type |interface |function |class |declare |return |assert\.|\/\/)/m.test(
    trimmed,
  );
}

function parseFormattedChunks(text: string): Array<{ kind: "text" | "code"; value: string; language?: string }> {
  const result: Array<{ kind: "text" | "code"; value: string; language?: string }> = [];
  const fenceRegex = /```([a-z0-9_-]*)\n?([\s\S]*?)```/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(text)) !== null) {
    const before = text.slice(lastIndex, match.index).trim();
    if (before) {
      for (const part of before.split(/\n{2,}/)) {
        result.push({
          kind: looksLikeCodeBlock(part) ? "code" : "text",
          value: part,
        });
      }
    }
    result.push({
      kind: "code",
      language: match[1] || undefined,
      value: match[2].replace(/\n$/, ""),
    });
    lastIndex = fenceRegex.lastIndex;
  }

  const tail = text.slice(lastIndex).trim();
  if (tail) {
    for (const part of tail.split(/\n{2,}/)) {
      result.push({
        kind: looksLikeCodeBlock(part) ? "code" : "text",
        value: part,
      });
    }
  }

  return result;
}

function FormattedNoteText({
  text,
  textColor,
  borderColor,
  isSecondary = false,
}: {
  text: string;
  textColor: string;
  bgColor: string;
  borderColor: string;
  isSecondary?: boolean;
}) {
  if (!text.trim()) {
    return (
      <Text style={[isSecondary ? styles.secondaryText : styles.primaryText, { color: textColor }]}>
        —
      </Text>
    );
  }
  const chunks = parseFormattedChunks(text);
  return (
    <View style={{ gap: 10 }}>
      {chunks.map((chunk, idx) =>
        chunk.kind === "code" ? (
          <View
            key={idx}
            style={[styles.codeCard, { backgroundColor: "#011627", borderColor }]}
          >
            {chunk.language ? (
              <View style={[styles.codeCardHeader, { borderBottomColor: borderColor }]}>
                <Text style={[styles.codeLangLabel, { color: "#7fdbca" }]}>
                  {chunk.language.toUpperCase()}
                </Text>
              </View>
            ) : null}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.codeScrollContent}
            >
              <HighlightedCode code={chunk.value} language={chunk.language} />
            </ScrollView>
          </View>
        ) : (
          <Text
            key={idx}
            style={[isSecondary ? styles.secondaryText : styles.primaryText, { color: textColor }]}
          >
            {chunk.value}
          </Text>
        ),
      )}
    </View>
  );
}

export default function NoteReaderScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug?: string }>();
  const note = useQuery(api.mobile.getNoteBySlug, slug ? { slug } : "skip");
  const markRead = useMutation(api.mobile.markNoteRead);
  const deleteNote = useMutation(api.mobile.deleteMobileNote);

  const [showAll, setShowAll] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [marking, setMarking] = useState(false);

  if (note === undefined) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.cyan} />
      </SafeAreaView>
    );
  }

  if (!note) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg, padding: 24 }]}>
        <Text style={[styles.notFoundTitle, { color: colors.ink }]}>Note not found</Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backPill, { borderColor: colors.line, backgroundColor: colors.surface }]}
        >
          <Text style={{ color: colors.ink, fontWeight: "600" }}>Go back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  function toggleParagraph(id: string) {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleMarkRead() {
    if (!note || marking) return;
    setMarking(true);
    try {
      await markRead({ noteId: note.id });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } finally {
      setMarking(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
      {/* Top Bar */}
      <View style={[styles.topBar, { borderBottomColor: colors.line }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          style={[styles.iconButton, { borderColor: colors.line, backgroundColor: colors.surface }]}
        >
          <ArrowLeft color={colors.ink} size={18} />
        </Pressable>

        <Text style={[styles.langPill, { color: colors.faint }]}>
          {langBadge[note.primaryLanguage]} → {langBadge[note.secondaryLanguage]}
        </Text>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Pressable
            onPress={() => setShowAll((v) => !v)}
            style={[
              styles.toggleButton,
              {
                borderColor: showAll ? colors.cyan : colors.line,
                backgroundColor: colors.surface,
              },
            ]}
          >
            {showAll ? (
              <EyeOff color={colors.cyan} size={15} />
            ) : (
              <Eye color={colors.muted} size={15} />
            )}
            <Text style={[styles.toggleText, { color: showAll ? colors.cyan : colors.muted }]}>
              {showAll ? "Hide all" : "Show all"}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => router.push({ pathname: "/note-editor", params: { slug: note.slug } })}
            hitSlop={10}
            accessibilityLabel="Edit note"
            style={[styles.iconButton, { borderColor: colors.line, backgroundColor: colors.surface }]}
          >
            <Pencil color={colors.muted} size={15} />
          </Pressable>
          <Pressable
            onPress={() =>
              Alert.alert("Delete note?", `Delete “${note.title}”? This cannot be undone.`, [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Delete",
                  style: "destructive",
                  onPress: async () => {
                    await deleteNote({ noteId: note.id });
                    router.back();
                  },
                },
              ])
            }
            hitSlop={10}
            accessibilityLabel="Delete note"
            style={[styles.iconButton, { borderColor: colors.line, backgroundColor: colors.surface }]}
          >
            <Trash2 color={colors.rose} size={16} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.eyebrow, { color: colors.faint }]}>BILINGUAL NOTE</Text>
        <Text style={[styles.title, { color: colors.ink }]}>{note.title}</Text>
        {note.titleSecondary ? (
          <Text style={[styles.subtitle, { color: colors.muted }]}>{note.titleSecondary}</Text>
        ) : null}

        {note.folderSlug || (note.tags && note.tags.length > 0) ? (
          <View style={styles.metaChips}>
            {note.folderSlug ? (
              <View
                style={[
                  styles.metaBadge,
                  { backgroundColor: colors.surface, borderColor: colors.line },
                ]}
              >
                <Folder color={colors.cyan} size={12} />
                <Text style={[styles.metaBadgeText, { color: colors.muted }]}>
                  {note.folderSlug}
                </Text>
              </View>
            ) : null}
            {(note.tags ?? []).map((tag) => (
              <View
                key={tag}
                style={[
                  styles.metaBadge,
                  { backgroundColor: colors.raised, borderColor: colors.line },
                ]}
              >
                <Text style={[styles.metaBadgeText, { color: colors.muted }]}>#{tag}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={[styles.hint, { color: colors.faint }]}>
          Tap any translatable block to reveal its translation.
        </Text>

        <View style={styles.paragraphs}>
          {note.paragraphs.map((paragraph, index) => {
            const blockType = paragraph.type ?? "paragraph";
            const revealed = showAll || Boolean(revealedIds[paragraph.id]);

            if (blockType === "code") {
              const langLabel = (paragraph.language || "code").toUpperCase();
              return (
                <View
                  key={paragraph.id}
                  style={[
                    styles.codeCard,
                    { backgroundColor: "#011627", borderColor: colors.line },
                  ]}
                >
                  <View style={[styles.codeCardHeader, { borderBottomColor: colors.line }]}>
                    <Text style={[styles.codeLangLabel, { color: colors.cyan }]}>{langLabel}</Text>
                    <Text style={[styles.sharedTag, { color: colors.faint }]}>SHARED CODE</Text>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.codeScrollContent}
                  >
                    <HighlightedCode code={paragraph.primary} language={paragraph.language} />
                  </ScrollView>
                </View>
              );
            }

            if (blockType === "image") {
              return (
                <View
                  key={paragraph.id}
                  style={[
                    styles.imageCard,
                    { backgroundColor: colors.surface, borderColor: colors.line },
                  ]}
                >
                  {paragraph.imageUrl ? (
                    <Image
                      source={{ uri: paragraph.imageUrl }}
                      style={styles.noteImage}
                      resizeMode="contain"
                    />
                  ) : null}
                  {paragraph.primary || paragraph.imageCredit ? (
                    <View style={[styles.imageCaptionBox, { borderTopColor: colors.line }]}>
                      {paragraph.primary ? (
                        <Text style={[styles.imageCaption, { color: colors.muted }]}>
                          {paragraph.primary}
                        </Text>
                      ) : null}
                      {paragraph.imageCredit ? (
                        <Text style={[styles.imageCredit, { color: colors.faint }]}>
                          {paragraph.imageCredit}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            }

            if (blockType === "heading") {
              return (
                <Pressable
                  key={paragraph.id}
                  onPress={() => toggleParagraph(paragraph.id)}
                  style={({ pressed }) => [
                    styles.headingCard,
                    {
                      borderBottomColor: revealed ? colors.cyan : colors.line,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.headingPrimary, { color: colors.ink }]}>
                    {paragraph.primary}
                  </Text>
                  {revealed && paragraph.secondary ? (
                    <Text style={[styles.headingSecondary, { color: colors.muted }]}>
                      {paragraph.secondary}
                    </Text>
                  ) : null}
                </Pressable>
              );
            }

            if (blockType === "quote") {
              return (
                <Pressable
                  key={paragraph.id}
                  onPress={() => toggleParagraph(paragraph.id)}
                  style={({ pressed }) => [
                    styles.quoteCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.line,
                      borderLeftColor: colors.cyan,
                      opacity: pressed ? 0.92 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.quotePrimary, { color: colors.ink }]}>
                    “{paragraph.primary}”
                  </Text>
                  {revealed ? (
                    <View style={[styles.translationBox, { borderTopColor: colors.line }]}>
                      <Text style={[styles.quoteSecondary, { color: colors.muted }]}>
                        {paragraph.secondary || "—"}
                      </Text>
                    </View>
                  ) : (
                    <Text style={[styles.tapToReveal, { color: colors.faint }]}>
                      Tap to reveal translation
                    </Text>
                  )}
                </Pressable>
              );
            }

            return (
              <Pressable
                key={paragraph.id}
                onPress={() => toggleParagraph(paragraph.id)}
                style={({ pressed }) => [
                  styles.paragraphCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: revealed ? colors.cyan : colors.line,
                    opacity: pressed ? 0.92 : 1,
                  },
                ]}
              >
                <View style={styles.paragraphHeader}>
                  <Text style={[styles.paragraphIndex, { color: colors.faint }]}>
                    {String(index + 1).padStart(2, "0")}
                  </Text>
                  <Pressable
                    onPress={() => speakText(paragraph.primary, note.primaryLanguage)}
                    hitSlop={10}
                    style={[styles.speakButton, { backgroundColor: colors.raised }]}
                  >
                    <Volume2 color={colors.cyan} size={15} />
                  </Pressable>
                </View>

                <FormattedNoteText
                  text={paragraph.primary}
                  textColor={colors.ink}
                  bgColor={colors.bg}
                  borderColor={colors.line}
                />

                {revealed ? (
                  <View style={[styles.translationBox, { borderTopColor: colors.line }]}>
                    <FormattedNoteText
                      text={paragraph.secondary}
                      textColor={colors.muted}
                      bgColor={colors.bg}
                      borderColor={colors.line}
                      isSecondary
                    />
                  </View>
                ) : (
                  <Text style={[styles.tapToReveal, { color: colors.faint }]}>
                    Tap to reveal translation
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={handleMarkRead}
          disabled={marking}
          style={({ pressed }) => [
            styles.readButton,
            {
              backgroundColor: note.readAt ? colors.surface : colors.cyan,
              borderColor: note.readAt ? colors.mint : colors.cyan,
              opacity: marking ? 0.6 : pressed ? 0.85 : 1,
            },
          ]}
        >
          <CheckCircle2 color={note.readAt ? colors.mint : colors.onaccent} size={18} />
          <Text
            style={[
              styles.readButtonText,
              { color: note.readAt ? colors.mint : colors.onaccent },
            ]}
          >
            {note.readAt ? "Marked as read" : marking ? "Saving…" : "Mark as read"}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  notFoundTitle: { fontSize: 18, fontWeight: "600", marginBottom: 14 },
  backPill: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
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
  langPill: { fontSize: 12, fontWeight: "700", letterSpacing: 1 },
  toggleButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 34,
  },
  toggleText: { fontSize: 12, fontWeight: "600" },
  content: { padding: 20, paddingBottom: 48 },
  eyebrow: { fontSize: 11, fontWeight: "600", letterSpacing: 1 },
  title: { marginTop: 6, fontSize: 28, fontWeight: "700", letterSpacing: -0.5 },
  subtitle: { marginTop: 6, fontSize: 16 },
  metaChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 12,
  },
  metaBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  metaBadgeText: { fontSize: 11, fontWeight: "600" },
  hint: { marginTop: 14, fontSize: 12 },
  paragraphs: { marginTop: 16, gap: 12 },
  headingCard: {
    paddingTop: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  headingPrimary: { fontSize: 20, fontWeight: "700", letterSpacing: -0.3 },
  headingSecondary: { marginTop: 4, fontSize: 15, fontWeight: "500" },
  quoteCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderLeftWidth: 3,
    padding: 16,
  },
  quotePrimary: { fontSize: 16, lineHeight: 24, fontStyle: "italic" },
  quoteSecondary: { fontSize: 14, lineHeight: 21, fontStyle: "italic" },
  codeCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  codeCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  codeLangLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  sharedTag: { fontSize: 10, fontWeight: "600", letterSpacing: 0.8 },
  codeScrollContent: { padding: 14 },
  imageCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  noteImage: {
    width: "100%",
    height: 220,
    backgroundColor: "#0b1020",
  },
  imageCaptionBox: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 2,
  },
  imageCaption: { fontSize: 13 },
  imageCredit: { fontSize: 11 },
  paragraphCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  paragraphHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  paragraphIndex: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  speakButton: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { fontSize: 16, lineHeight: 24 },
  codeBox: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  codeText: {
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 12.5,
    lineHeight: 19,
  },
  translationBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  secondaryText: { fontSize: 15, lineHeight: 22 },
  tapToReveal: { marginTop: 10, fontSize: 12 },
  readButton: {
    marginTop: 24,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  readButtonText: { fontSize: 15, fontWeight: "600" },
});
