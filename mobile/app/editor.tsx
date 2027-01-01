import { useEffect, useMemo, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery } from "convex/react";
import * as Haptics from "expo-haptics";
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
import { ArrowLeftRight, ImagePlus, Plus, Search, Trash2, Upload, X } from "lucide-react-native";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import {
  parseImportedCards,
  type CardDelimiterMode,
  type TermDelimiterMode,
} from "@/parse-cards";
import { useThemeColors } from "@/theme";

type DraftCard = {
  key: string;
  id?: string;
  term: string;
  definition: string;
  termExample?: string;
  definitionExample?: string;
  imageUrl?: string;
  imageAlt?: string;
  imageCredit?: string;
};

type WikimediaResult = {
  url: string;
  thumbUrl: string;
  title: string;
  credit: string;
};

const COVER_PRESETS = [
  { id: "none", label: "None", colorKey: null },
  { id: "grid-mint", label: "Mint", colorKey: "mint" },
  { id: "grid-cyan", label: "Cyan", colorKey: "cyan" },
  { id: "wave-violet", label: "Violet", colorKey: "violet" },
  { id: "dots-amber", label: "Amber", colorKey: "amber" },
  { id: "rings-rose", label: "Rose", colorKey: "rose" },
] as const;

type Language = "english" | "polish";

function makeBlankCard(): DraftCard {
  return {
    key: `card-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    term: "",
    definition: "",
    termExample: "",
    definitionExample: "",
  };
}

export default function SetEditorScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const { courseId } = useLocalSearchParams<{ courseId?: string }>();
  const isEdit = Boolean(courseId);

  const existingSet = useQuery(
    api.mobile.getSetForStudy,
    courseId ? { courseId: courseId as Id<"courses"> } : "skip",
  );
  const library = useQuery(api.mobile.getLibrary);
  const saveSet = useMutation(api.mobile.saveMobileSet);
  const deleteSet = useMutation(api.mobile.deleteMobileSet);

  const [initialized, setInitialized] = useState(!isEdit);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [termLanguage, setTermLanguage] = useState<Language>("polish");
  const [definitionLanguage, setDefinitionLanguage] = useState<Language>("english");
  const [folderSlug, setFolderSlug] = useState<string | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const [coverPreset, setCoverPreset] = useState<string>("none");
  const [withExamples, setWithExamples] = useState(false);
  const [cards, setCards] = useState<DraftCard[]>([makeBlankCard(), makeBlankCard()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Card image modal state
  const [imageCardKey, setImageCardKey] = useState<string | null>(null);
  const [imageQuery, setImageQuery] = useState("");
  const [imageUrlDraft, setImageUrlDraft] = useState("");
  const [imageResults, setImageResults] = useState<WikimediaResult[]>([]);
  const [searchingImages, setSearchingImages] = useState(false);

  // Bulk import modal state
  const [importOpen, setImportOpen] = useState(false);
  const [rawImport, setRawImport] = useState("");
  const [termMode, setTermMode] = useState<TermDelimiterMode>("tab");
  const [customTerm, setCustomTerm] = useState("-");
  const [cardMode, setCardMode] = useState<CardDelimiterMode>("newline");
  const [customCard, setCustomCard] = useState("\\n\\n");
  const [swapImport, setSwapImport] = useState(false);

  const parsedImport = useMemo(
    () =>
      parseImportedCards(rawImport, {
        termMode,
        customTermDelimiter: customTerm,
        cardMode,
        customCardDelimiter: customCard,
        swap: swapImport,
        withExamples,
      }),
    [rawImport, termMode, customTerm, cardMode, customCard, swapImport, withExamples],
  );

  useEffect(() => {
    if (!isEdit || initialized || existingSet === undefined || !existingSet) return;
    setTitle(existingSet.title);
    setDescription(existingSet.description ?? "");
    setTags(existingSet.tags ?? []);
    setCoverPreset(existingSet.coverPreset ?? "none");
    const first = existingSet.cards[0];
    if (first?.termLanguage) setTermLanguage(first.termLanguage);
    if (first?.definitionLanguage) setDefinitionLanguage(first.definitionLanguage);
    const hasEx = existingSet.cards.some(
      (c) => Boolean(c.termExample?.trim()) || Boolean(c.definitionExample?.trim()),
    );
    setWithExamples(hasEx);
    setCards(
      existingSet.cards.length > 0
        ? existingSet.cards.map((c) => ({
            key: c.id,
            id: c.id,
            term: c.term,
            definition: c.definition,
            termExample: c.termExample ?? "",
            definitionExample: c.definitionExample ?? "",
            imageUrl: c.imageUrl,
            imageAlt: c.imageAlt,
            imageCredit: c.imageCredit,
          }))
        : [makeBlankCard()],
    );

    const matchingSet = library?.sets.find((s) => s.id === existingSet.courseId);
    if (matchingSet?.folderSlugs[0]) {
      setFolderSlug(matchingSet.folderSlugs[0]);
    }
    setInitialized(true);
  }, [isEdit, initialized, existingSet, library]);

  if (isEdit && existingSet === undefined) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.cyan} />
      </SafeAreaView>
    );
  }

  function updateCard(
    key: string,
    patch: Partial<
      Pick<
        DraftCard,
        "term" | "definition" | "termExample" | "definitionExample" | "imageUrl" | "imageAlt" | "imageCredit"
      >
    >,
  ) {
    setCards((prev) => prev.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  }

  function addTagFromDraft(raw?: string) {
    const source = raw ?? tagDraft;
    const cleaned = source
      .split(",")
      .map((part) => part.trim().replace(/^#/, "").toLowerCase())
      .filter(Boolean);
    if (cleaned.length === 0) {
      setTagDraft("");
      return;
    }
    setTags((prev) => [...new Set([...prev, ...cleaned])].slice(0, 10));
    setTagDraft("");
  }

  async function searchWikimedia(queryText: string) {
    const trimmed = queryText.trim();
    if (!trimmed) {
      setImageResults([]);
      return;
    }
    setSearchingImages(true);
    try {
      const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640&format=json&origin=*&gsrsearch=${encodeURIComponent(trimmed)}`;
      const res = await fetch(url);
      const json = await res.json();
      const pages = Object.values(json?.query?.pages ?? {}) as Array<{
        title?: string;
        imageinfo?: Array<{
          url?: string;
          thumburl?: string;
          extmetadata?: { Artist?: { value?: string } };
        }>;
      }>;
      const items: WikimediaResult[] = [];
      for (const page of pages) {
        const info = page.imageinfo?.[0];
        const imgUrl = info?.thumburl || info?.url;
        if (!imgUrl) continue;
        if (/\.(svg|pdf|ogg|ogv|webm|djvu|tif|tiff)$/i.test(info?.url ?? "")) continue;
        const cleanTitle = (page.title ?? "").replace(/^File:/i, "").replace(/\.[^.]+$/, "");
        const rawArtist = info?.extmetadata?.Artist?.value ?? "Wikimedia Commons";
        const credit = rawArtist.replace(/<[^>]*>/g, "").trim().slice(0, 80) || "Wikimedia Commons";
        items.push({ url: imgUrl, thumbUrl: imgUrl, title: cleanTitle, credit });
      }
      setImageResults(items);
    } catch {
      setImageResults([]);
    } finally {
      setSearchingImages(false);
    }
  }

  function openImageModal(card: DraftCard) {
    setImageCardKey(card.key);
    setImageUrlDraft(card.imageUrl ?? "");
    const initial = card.term.trim();
    setImageQuery(initial);
    setImageResults([]);
    if (initial) {
      void searchWikimedia(initial);
    }
  }

  function removeCard(key: string) {
    setCards((prev) => {
      const next = prev.filter((c) => c.key !== key);
      return next.length > 0 ? next : [makeBlankCard()];
    });
  }

  function applyImport() {
    if (parsedImport.length === 0) return;
    const importedHasExamples = parsedImport.some(
      (item) => Boolean(item.termExample) || Boolean(item.definitionExample),
    );
    const imported: DraftCard[] = parsedImport.map((item, idx) => ({
      key: `imp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      term: item.term,
      definition: item.definition,
      termExample: item.termExample ?? "",
      definitionExample: item.definitionExample ?? "",
    }));

    if (importedHasExamples) {
      setWithExamples(true);
    }
    setCards((prev) => {
      const nonEmpty = prev.filter((c) => c.term.trim() !== "" || c.definition.trim() !== "");
      return [...nonEmpty, ...imported];
    });
    setRawImport("");
    setImportOpen(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }

  async function handleSave() {
    setError(null);
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Add a set title.");
      return;
    }

    const validCards = cards
      .map((c) => ({
        id: c.id,
        term: c.term.trim(),
        definition: c.definition.trim(),
        ...(withExamples
          ? {
              termExample: c.termExample?.trim() || undefined,
              definitionExample: c.definitionExample?.trim() || undefined,
            }
          : {}),
        ...(c.imageUrl?.trim()
          ? {
              imageUrl: c.imageUrl.trim(),
              imageAlt: c.imageAlt?.trim() || c.term.trim(),
              imageCredit: c.imageCredit?.trim() || undefined,
            }
          : {}),
      }))
      .filter((c) => c.term.length > 0 && c.definition.length > 0);

    if (validCards.length === 0) {
      setError("Add at least one card with both a term and definition.");
      return;
    }

    setSaving(true);
    try {
      const result = await saveSet({
        courseId: courseId ? (courseId as Id<"courses">) : undefined,
        title: trimmedTitle,
        description: description.trim(),
        termLanguage,
        definitionLanguage,
        folderSlug,
        tags,
        coverPreset,
        cards: validCards,
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (isEdit) {
        router.back();
      } else {
        router.replace({ pathname: "/set", params: { courseId: result.courseId } });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save set.");
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete() {
    if (!courseId) return;
    Alert.alert("Delete set?", "This removes the set and all of its flashcards.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await deleteSet({ courseId: courseId as Id<"courses"> });
          router.replace("/(tabs)/library");
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        {/* Top bar */}
        <View style={[styles.topBar, { borderBottomColor: colors.line }]}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            style={[styles.iconButton, { borderColor: colors.line, backgroundColor: colors.surface }]}
          >
            <X color={colors.ink} size={18} />
          </Pressable>
          <Text style={[styles.topTitle, { color: colors.ink }]}>
            {isEdit ? "Edit set" : "New set"}
          </Text>
          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={[
              styles.saveButton,
              { backgroundColor: colors.cyan, opacity: saving ? 0.6 : 1 },
            ]}
          >
            {saving ? (
              <ActivityIndicator color={colors.onaccent} size="small" />
            ) : (
              <Text style={[styles.saveText, { color: colors.onaccent }]}>Save</Text>
            )}
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {error ? <Text style={[styles.error, { color: colors.rose }]}>{error}</Text> : null}

          <Text style={[styles.label, { color: colors.faint }]}>TITLE</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Name this set"
            placeholderTextColor={colors.faint}
            style={[
              styles.input,
              { backgroundColor: colors.surface, borderColor: colors.line, color: colors.ink },
            ]}
          />

          <Text style={[styles.label, { color: colors.faint, marginTop: 14 }]}>DESCRIPTION</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Optional note about this set"
            placeholderTextColor={colors.faint}
            style={[
              styles.input,
              { backgroundColor: colors.surface, borderColor: colors.line, color: colors.ink },
            ]}
          />

          {/* Language pair */}
          <Text style={[styles.label, { color: colors.faint, marginTop: 14 }]}>LANGUAGES</Text>
          <View style={styles.langRow}>
            <View style={[styles.langBox, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              <Text style={[styles.langText, { color: colors.ink }]}>
                {termLanguage === "polish" ? "Polish" : "English"}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setTermLanguage(definitionLanguage);
                setDefinitionLanguage(termLanguage);
              }}
              style={[styles.swapBtn, { backgroundColor: colors.surface, borderColor: colors.line }]}
            >
              <ArrowLeftRight color={colors.cyan} size={16} />
            </Pressable>
            <View style={[styles.langBox, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              <Text style={[styles.langText, { color: colors.ink }]}>
                {definitionLanguage === "polish" ? "Polish" : "English"}
              </Text>
            </View>
          </View>

          {/* Card format */}
          <Text style={[styles.label, { color: colors.faint, marginTop: 14 }]}>CARD FORMAT</Text>
          <View style={styles.optionRow}>
            <Pressable
              onPress={() => setWithExamples(false)}
              style={[
                styles.chip,
                {
                  borderColor: !withExamples ? colors.cyan : colors.line,
                  backgroundColor: !withExamples ? colors.raised : colors.surface,
                },
              ]}
            >
              <Text style={{ color: !withExamples ? colors.ink : colors.muted, fontSize: 13 }}>
                Term – Definition
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setWithExamples(true)}
              style={[
                styles.chip,
                {
                  borderColor: withExamples ? colors.cyan : colors.line,
                  backgroundColor: withExamples ? colors.raised : colors.surface,
                },
              ]}
            >
              <Text style={{ color: withExamples ? colors.ink : colors.muted, fontSize: 13 }}>
                With examples
              </Text>
            </Pressable>
          </View>

          {/* Tags */}
          <Text style={[styles.label, { color: colors.faint, marginTop: 14 }]}>TAGS</Text>
          {tags.length > 0 ? (
            <View style={[styles.optionRow, { marginBottom: 8 }]}>
              {tags.map((tag) => (
                <Pressable
                  key={tag}
                  onPress={() => setTags((prev) => prev.filter((item) => item !== tag))}
                  style={[
                    styles.chip,
                    {
                      borderColor: colors.line,
                      backgroundColor: colors.raised,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    },
                  ]}
                >
                  <Text style={{ color: colors.ink, fontSize: 12 }}>#{tag}</Text>
                  <X color={colors.faint} size={12} />
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={styles.tagInputRow}>
            <TextInput
              value={tagDraft}
              onChangeText={(value) => {
                if (value.includes(",")) {
                  addTagFromDraft(value);
                } else {
                  setTagDraft(value);
                }
              }}
              onSubmitEditing={() => addTagFromDraft()}
              placeholder="Add tag (e.g. b2, verbs)"
              placeholderTextColor={colors.faint}
              returnKeyType="done"
              style={[
                styles.input,
                {
                  flex: 1,
                  backgroundColor: colors.surface,
                  borderColor: colors.line,
                  color: colors.ink,
                },
              ]}
            />
            <Pressable
              onPress={() => addTagFromDraft()}
              style={[
                styles.tagAddBtn,
                { backgroundColor: colors.surface, borderColor: colors.line },
              ]}
            >
              <Text style={{ color: colors.cyan, fontSize: 13, fontWeight: "700" }}>Add</Text>
            </Pressable>
          </View>

          {/* Cover preset */}
          <Text style={[styles.label, { color: colors.faint, marginTop: 14 }]}>COVER</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {COVER_PRESETS.map((preset) => {
              const active = coverPreset === preset.id;
              return (
                <Pressable
                  key={preset.id}
                  onPress={() => setCoverPreset(preset.id)}
                  style={[
                    styles.chip,
                    {
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 7,
                      borderColor: active ? colors.cyan : colors.line,
                      backgroundColor: active ? colors.raised : colors.surface,
                    },
                  ]}
                >
                  {preset.colorKey ? (
                    <View
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 3,
                        backgroundColor: colors[preset.colorKey],
                      }}
                    />
                  ) : null}
                  <Text style={{ color: active ? colors.ink : colors.muted, fontSize: 13 }}>
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Folder picker */}
          {library && library.folders.length > 0 ? (
            <>
              <Text style={[styles.label, { color: colors.faint, marginTop: 14 }]}>FOLDER</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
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
                  <Text style={{ color: folderSlug === null ? colors.ink : colors.muted, fontSize: 13 }}>
                    No folder
                  </Text>
                </Pressable>
                {library.folders.map((folder) => {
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
                      <Text style={{ color: active ? colors.ink : colors.muted, fontSize: 13 }}>
                        {folder.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          ) : null}

          {/* Cards header + Bulk Import button */}
          <View style={styles.cardsHeader}>
            <Text style={[styles.label, { color: colors.faint, marginBottom: 0 }]}>
              CARDS · {cards.length}
            </Text>
            <Pressable
              onPress={() => setImportOpen(true)}
              style={[
                styles.importPill,
                { borderColor: colors.cyan, backgroundColor: colors.surface },
              ]}
            >
              <Upload color={colors.cyan} size={13} />
              <Text style={[styles.importPillText, { color: colors.cyan }]}>Bulk import</Text>
            </Pressable>
          </View>

          <View style={styles.cardsList}>
            {cards.map((card, index) => (
              <View
                key={card.key}
                style={[styles.cardBox, { backgroundColor: colors.surface, borderColor: colors.line }]}
              >
                <View style={styles.cardBoxHeader}>
                  <Text style={[styles.cardNumber, { color: colors.faint }]}>
                    {String(index + 1).padStart(2, "0")}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <Pressable
                      onPress={() => openImageModal(card)}
                      hitSlop={8}
                      style={[
                        styles.cardImageBtn,
                        {
                          borderColor: card.imageUrl ? colors.cyan : colors.line,
                          backgroundColor: colors.bg,
                        },
                      ]}
                    >
                      <ImagePlus
                        color={card.imageUrl ? colors.cyan : colors.muted}
                        size={13}
                      />
                      <Text
                        style={{
                          color: card.imageUrl ? colors.cyan : colors.muted,
                          fontSize: 11,
                          fontWeight: "600",
                        }}
                      >
                        {card.imageUrl ? "Change image" : "Image"}
                      </Text>
                    </Pressable>
                    <Pressable onPress={() => removeCard(card.key)} hitSlop={10}>
                      <Trash2 color={colors.faint} size={15} />
                    </Pressable>
                  </View>
                </View>
                {card.imageUrl ? (
                  <View style={styles.cardThumbWrap}>
                    <Image
                      source={{ uri: card.imageUrl }}
                      style={[styles.cardThumb, { backgroundColor: colors.raised }]}
                      resizeMode="cover"
                    />
                    <Pressable
                      onPress={() =>
                        updateCard(card.key, {
                          imageUrl: undefined,
                          imageAlt: undefined,
                          imageCredit: undefined,
                        })
                      }
                      hitSlop={8}
                      style={[styles.cardThumbClear, { backgroundColor: colors.bg }]}
                      accessibilityLabel="Remove image"
                    >
                      <X color={colors.ink} size={13} />
                    </Pressable>
                  </View>
                ) : null}
                <TextInput
                  value={card.term}
                  onChangeText={(term) => updateCard(card.key, { term })}
                  placeholder="Term"
                  placeholderTextColor={colors.faint}
                  style={[
                    styles.cardInput,
                    { backgroundColor: colors.bg, borderColor: colors.line, color: colors.ink },
                  ]}
                />
                {withExamples ? (
                  <TextInput
                    value={card.termExample ?? ""}
                    onChangeText={(termExample) => updateCard(card.key, { termExample })}
                    placeholder="Term example sentence (optional)"
                    placeholderTextColor={colors.faint}
                    style={[
                      styles.cardInput,
                      {
                        marginTop: 6,
                        fontStyle: "italic",
                        backgroundColor: colors.bg,
                        borderColor: colors.line,
                        color: colors.muted,
                      },
                    ]}
                  />
                ) : null}
                <TextInput
                  value={card.definition}
                  onChangeText={(definition) => updateCard(card.key, { definition })}
                  placeholder="Definition"
                  placeholderTextColor={colors.faint}
                  style={[
                    styles.cardInput,
                    {
                      marginTop: 8,
                      backgroundColor: colors.bg,
                      borderColor: colors.line,
                      color: colors.ink,
                    },
                  ]}
                />
                {withExamples ? (
                  <TextInput
                    value={card.definitionExample ?? ""}
                    onChangeText={(definitionExample) =>
                      updateCard(card.key, { definitionExample })
                    }
                    placeholder="Definition example sentence (optional)"
                    placeholderTextColor={colors.faint}
                    style={[
                      styles.cardInput,
                      {
                        marginTop: 6,
                        fontStyle: "italic",
                        backgroundColor: colors.bg,
                        borderColor: colors.line,
                        color: colors.muted,
                      },
                    ]}
                  />
                ) : null}
              </View>
            ))}
          </View>

          <Pressable
            onPress={() => setCards((prev) => [...prev, makeBlankCard()])}
            style={[styles.addCardButton, { borderColor: colors.line }]}
          >
            <Plus color={colors.muted} size={16} />
            <Text style={[styles.addCardText, { color: colors.muted }]}>Add card</Text>
          </Pressable>

          {isEdit ? (
            <Pressable
              onPress={confirmDelete}
              style={[styles.deleteButton, { borderColor: colors.line }]}
            >
              <Trash2 color={colors.rose} size={15} />
              <Text style={[styles.deleteText, { color: colors.rose }]}>Delete set</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Bulk Import Modal */}
      <Modal visible={importOpen} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
          <View style={[styles.topBar, { borderBottomColor: colors.line }]}>
            <Pressable onPress={() => setImportOpen(false)} hitSlop={10}>
              <Text style={{ color: colors.muted, fontSize: 15 }}>Cancel</Text>
            </Pressable>
            <Text style={[styles.topTitle, { color: colors.ink }]}>Import cards</Text>
            <Pressable
              disabled={parsedImport.length === 0}
              onPress={applyImport}
              style={{ opacity: parsedImport.length === 0 ? 0.4 : 1 }}
            >
              <Text style={{ color: colors.cyan, fontSize: 15, fontWeight: "700" }}>
                Import ({parsedImport.length})
              </Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={[styles.importHint, { color: colors.muted }]}>
              Paste from Notes, Quizlet, Excel, or Google Docs.
            </Text>
            <TextInput
              value={rawImport}
              onChangeText={setRawImport}
              multiline
              placeholder={"Word 1\tDefinition 1\nWord 2\tDefinition 2"}
              placeholderTextColor={colors.faint}
              textAlignVertical="top"
              style={[
                styles.importTextarea,
                { backgroundColor: colors.surface, borderColor: colors.line, color: colors.ink },
              ]}
            />

            <Text style={[styles.label, { color: colors.faint, marginTop: 16 }]}>
              BETWEEN TERM AND DEFINITION
            </Text>
            <View style={styles.optionRow}>
              {(["tab", "comma", "custom"] as const).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setTermMode(m)}
                  style={[
                    styles.chip,
                    {
                      borderColor: termMode === m ? colors.cyan : colors.line,
                      backgroundColor: termMode === m ? colors.raised : colors.surface,
                    },
                  ]}
                >
                  <Text style={{ color: termMode === m ? colors.ink : colors.muted, fontSize: 13 }}>
                    {m === "tab" ? "Tab" : m === "comma" ? "Comma" : "Custom"}
                  </Text>
                </Pressable>
              ))}
              {termMode === "custom" ? (
                <TextInput
                  value={customTerm}
                  onChangeText={setCustomTerm}
                  placeholder="-"
                  placeholderTextColor={colors.faint}
                  style={[
                    styles.customInput,
                    { backgroundColor: colors.surface, borderColor: colors.line, color: colors.ink },
                  ]}
                />
              ) : null}
            </View>

            <Text style={[styles.label, { color: colors.faint, marginTop: 14 }]}>
              BETWEEN CARDS
            </Text>
            <View style={styles.optionRow}>
              {(["newline", "semicolon", "custom"] as const).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setCardMode(m)}
                  style={[
                    styles.chip,
                    {
                      borderColor: cardMode === m ? colors.cyan : colors.line,
                      backgroundColor: cardMode === m ? colors.raised : colors.surface,
                    },
                  ]}
                >
                  <Text style={{ color: cardMode === m ? colors.ink : colors.muted, fontSize: 13 }}>
                    {m === "newline" ? "New line" : m === "semicolon" ? "Semicolon" : "Custom"}
                  </Text>
                </Pressable>
              ))}
              {cardMode === "custom" ? (
                <TextInput
                  value={customCard}
                  onChangeText={setCustomCard}
                  placeholder="\n\n"
                  placeholderTextColor={colors.faint}
                  style={[
                    styles.customInput,
                    { backgroundColor: colors.surface, borderColor: colors.line, color: colors.ink },
                  ]}
                />
              ) : null}
            </View>

            <Pressable
              onPress={() => setSwapImport((v) => !v)}
              style={[
                styles.swapImportBtn,
                {
                  borderColor: swapImport ? colors.cyan : colors.line,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              <ArrowLeftRight color={swapImport ? colors.cyan : colors.muted} size={14} />
              <Text style={{ color: swapImport ? colors.cyan : colors.muted, fontSize: 13, fontWeight: "600" }}>
                Swap term & definition
              </Text>
            </Pressable>

            <Text style={[styles.label, { color: colors.faint, marginTop: 18 }]}>
              PREVIEW · {parsedImport.length} {parsedImport.length === 1 ? "CARD" : "CARDS"}
            </Text>
            {parsedImport.length === 0 ? (
              <Text style={{ color: colors.faint, fontSize: 13 }}>Nothing to preview yet.</Text>
            ) : (
              <View style={styles.cardsList}>
                {parsedImport.slice(0, 30).map((item, idx) => (
                  <View
                    key={`${idx}-${item.term}`}
                    style={[
                      styles.previewRow,
                      {
                        backgroundColor: colors.surface,
                        borderColor: item.incomplete ? colors.amber : colors.line,
                      },
                    ]}
                  >
                    <Text style={[styles.previewTerm, { color: colors.ink }]}>
                      {item.term || "—"}
                    </Text>
                    <Text style={[styles.previewDef, { color: colors.muted }]}>
                      {item.definition || "—"}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Card Image Modal (Wikimedia Commons + URL) */}
      <Modal
        visible={imageCardKey !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setImageCardKey(null)}
      >
        <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
          <View style={[styles.topBar, { borderBottomColor: colors.line }]}>
            <Pressable onPress={() => setImageCardKey(null)} hitSlop={10}>
              <Text style={{ color: colors.muted, fontSize: 15 }}>Cancel</Text>
            </Pressable>
            <Text style={[styles.topTitle, { color: colors.ink }]}>Card image</Text>
            <Pressable
              onPress={() => {
                if (imageCardKey && imageUrlDraft.trim()) {
                  updateCard(imageCardKey, {
                    imageUrl: imageUrlDraft.trim(),
                    imageAlt: imageQuery.trim() || undefined,
                  });
                }
                setImageCardKey(null);
              }}
              disabled={!imageUrlDraft.trim()}
              style={{ opacity: imageUrlDraft.trim() ? 1 : 0.4 }}
            >
              <Text style={{ color: colors.cyan, fontSize: 15, fontWeight: "700" }}>Use URL</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={[styles.label, { color: colors.faint }]}>SEARCH WIKIMEDIA COMMONS</Text>
            <View style={styles.tagInputRow}>
              <TextInput
                value={imageQuery}
                onChangeText={setImageQuery}
                onSubmitEditing={() => void searchWikimedia(imageQuery)}
                placeholder="Search free images..."
                placeholderTextColor={colors.faint}
                returnKeyType="search"
                style={[
                  styles.input,
                  {
                    flex: 1,
                    backgroundColor: colors.surface,
                    borderColor: colors.line,
                    color: colors.ink,
                  },
                ]}
              />
              <Pressable
                onPress={() => void searchWikimedia(imageQuery)}
                style={[
                  styles.tagAddBtn,
                  { backgroundColor: colors.surface, borderColor: colors.line },
                ]}
              >
                <Search color={colors.cyan} size={16} />
              </Pressable>
            </View>

            <Text style={[styles.label, { color: colors.faint, marginTop: 14 }]}>
              OR PASTE IMAGE URL
            </Text>
            <TextInput
              value={imageUrlDraft}
              onChangeText={setImageUrlDraft}
              placeholder="https://..."
              placeholderTextColor={colors.faint}
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.input,
                { backgroundColor: colors.surface, borderColor: colors.line, color: colors.ink },
              ]}
            />

            {searchingImages ? (
              <View style={{ paddingVertical: 28, alignItems: "center" }}>
                <ActivityIndicator color={colors.cyan} />
              </View>
            ) : imageResults.length > 0 ? (
              <View style={styles.imageGrid}>
                {imageResults.map((item) => (
                  <Pressable
                    key={item.url}
                    onPress={() => {
                      if (imageCardKey) {
                        updateCard(imageCardKey, {
                          imageUrl: item.url,
                          imageAlt: item.title,
                          imageCredit: item.credit,
                        });
                      }
                      setImageCardKey(null);
                    }}
                    style={[
                      styles.imageResultTile,
                      { borderColor: colors.line, backgroundColor: colors.surface },
                    ]}
                  >
                    <Image
                      source={{ uri: item.thumbUrl }}
                      style={styles.imageResultImg}
                      resizeMode="cover"
                    />
                    <Text
                      numberOfLines={1}
                      style={{ color: colors.muted, fontSize: 11, padding: 6 }}
                    >
                      {item.title}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text style={{ color: colors.faint, fontSize: 13, marginTop: 18 }}>
                Search for a word or paste a direct image URL.
              </Text>
            )}
          </ScrollView>
        </SafeAreaView>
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
    borderRadius: 10,
    paddingHorizontal: 16,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { fontSize: 14, fontWeight: "700" },
  content: { padding: 20, paddingBottom: 48 },
  error: { marginBottom: 14, fontSize: 13, fontWeight: "500" },
  label: { fontSize: 11, fontWeight: "700", letterSpacing: 1, marginBottom: 8 },
  input: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  langRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  langBox: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  langText: { fontSize: 14, fontWeight: "600" },
  swapBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  chips: { gap: 8, paddingBottom: 4 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  cardsHeader: {
    marginTop: 22,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  importPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  importPillText: { fontSize: 12, fontWeight: "600" },
  cardsList: { gap: 10 },
  cardBox: { borderRadius: 14, borderWidth: 1, padding: 14 },
  cardBoxHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  cardNumber: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  cardInput: {
    height: 44,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  addCardButton: {
    marginTop: 12,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  addCardText: { fontSize: 14, fontWeight: "600" },
  deleteButton: {
    marginTop: 24,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  deleteText: { fontSize: 14, fontWeight: "600" },
  importHint: { fontSize: 13, marginBottom: 10 },
  importTextarea: {
    minHeight: 150,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    fontSize: 14,
  },
  optionRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  customInput: {
    height: 36,
    minWidth: 70,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  swapImportBtn: {
    marginTop: 14,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  previewRow: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  previewTerm: { fontSize: 14, fontWeight: "600" },
  previewDef: { fontSize: 13 },
  tagInputRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  tagAddBtn: {
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cardImageBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  cardThumbWrap: {
    position: "relative",
    marginBottom: 10,
    borderRadius: 10,
    overflow: "hidden",
  },
  cardThumb: { width: "100%", height: 120, borderRadius: 10 },
  cardThumbClear: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  imageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 16,
  },
  imageResultTile: {
    width: "48%",
    borderRadius: 10,
    borderWidth: 1,
    overflow: "hidden",
  },
  imageResultImg: { width: "100%", height: 104 },
});
