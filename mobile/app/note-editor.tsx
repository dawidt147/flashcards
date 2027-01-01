import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery } from "convex/react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  Code2,
  Heading2,
  Image as ImageIcon,
  Plus,
  Quote,
  Search,
  Trash2,
  X,
} from "lucide-react-native";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { useThemeColors } from "@/theme";

type NoteBlockType = "heading" | "paragraph" | "quote" | "code" | "image";

type BlockDraft = {
  key: string;
  type: NoteBlockType;
  primary: string;
  secondary: string;
  language?: string;
  imageUrl?: string;
  imageStorageId?: Id<"_storage">;
  imageCredit?: string;
};

type WikimediaResult = {
  url: string;
  title: string;
  credit: string;
};

const CODE_LANGUAGES = [
  { value: "typescript", label: "TypeScript" },
  { value: "javascript", label: "JavaScript" },
  { value: "python", label: "Python" },
  { value: "sql", label: "SQL" },
  { value: "bash", label: "Bash" },
  { value: "json", label: "JSON" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
  { value: "go", label: "Go" },
  { value: "rust", label: "Rust" },
  { value: "plaintext", label: "Plain" },
];

const BLOCK_LABELS: Record<NoteBlockType, { label: string; desc: string; shared: boolean }> = {
  heading: { label: "Heading", desc: "Bilingual section title", shared: false },
  paragraph: { label: "Paragraph", desc: "Aligned body text", shared: false },
  quote: { label: "Quote", desc: "Highlighted callout or quote", shared: false },
  code: { label: "Code snippet", desc: "Shared monospace code block", shared: true },
  image: { label: "Image", desc: "Shared illustration or diagram", shared: true },
};

let draftCounter = 1;
function makeDraft(type: NoteBlockType = "paragraph", init?: Partial<BlockDraft>): BlockDraft {
  return {
    key: `blk-${draftCounter++}`,
    type,
    primary: init?.primary ?? "",
    secondary: init?.secondary ?? "",
    language: init?.language ?? (type === "code" ? "typescript" : undefined),
    imageUrl: init?.imageUrl,
    imageStorageId: init?.imageStorageId,
    imageCredit: init?.imageCredit,
  };
}

export default function NoteEditorScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug?: string }>();
  const existingNote = useQuery(api.mobile.getNoteBySlug, slug ? { slug } : "skip");
  const library = useQuery(api.mobile.getLibrary);
  const saveNote = useMutation(api.mobile.saveMobileNote);

  const [initialized, setInitialized] = useState(!slug);
  const [title, setTitle] = useState("");
  const [titleSecondary, setTitleSecondary] = useState("");
  const [primaryLanguage, setPrimaryLanguage] = useState<"english" | "polish">("english");
  const [folderSlug, setFolderSlug] = useState<string | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [blocks, setBlocks] = useState<BlockDraft[]>([makeDraft("paragraph")]);
  const [saving, setSaving] = useState(false);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [imageModalKey, setImageModalKey] = useState<string | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [wikiQuery, setWikiQuery] = useState("");
  const [wikiResults, setWikiResults] = useState<WikimediaResult[]>([]);
  const [wikiLoading, setWikiLoading] = useState(false);

  const secondaryLanguage = primaryLanguage === "english" ? "polish" : "english";
  const folders = library?.folders ?? [];

  useEffect(() => {
    if (!slug || initialized || existingNote === undefined) return;
    if (existingNote) {
      setTitle(existingNote.title);
      setTitleSecondary(existingNote.titleSecondary);
      setPrimaryLanguage(existingNote.primaryLanguage);
      setFolderSlug(existingNote.folderSlug ?? null);
      setTags(existingNote.tags ?? []);
      setBlocks(
        existingNote.paragraphs.length > 0
          ? existingNote.paragraphs.map((p) =>
              makeDraft((p.type ?? "paragraph") as NoteBlockType, {
                primary: p.primary,
                secondary: p.secondary,
                language: p.language,
                imageUrl: p.imageUrl,
                imageStorageId: p.imageStorageId,
                imageCredit: p.imageCredit,
              }),
            )
          : [makeDraft("paragraph")],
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

  function addTag() {
    const cleaned = tagInput
      .trim()
      .replace(/^#/, "")
      .replace(/\s+/g, "-")
      .toLowerCase()
      .slice(0, 32);
    if (!cleaned) {
      setTagInput("");
      return;
    }
    if (!tags.includes(cleaned) && tags.length < 10) {
      setTags((prev) => [...prev, cleaned]);
    }
    setTagInput("");
  }

  function updateBlock(key: string, patch: Partial<BlockDraft>) {
    setBlocks((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function addBlock(type: NoteBlockType) {
    const next = makeDraft(type);
    setBlocks((prev) => [...prev, next]);
    setPickerOpen(false);
    if (type === "image") {
      openImagePicker(next.key, "");
    }
  }

  function moveBlock(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= blocks.length) return;
    setBlocks((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function removeBlock(key: string) {
    setBlocks((prev) => {
      const next = prev.filter((item) => item.key !== key);
      return next.length > 0 ? next : [makeDraft("paragraph")];
    });
  }

  function openImagePicker(key: string, currentUrl = "") {
    setImageModalKey(key);
    setImageUrlInput(currentUrl);
    setWikiQuery(title.trim());
    setWikiResults([]);
  }

  async function searchWikimedia() {
    const query = wikiQuery.trim();
    if (!query) return;
    setWikiLoading(true);
    try {
      const endpoint =
        `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}` +
        `&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=600&format=json&origin=*`;
      const res = await fetch(endpoint);
      const data = await res.json();
      const pages = Object.values(data?.query?.pages ?? {}) as Array<{
        title?: string;
        imageinfo?: Array<{ thumburl?: string; url?: string; extmetadata?: { Artist?: { value?: string } } }>;
      }>;
      const items: WikimediaResult[] = [];
      for (const page of pages) {
        const info = page.imageinfo?.[0];
        const url = info?.thumburl || info?.url;
        if (!url || !/\.(jpg|jpeg|png|webp|gif)$/i.test(url)) continue;
        const cleanTitle = (page.title ?? "").replace(/^File:/i, "").replace(/\.[^.]+$/, "");
        items.push({
          url,
          title: cleanTitle,
          credit: "Wikimedia Commons",
        });
      }
      setWikiResults(items);
    } catch {
      Alert.alert("Search failed", "Could not reach Wikimedia Commons.");
    } finally {
      setWikiLoading(false);
    }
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
        folderSlug,
        tags,
        paragraphs: blocks.map((b) => ({
          type: b.type,
          primary: b.primary,
          secondary: b.secondary,
          ...(b.language ? { language: b.language } : {}),
          ...(b.imageUrl ? { imageUrl: b.imageUrl } : {}),
          ...(b.imageStorageId ? { imageStorageId: b.imageStorageId } : {}),
          ...(b.imageCredit ? { imageCredit: b.imageCredit } : {}),
        })),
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
          {/* Languages */}
          <Text style={[styles.sectionLabel, { color: colors.faint }]}>LANGUAGES</Text>
          <View style={styles.langRow}>
            {(
              [
                { primary: "english", label: "English → Polish" },
                { primary: "polish", label: "Polish → English" },
              ] as const
            ).map((item) => {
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

          {/* Folder */}
          {folders.length > 0 ? (
            <>
              <Text style={[styles.sectionLabel, { color: colors.faint, marginTop: 18 }]}>
                FOLDER
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                <Pressable
                  onPress={() => setFolderSlug(null)}
                  style={[
                    styles.chip,
                    {
                      borderColor: folderSlug === null ? colors.cyan : colors.line,
                      backgroundColor: folderSlug === null ? colors.raised : colors.surface,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: folderSlug === null ? colors.ink : colors.muted },
                    ]}
                  >
                    No folder
                  </Text>
                </Pressable>
                {folders.map((folder) => {
                  const active = folderSlug === folder.slug;
                  return (
                    <Pressable
                      key={folder.slug}
                      onPress={() => setFolderSlug(folder.slug)}
                      style={[
                        styles.chip,
                        {
                          borderColor: active ? colors.cyan : colors.line,
                          backgroundColor: active ? colors.raised : colors.surface,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: active ? colors.ink : colors.muted }]}>
                        {folder.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          ) : null}

          {/* Tags */}
          <Text style={[styles.sectionLabel, { color: colors.faint, marginTop: 18 }]}>TAGS</Text>
          <View
            style={[
              styles.tagsBox,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            {tags.map((tag) => (
              <Pressable
                key={tag}
                onPress={() => setTags((prev) => prev.filter((item) => item !== tag))}
                style={[styles.tagChip, { backgroundColor: colors.raised }]}
              >
                <Text style={[styles.tagChipText, { color: colors.ink }]}>#{tag} ×</Text>
              </Pressable>
            ))}
            <TextInput
              value={tagInput}
              onChangeText={setTagInput}
              onSubmitEditing={addTag}
              returnKeyType="done"
              placeholder="Add tag…"
              placeholderTextColor={colors.faint}
              style={[styles.tagInput, { color: colors.ink }]}
            />
          </View>

          {/* Titles */}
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

          {/* Blocks */}
          <Text style={[styles.sectionLabel, { color: colors.faint, marginTop: 22 }]}>
            BLOCKS ({blocks.length})
          </Text>

          {blocks.map((item, idx) => {
            const meta = BLOCK_LABELS[item.type];
            return (
              <View
                key={item.key}
                style={[
                  styles.blockCard,
                  { backgroundColor: colors.surface, borderColor: colors.line },
                ]}
              >
                <View style={styles.blockHeader}>
                  <View style={styles.blockHeaderLeft}>
                    <Text style={[styles.blockNum, { color: colors.faint }]}>
                      {String(idx + 1).padStart(2, "0")} · {meta.label.toUpperCase()}
                    </Text>
                    <View
                      style={[
                        styles.scopePill,
                        {
                          backgroundColor: meta.shared
                            ? "rgba(56,189,248,0.14)"
                            : "rgba(167,139,250,0.14)",
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.scopePillText,
                          { color: meta.shared ? colors.cyan : colors.violet },
                        ]}
                      >
                        {meta.shared ? "SHARED" : "TRANSLATABLE"}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.blockActions}>
                    <Pressable
                      disabled={idx === 0}
                      onPress={() => moveBlock(idx, -1)}
                      hitSlop={8}
                      style={{ opacity: idx === 0 ? 0.3 : 1 }}
                    >
                      <ArrowUp color={colors.muted} size={15} />
                    </Pressable>
                    <Pressable
                      disabled={idx === blocks.length - 1}
                      onPress={() => moveBlock(idx, 1)}
                      hitSlop={8}
                      style={{ opacity: idx === blocks.length - 1 ? 0.3 : 1 }}
                    >
                      <ArrowDown color={colors.muted} size={15} />
                    </Pressable>
                    <Pressable onPress={() => removeBlock(item.key)} hitSlop={8}>
                      <Trash2 color={colors.rose} size={15} />
                    </Pressable>
                  </View>
                </View>

                {item.type === "code" ? (
                  <View style={{ gap: 8 }}>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.chipRow}
                    >
                      {CODE_LANGUAGES.map((lang) => {
                        const active = (item.language ?? "typescript") === lang.value;
                        return (
                          <Pressable
                            key={lang.value}
                            onPress={() => updateBlock(item.key, { language: lang.value })}
                            style={[
                              styles.miniChip,
                              {
                                borderColor: active ? colors.cyan : colors.line,
                                backgroundColor: active ? colors.raised : colors.bg,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniChipText,
                                { color: active ? colors.cyan : colors.muted },
                              ]}
                            >
                              {lang.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                    <TextInput
                      value={item.primary}
                      onChangeText={(text) => updateBlock(item.key, { primary: text })}
                      placeholder="// Paste or write code..."
                      placeholderTextColor={colors.faint}
                      multiline
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={[
                        styles.codeInput,
                        { backgroundColor: "#0b1020", borderColor: colors.line, color: "#e5edf8" },
                      ]}
                    />
                  </View>
                ) : item.type === "image" ? (
                  <View style={{ gap: 8 }}>
                    {item.imageUrl ? (
                      <Image
                        source={{ uri: item.imageUrl }}
                        style={styles.previewImage}
                        resizeMode="contain"
                      />
                    ) : null}
                    <Pressable
                      onPress={() => openImagePicker(item.key, item.imageUrl ?? "")}
                      style={[
                        styles.pickImageBtn,
                        { borderColor: colors.line, backgroundColor: colors.bg },
                      ]}
                    >
                      <ImageIcon color={colors.cyan} size={16} />
                      <Text style={[styles.pickImageText, { color: colors.ink }]}>
                        {item.imageUrl ? "Change image" : "Search Wikimedia or paste URL"}
                      </Text>
                    </Pressable>
                    <TextInput
                      value={item.primary}
                      onChangeText={(text) => updateBlock(item.key, { primary: text })}
                      placeholder="Optional caption…"
                      placeholderTextColor={colors.faint}
                      style={[
                        styles.input,
                        {
                          height: 40,
                          backgroundColor: colors.bg,
                          borderColor: colors.line,
                          color: colors.ink,
                        },
                      ]}
                    />
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    <TextInput
                      value={item.primary}
                      onChangeText={(text) => updateBlock(item.key, { primary: text })}
                      placeholder={
                        item.type === "heading"
                          ? `Section heading (${primaryLabel})`
                          : item.type === "quote"
                            ? `Quote (${primaryLabel})`
                            : `${primaryLabel} text`
                      }
                      placeholderTextColor={colors.faint}
                      multiline={item.type !== "heading"}
                      style={[
                        item.type === "heading" ? styles.input : styles.textarea,
                        {
                          backgroundColor: colors.bg,
                          borderColor: colors.line,
                          color: colors.ink,
                          ...(item.type === "heading" ? { fontWeight: "700" } : {}),
                        },
                      ]}
                    />
                    <TextInput
                      value={item.secondary}
                      onChangeText={(text) => updateBlock(item.key, { secondary: text })}
                      placeholder={
                        item.type === "heading"
                          ? `Section heading (${secondaryLabel})`
                          : item.type === "quote"
                            ? `Quote (${secondaryLabel})`
                            : `${secondaryLabel} translation`
                      }
                      placeholderTextColor={colors.faint}
                      multiline={item.type !== "heading"}
                      style={[
                        item.type === "heading" ? styles.input : styles.textarea,
                        { backgroundColor: colors.bg, borderColor: colors.line, color: colors.ink },
                      ]}
                    />
                  </View>
                )}
              </View>
            );
          })}

          {/* Single WordPress-style + Add button */}
          <Pressable
            onPress={() => setPickerOpen(true)}
            style={[
              styles.addBlockBtn,
              { borderColor: colors.line, backgroundColor: colors.surface },
            ]}
          >
            <Plus color={colors.cyan} size={17} />
            <Text style={[styles.addBlockText, { color: colors.ink }]}>Add</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Block Inserter Sheet Modal */}
      <Modal
        visible={pickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setPickerOpen(false)}>
          <Pressable
            style={[
              styles.sheet,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.ink }]}>Add block</Text>
              <Pressable onPress={() => setPickerOpen(false)} hitSlop={10}>
                <X color={colors.muted} size={18} />
              </Pressable>
            </View>

            <Text style={[styles.groupLabel, { color: colors.violet }]}>TRANSLATABLE</Text>
            {(
              [
                { type: "heading" as const, Icon: Heading2 },
                { type: "paragraph" as const, Icon: AlignLeft },
                { type: "quote" as const, Icon: Quote },
              ] as const
            ).map(({ type, Icon }) => (
              <Pressable
                key={type}
                onPress={() => addBlock(type)}
                style={[styles.sheetRow, { borderColor: colors.line }]}
              >
                <View style={[styles.sheetIcon, { backgroundColor: colors.bg, borderColor: colors.line }]}>
                  <Icon color={colors.violet} size={18} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sheetRowTitle, { color: colors.ink }]}>
                    {BLOCK_LABELS[type].label}
                  </Text>
                  <Text style={[styles.sheetRowDesc, { color: colors.faint }]}>
                    {BLOCK_LABELS[type].desc}
                  </Text>
                </View>
              </Pressable>
            ))}

            <Text style={[styles.groupLabel, { color: colors.cyan, marginTop: 14 }]}>
              SHARED ACROSS LANGUAGES
            </Text>
            {(
              [
                { type: "code" as const, Icon: Code2 },
                { type: "image" as const, Icon: ImageIcon },
              ] as const
            ).map(({ type, Icon }) => (
              <Pressable
                key={type}
                onPress={() => addBlock(type)}
                style={[styles.sheetRow, { borderColor: colors.line }]}
              >
                <View style={[styles.sheetIcon, { backgroundColor: colors.bg, borderColor: colors.line }]}>
                  <Icon color={colors.cyan} size={18} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sheetRowTitle, { color: colors.ink }]}>
                    {BLOCK_LABELS[type].label}
                  </Text>
                  <Text style={[styles.sheetRowDesc, { color: colors.faint }]}>
                    {BLOCK_LABELS[type].desc}
                  </Text>
                </View>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Image Picker Modal */}
      <Modal
        visible={Boolean(imageModalKey)}
        transparent
        animationType="fade"
        onRequestClose={() => setImageModalKey(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setImageModalKey(null)}>
          <Pressable
            style={[
              styles.sheet,
              { backgroundColor: colors.surface, borderColor: colors.line, maxHeight: "82%" },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.ink }]}>Add image</Text>
              <Pressable onPress={() => setImageModalKey(null)} hitSlop={10}>
                <X color={colors.muted} size={18} />
              </Pressable>
            </View>

            <Text style={[styles.sectionLabel, { color: colors.faint }]}>WIKIMEDIA COMMONS</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput
                value={wikiQuery}
                onChangeText={setWikiQuery}
                onSubmitEditing={searchWikimedia}
                placeholder="Search diagrams, photos…"
                placeholderTextColor={colors.faint}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    height: 40,
                    backgroundColor: colors.bg,
                    borderColor: colors.line,
                    color: colors.ink,
                  },
                ]}
              />
              <Pressable
                onPress={searchWikimedia}
                style={[styles.searchBtn, { backgroundColor: colors.cyan }]}
              >
                <Search color={colors.onaccent} size={16} />
              </Pressable>
            </View>

            {wikiLoading ? (
              <ActivityIndicator color={colors.cyan} style={{ marginVertical: 16 }} />
            ) : wikiResults.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 10, paddingVertical: 12 }}
              >
                {wikiResults.map((item) => (
                  <Pressable
                    key={item.url}
                    onPress={() => {
                      if (imageModalKey) {
                        updateBlock(imageModalKey, {
                          imageUrl: item.url,
                          imageCredit: item.credit,
                        });
                      }
                      setImageModalKey(null);
                    }}
                    style={[
                      styles.wikiThumbCard,
                      { borderColor: colors.line, backgroundColor: colors.bg },
                    ]}
                  >
                    <Image source={{ uri: item.url }} style={styles.wikiThumb} />
                    <Text numberOfLines={1} style={[styles.wikiThumbTitle, { color: colors.muted }]}>
                      {item.title}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}

            <Text style={[styles.sectionLabel, { color: colors.faint, marginTop: 14 }]}>
              OR PASTE IMAGE URL
            </Text>
            <TextInput
              value={imageUrlInput}
              onChangeText={setImageUrlInput}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="https://…"
              placeholderTextColor={colors.faint}
              style={[
                styles.input,
                {
                  height: 42,
                  backgroundColor: colors.bg,
                  borderColor: colors.line,
                  color: colors.ink,
                },
              ]}
            />
            <Pressable
              onPress={() => {
                if (imageModalKey && imageUrlInput.trim()) {
                  updateBlock(imageModalKey, { imageUrl: imageUrlInput.trim() });
                }
                setImageModalKey(null);
              }}
              style={[styles.applyUrlBtn, { backgroundColor: colors.cyan }]}
            >
              <Text style={[styles.saveText, { color: colors.onaccent }]}>Use image URL</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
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
  chipRow: { gap: 8 },
  chip: {
    height: 34,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { fontSize: 12, fontWeight: "600" },
  miniChip: {
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  miniChipText: { fontSize: 11, fontWeight: "600" },
  tagsBox: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  tagChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  tagChipText: { fontSize: 12, fontWeight: "600" },
  tagInput: {
    minWidth: 90,
    flex: 1,
    fontSize: 13,
    paddingVertical: 2,
  },
  input: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  blockCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
  },
  blockHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  blockHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
  },
  blockNum: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6 },
  scopePill: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  scopePillText: { fontSize: 9, fontWeight: "700", letterSpacing: 0.6 },
  blockActions: { flexDirection: "row", alignItems: "center", gap: 12 },
  textarea: {
    minHeight: 74,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    textAlignVertical: "top",
  },
  codeInput: {
    minHeight: 110,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 12.5,
    lineHeight: 19,
    textAlignVertical: "top",
  },
  previewImage: {
    width: "100%",
    height: 160,
    borderRadius: 10,
    backgroundColor: "#0b1020",
  },
  pickImageBtn: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: "dashed",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  pickImageText: { fontSize: 13, fontWeight: "600" },
  addBlockBtn: {
    marginTop: 4,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  addBlockText: { fontSize: 14, fontWeight: "600" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
    padding: 12,
  },
  sheet: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    paddingBottom: 24,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  sheetTitle: { fontSize: 16, fontWeight: "700" },
  groupLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 8,
  },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  sheetIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetRowTitle: { fontSize: 14, fontWeight: "600" },
  sheetRowDesc: { fontSize: 12, marginTop: 1 },
  searchBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  wikiThumbCard: {
    width: 112,
    borderRadius: 10,
    borderWidth: 1,
    overflow: "hidden",
  },
  wikiThumb: { width: 112, height: 84 },
  wikiThumbTitle: { fontSize: 11, padding: 6 },
  applyUrlBtn: {
    marginTop: 12,
    height: 42,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
