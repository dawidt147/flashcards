import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery } from "convex/react";
import {
  ActivityIndicator,
  Alert,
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
import { Plus, Trash2, X } from "lucide-react-native";
import { api } from "@convex/_generated/api";
import { useThemeColors } from "@/theme";

type ParagraphDraft = {
  key: string;
  primary: string;
  secondary: string;
};

let draftCounter = 1;
function makeDraft(primary = "", secondary = ""): ParagraphDraft {
  return { key: `p-${draftCounter++}`, primary, secondary };
}

export default function NoteEditorScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug?: string }>();
  const existingNote = useQuery(api.mobile.getNoteBySlug, slug ? { slug } : "skip");
  const saveNote = useMutation(api.mobile.saveMobileNote);

  const [initialized, setInitialized] = useState(!slug);
  const [title, setTitle] = useState("");
  const [titleSecondary, setTitleSecondary] = useState("");
  const [primaryLanguage, setPrimaryLanguage] = useState<"english" | "polish">("english");
  const [paragraphs, setParagraphs] = useState<ParagraphDraft[]>([makeDraft()]);
  const [saving, setSaving] = useState(false);

  const secondaryLanguage = primaryLanguage === "english" ? "polish" : "english";

  useEffect(() => {
    if (!slug || initialized || existingNote === undefined) return;
    if (existingNote) {
      setTitle(existingNote.title);
      setTitleSecondary(existingNote.titleSecondary);
      setPrimaryLanguage(existingNote.primaryLanguage);
      setParagraphs(
        existingNote.paragraphs.length > 0
          ? existingNote.paragraphs.map((p) => makeDraft(p.primary, p.secondary))
          : [makeDraft()],
      );
    }
    setInitialized(true);
  }, [slug, existingNote, initialized]);

  if (slug && existingNote === undefined) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.cyan} />
      </SafeAreaView>
    );
  }

  async function handleSave() {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      const res = await saveNote({
        ...(existingNote ? { noteId: existingNote.id } : {}),
        title: title.trim(),
        titleSecondary: titleSecondary.trim(),
        primaryLanguage,
        secondaryLanguage,
        paragraphs: paragraphs.map(({ primary, secondary }) => ({ primary, secondary })),
      });
      router.replace({ pathname: "/note", params: { slug: res.slug } });
    } catch (error) {
      Alert.alert(
        "Could not save note",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  function updateParagraph(key: string, field: "primary" | "secondary", value: string) {
    setParagraphs((prev) =>
      prev.map((item) => (item.key === key ? { ...item, [field]: value } : item)),
    );
  }

  function removeParagraph(key: string) {
    setParagraphs((prev) => (prev.length > 1 ? prev.filter((item) => item.key !== key) : prev));
  }

  const primaryLabel = primaryLanguage === "english" ? "English" : "Polish";
  const secondaryLabel = secondaryLanguage === "english" ? "English" : "Polish";

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
      <View style={[styles.topBar, { borderBottomColor: colors.line }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          style={[styles.iconButton, { borderColor: colors.line, backgroundColor: colors.surface }]}
        >
          <X color={colors.ink} size={18} />
        </Pressable>
        <Text style={[styles.topTitle, { color: colors.ink }]}>
          {existingNote ? "Edit note" : "New note"}
        </Text>
        <Pressable
          onPress={handleSave}
          disabled={!title.trim() || saving}
          style={[
            styles.saveButton,
            { backgroundColor: colors.cyan, opacity: !title.trim() || saving ? 0.5 : 1 },
          ]}
        >
          <Text style={[styles.saveText, { color: colors.onaccent }]}>
            {saving ? "Saving..." : "Save"}
          </Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={[styles.sectionLabel, { color: colors.faint }]}>LANGUAGES</Text>
          <View style={styles.langRow}>
            {([
              { primary: "english", label: "English → Polish" },
              { primary: "polish", label: "Polish → English" },
            ] as const).map((item) => {
              const active = primaryLanguage === item.primary;
              return (
                <Pressable
                  key={item.primary}
                  onPress={() => setPrimaryLanguage(item.primary)}
                  style={[
                    styles.langChip,
                    {
                      borderColor: active ? colors.cyan : colors.line,
                      backgroundColor: active ? colors.raised : colors.surface,
                    },
                  ]}
                >
                  <Text style={[styles.langChipText, { color: active ? colors.ink : colors.muted }]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.sectionLabel, { color: colors.faint, marginTop: 18 }]}>TITLES</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={`Title (${primaryLabel})`}
            placeholderTextColor={colors.faint}
            style={[
              styles.input,
              { backgroundColor: colors.surface, borderColor: colors.line, color: colors.ink },
            ]}
          />
          <TextInput
            value={titleSecondary}
            onChangeText={setTitleSecondary}
            placeholder={`Translation (${secondaryLabel}, optional)`}
            placeholderTextColor={colors.faint}
            style={[
              styles.input,
              {
                marginTop: 10,
                backgroundColor: colors.surface,
                borderColor: colors.line,
                color: colors.ink,
              },
            ]}
          />

          <Text style={[styles.sectionLabel, { color: colors.faint, marginTop: 22 }]}>
            PARAGRAPHS ({paragraphs.length})
          </Text>

          {paragraphs.map((item, idx) => (
            <View
              key={item.key}
              style={[
                styles.paragraphCard,
                { backgroundColor: colors.surface, borderColor: colors.line },
              ]}
            >
              <View style={styles.paragraphHeader}>
                <Text style={[styles.paragraphNum, { color: colors.faint }]}>
                  Paragraph {idx + 1}
                </Text>
                {paragraphs.length > 1 ? (
                  <Pressable onPress={() => removeParagraph(item.key)} hitSlop={10}>
                    <Trash2 color={colors.rose} size={15} />
                  </Pressable>
                ) : null}
              </View>
              <TextInput
                value={item.primary}
                onChangeText={(text) => updateParagraph(item.key, "primary", text)}
                placeholder={`${primaryLabel} text`}
                placeholderTextColor={colors.faint}
                multiline
                style={[
                  styles.textarea,
                  { backgroundColor: colors.bg, borderColor: colors.line, color: colors.ink },
                ]}
              />
              <TextInput
                value={item.secondary}
                onChangeText={(text) => updateParagraph(item.key, "secondary", text)}
                placeholder={`${secondaryLabel} translation`}
                placeholderTextColor={colors.faint}
                multiline
                style={[
                  styles.textarea,
                  {
                    marginTop: 8,
                    backgroundColor: colors.bg,
                    borderColor: colors.line,
                    color: colors.ink,
                  },
                ]}
              />
            </View>
          ))}

          <Pressable
            onPress={() => setParagraphs((prev) => [...prev, makeDraft()])}
            style={[
              styles.addParagraphBtn,
              { borderColor: colors.line, backgroundColor: colors.surface },
            ]}
          >
            <Plus color={colors.cyan} size={16} />
            <Text style={[styles.addParagraphText, { color: colors.ink }]}>Add paragraph</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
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
  topTitle: { fontSize: 16, fontWeight: "700" },
  saveButton: {
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { fontSize: 14, fontWeight: "700" },
  content: { padding: 20, paddingBottom: 48 },
  sectionLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 1, marginBottom: 8 },
  langRow: { flexDirection: "row", gap: 8 },
  langChip: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  langChipText: { fontSize: 13, fontWeight: "600" },
  input: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  paragraphCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
  },
  paragraphHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  paragraphNum: { fontSize: 12, fontWeight: "600" },
  textarea: {
    minHeight: 74,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    textAlignVertical: "top",
  },
  addParagraphBtn: {
    marginTop: 4,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  addParagraphText: { fontSize: 14, fontWeight: "600" },
});
