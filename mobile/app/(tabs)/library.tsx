import { useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { useMutation, useQuery } from "convex/react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FolderPlus, Plus, Trash2, X } from "lucide-react-native";
import { api } from "@convex/_generated/api";
import { useThemeColors } from "@/theme";

type Tab = "flashcards" | "notes" | "folders";

type FolderColor = "mint" | "cyan" | "violet" | "amber" | "rose";

const FOLDER_COLOR_ORDER: FolderColor[] = ["mint", "cyan", "violet", "amber", "rose"];

function folderColorKey(folder: MobileFolder, rawFolders: MobileFolder[]): FolderColor {
  if (folder.color) return folder.color;
  const idx = rawFolders.findIndex((item) => item.slug === folder.slug);
  return FOLDER_COLOR_ORDER[(idx >= 0 ? idx : 0) % FOLDER_COLOR_ORDER.length];
}

type MobileFolder = {
  id: string;
  slug: string;
  title: string;
  color?: FolderColor | null;
  parentId: string | null;
  parentSlug: string | null;
};

function flattenFolders(folders: MobileFolder[]) {
  const bySlug = new Map(folders.map((f) => [f.slug, f]));
  const children = new Map<string | null, MobileFolder[]>();
  for (const folder of folders) {
    const key = folder.parentSlug && bySlug.has(folder.parentSlug) ? folder.parentSlug : null;
    const list = children.get(key) ?? [];
    list.push(folder);
    children.set(key, list);
  }
  for (const list of children.values()) {
    list.sort((a, b) => a.title.localeCompare(b.title));
  }

  const result: Array<{ folder: MobileFolder; depth: number; pathLabel: string }> = [];
  function walk(parentSlug: string | null, depth: number, prefix: string[]) {
    for (const folder of children.get(parentSlug) ?? []) {
      const nextPrefix = [...prefix, folder.title];
      result.push({ folder, depth, pathLabel: nextPrefix.join(" / ") });
      walk(folder.slug, depth + 1, nextPrefix);
    }
  }
  walk(null, 0, []);
  return result;
}

function descendantFolderSlugs(folders: MobileFolder[], rootSlug: string): Set<string> {
  const out = new Set<string>([rootSlug]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const folder of folders) {
      if (folder.parentSlug && out.has(folder.parentSlug) && !out.has(folder.slug)) {
        out.add(folder.slug);
        changed = true;
      }
    }
  }
  return out;
}

export default function LibraryScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const library = useQuery(api.mobile.getLibrary);
  const deleteSet = useMutation(api.mobile.deleteMobileSet);
  const deleteNote = useMutation(api.mobile.deleteMobileNote);
  const deleteFolder = useMutation(api.mobile.deleteMobileFolder);
  const createFolder = useMutation(api.mobile.createMobileFolder);

  const [tab, setTab] = useState<Tab>("flashcards");
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [folderTitle, setFolderTitle] = useState("");
  const [parentSlug, setParentSlug] = useState<string | null>(null);
  const [folderColor, setFolderColor] = useState<"mint" | "cyan" | "violet" | "amber" | "rose">("violet");
  const [creatingFolder, setCreatingFolder] = useState(false);

  const flattenedFolders = useMemo(
    () => flattenFolders(library?.folders ?? []),
    [library?.folders],
  );

  if (library === undefined) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.cyan} />
      </SafeAreaView>
    );
  }

  const allowedSlugs = selectedFolder
    ? descendantFolderSlugs(library.folders, selectedFolder)
    : null;

  const visibleSets = allowedSlugs
    ? library.sets.filter((set) => set.folderSlugs.some((slug) => allowedSlugs.has(slug)))
    : library.sets;

  function openNewFolderModal(defaultParent: string | null = null) {
    setFolderTitle("");
    setParentSlug(defaultParent);
    setFolderModalOpen(true);
  }

  async function handleCreateFolder() {
    const trimmed = folderTitle.trim();
    if (!trimmed || creatingFolder) return;
    setCreatingFolder(true);
    try {
      await createFolder({
        title: trimmed,
        ...(parentSlug ? { parentSlug } : {}),
        color: folderColor,
      });
      setFolderModalOpen(false);
      setFolderTitle("");
      setParentSlug(null);
    } catch (error) {
      Alert.alert(
        "Could not create folder",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setCreatingFolder(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.eyebrow, { color: colors.faint }]}>FOLDERS → SETS → CARDS</Text>
            <Text style={[styles.title, { color: colors.ink }]}>Library</Text>
          </View>
          {tab === "folders" ? (
            <Pressable
              onPress={() => openNewFolderModal(null)}
              style={({ pressed }) => [
                styles.newButton,
                { backgroundColor: colors.cyan, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <FolderPlus color={colors.onaccent} size={16} />
              <Text style={[styles.newButtonText, { color: colors.onaccent }]}>New folder</Text>
            </Pressable>
          ) : tab === "notes" ? (
            <Pressable
              onPress={() => router.push("/note-editor")}
              style={({ pressed }) => [
                styles.newButton,
                { backgroundColor: colors.cyan, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Plus color={colors.onaccent} size={16} />
              <Text style={[styles.newButtonText, { color: colors.onaccent }]}>New note</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => router.push("/editor")}
              style={({ pressed }) => [
                styles.newButton,
                { backgroundColor: colors.cyan, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Plus color={colors.onaccent} size={16} />
              <Text style={[styles.newButtonText, { color: colors.onaccent }]}>New set</Text>
            </Pressable>
          )}
        </View>

        {/* Tabs */}
        <View style={[styles.segmented, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          {(["flashcards", "notes", "folders"] as const).map((item) => {
            const active = tab === item;
            return (
              <Pressable
                key={item}
                onPress={() => setTab(item)}
                style={[
                  styles.segmentButton,
                  active && { backgroundColor: colors.raised },
                ]}
              >
                <Text style={[styles.segmentText, { color: active ? colors.ink : colors.muted }]}>
                  {item === "flashcards" ? "Flashcards" : item === "notes" ? "Notes" : "Folders"}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tab === "flashcards" ? (
          <>
            {flattenedFolders.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                <Pressable
                  onPress={() => setSelectedFolder(null)}
                  style={[
                    styles.chip,
                    {
                      borderColor: selectedFolder === null ? colors.cyan : colors.line,
                      backgroundColor: selectedFolder === null ? colors.raised : colors.surface,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: selectedFolder === null ? colors.ink : colors.muted }]}>
                    All
                  </Text>
                </Pressable>
                {flattenedFolders.map(({ folder, pathLabel }) => {
                  const active = selectedFolder === folder.slug;
                  const dotColor = colors[folderColorKey(folder, library.folders)];
                  return (
                    <Pressable
                      key={folder.slug}
                      onPress={() => setSelectedFolder(folder.slug)}
                      style={[
                        styles.chip,
                        {
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 6,
                          borderColor: active ? dotColor : colors.line,
                          backgroundColor: active ? colors.raised : colors.surface,
                        },
                      ]}
                    >
                      <View
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 2,
                          backgroundColor: dotColor,
                        }}
                      />
                      <Text style={[styles.chipText, { color: active ? colors.ink : colors.muted }]}>
                        {pathLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {visibleSets.length === 0 ? (
              <Text style={[styles.empty, { color: colors.muted }]}>No flashcard sets here yet.</Text>
            ) : (
              <View style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
                {visibleSets.map((set, index) => (
                  <View
                    key={set.id}
                    style={[
                      styles.folderRow,
                      index > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                    ]}
                  >
                    <Pressable
                      onPress={() =>
                        router.push({ pathname: "/set", params: { courseId: set.id } })
                      }
                      style={({ pressed }) => [
                        styles.folderMain,
                        { opacity: pressed ? 0.75 : 1 },
                      ]}
                    >
                      <Text style={[styles.itemTitle, { color: colors.ink }]}>{set.title}</Text>
                      {set.description ? (
                        <Text style={[styles.itemSub, { color: colors.muted }]} numberOfLines={2}>
                          {set.description}
                        </Text>
                      ) : null}
                      <Text style={[styles.meta, { color: colors.faint }]}>
                        {set.termCount} {set.termCount === 1 ? "term" : "terms"}
                      </Text>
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
                                await deleteSet({ courseId: set.id });
                              },
                            },
                          ],
                        )
                      }
                      hitSlop={10}
                      accessibilityLabel="Delete set"
                      style={styles.folderDeleteBtn}
                    >
                      <Trash2 color={colors.rose} size={16} />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
          </>
        ) : null}

        {tab === "notes" ? (
          library.notes.length === 0 ? (
            <Text style={[styles.empty, { color: colors.muted }]}>No notes yet.</Text>
          ) : (
            <View style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              {library.notes.map((note, index) => (
                <View
                  key={note.id}
                  style={[
                    styles.folderRow,
                    index > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                  ]}
                >
                  <Pressable
                    onPress={() =>
                      router.push({ pathname: "/note", params: { slug: note.slug } })
                    }
                    style={({ pressed }) => [
                      styles.folderMain,
                      { opacity: pressed ? 0.75 : 1 },
                    ]}
                  >
                    <Text style={[styles.itemTitle, { color: colors.ink }]}>{note.title}</Text>
                    <Text style={[styles.meta, { color: colors.faint }]}>
                      {note.primaryLanguage === "english" ? "English" : "Polish"} →{" "}
                      {note.secondaryLanguage === "english" ? "English" : "Polish"} ·{" "}
                      {note.paragraphCount} {note.paragraphCount === 1 ? "paragraph" : "paragraphs"}
                      {note.folderSlug
                        ? ` · ${library.folders.find((f) => f.slug === note.folderSlug)?.title ?? note.folderSlug}`
                        : ""}
                      {note.readAt ? " · Read" : ""}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      Alert.alert(
                        "Delete note?",
                        `Delete “${note.title}”? This cannot be undone.`,
                        [
                          { text: "Cancel", style: "cancel" },
                          {
                            text: "Delete",
                            style: "destructive",
                            onPress: async () => {
                              await deleteNote({ noteId: note.id });
                            },
                          },
                        ],
                      )
                    }
                    hitSlop={10}
                    accessibilityLabel="Delete note"
                    style={styles.folderDeleteBtn}
                  >
                    <Trash2 color={colors.rose} size={16} />
                  </Pressable>
                </View>
              ))}
            </View>
          )
        ) : null}

        {tab === "folders" ? (
          flattenedFolders.length === 0 ? (
            <Text style={[styles.empty, { color: colors.muted }]}>No folders yet.</Text>
          ) : (
            <View style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              {flattenedFolders.map(({ folder, depth }, index) => {
                const subtree = descendantFolderSlugs(library.folders, folder.slug);
                const count = library.sets.filter((set) =>
                  set.folderSlugs.some((slug) => subtree.has(slug)),
                ).length;
                return (
                  <View
                    key={folder.slug}
                    style={[
                      styles.folderRow,
                      index > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                    ]}
                  >
                    <Pressable
                      onPress={() => {
                        setSelectedFolder(folder.slug);
                        setTab("flashcards");
                      }}
                      style={({ pressed }) => [
                        styles.folderMain,
                        { paddingLeft: 16 + depth * 18, opacity: pressed ? 0.75 : 1 },
                      ]}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <View
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: 3,
                            backgroundColor: colors[folderColorKey(folder, library.folders)],
                          }}
                        />
                        <Text style={[styles.itemTitle, { color: colors.ink }]}>{folder.title}</Text>
                      </View>
                      <Text style={[styles.meta, { color: colors.faint }]}>
                        {count} {count === 1 ? "set" : "sets"}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => openNewFolderModal(folder.slug)}
                      hitSlop={10}
                      accessibilityLabel="Add subfolder"
                      style={styles.folderActionBtn}
                    >
                      <FolderPlus color={colors.muted} size={16} />
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        Alert.alert(
                          "Delete folder?",
                          `Remove “${folder.title}”? Sets inside will stay in your library.`,
                          [
                            { text: "Cancel", style: "cancel" },
                            {
                              text: "Delete",
                              style: "destructive",
                              onPress: async () => {
                                await deleteFolder({ slug: folder.slug });
                                if (selectedFolder === folder.slug) {
                                  setSelectedFolder(null);
                                }
                              },
                            },
                          ],
                        )
                      }
                      hitSlop={10}
                      accessibilityLabel="Delete folder"
                      style={styles.folderDeleteBtn}
                    >
                      <Trash2 color={colors.rose} size={16} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )
        ) : null}
      </ScrollView>

      <Modal
        visible={folderModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFolderModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.ink }]}>
                {parentSlug ? "New subfolder" : "New folder"}
              </Text>
              <Pressable onPress={() => setFolderModalOpen(false)} hitSlop={10}>
                <X color={colors.muted} size={18} />
              </Pressable>
            </View>

            <Text style={[styles.modalLabel, { color: colors.muted }]}>Name</Text>
            <TextInput
              value={folderTitle}
              onChangeText={setFolderTitle}
              placeholder="e.g. Polish"
              placeholderTextColor={colors.faint}
              autoFocus
              style={[
                styles.modalInput,
                { backgroundColor: colors.bg, borderColor: colors.line, color: colors.ink },
              ]}
            />

            <Text style={[styles.modalLabel, { color: colors.muted, marginTop: 14 }]}>Color</Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
              {(["mint", "cyan", "violet", "amber", "rose"] as const).map((swatch) => {
                const selected = folderColor === swatch;
                return (
                  <Pressable
                    key={swatch}
                    onPress={() => setFolderColor(swatch)}
                    accessibilityLabel={`Color ${swatch}`}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      backgroundColor: colors[swatch],
                      borderWidth: selected ? 2.5 : 0,
                      borderColor: colors.ink,
                    }}
                  />
                );
              })}
            </View>

            {flattenedFolders.length > 0 ? (
              <>
                <Text style={[styles.modalLabel, { color: colors.muted, marginTop: 14 }]}>
                  Parent folder (optional)
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.modalChips}
                >
                  <Pressable
                    onPress={() => setParentSlug(null)}
                    style={[
                      styles.chip,
                      {
                        borderColor: parentSlug === null ? colors.cyan : colors.line,
                        backgroundColor: parentSlug === null ? colors.raised : colors.bg,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: parentSlug === null ? colors.ink : colors.muted }]}>
                      None (top level)
                    </Text>
                  </Pressable>
                  {flattenedFolders.map(({ folder, pathLabel }) => {
                    const active = parentSlug === folder.slug;
                    return (
                      <Pressable
                        key={folder.slug}
                        onPress={() => setParentSlug(folder.slug)}
                        style={[
                          styles.chip,
                          {
                            borderColor: active ? colors.cyan : colors.line,
                            backgroundColor: active ? colors.raised : colors.bg,
                          },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: active ? colors.ink : colors.muted }]}>
                          {pathLabel}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </>
            ) : null}

            <Pressable
              onPress={handleCreateFolder}
              disabled={!folderTitle.trim() || creatingFolder}
              style={({ pressed }) => [
                styles.modalSubmit,
                {
                  backgroundColor: colors.cyan,
                  opacity: !folderTitle.trim() || creatingFolder ? 0.5 : pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text style={[styles.modalSubmitText, { color: colors.onaccent }]}>
                {creatingFolder ? "Creating..." : "Create folder"}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 20, paddingBottom: 40 },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
  },
  eyebrow: { fontSize: 11, fontWeight: "600", letterSpacing: 1 },
  title: { marginTop: 4, fontSize: 28, fontWeight: "700", letterSpacing: -0.5 },
  newButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 10,
  },
  newButtonText: { fontSize: 14, fontWeight: "700" },
  segmented: {
    marginTop: 18,
    flexDirection: "row",
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
  },
  segmentButton: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentText: { fontSize: 14, fontWeight: "600" },
  chips: { gap: 8, paddingVertical: 14 },
  chip: {
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: "center",
  },
  chipText: { fontSize: 13, fontWeight: "600" },
  empty: { marginTop: 28, textAlign: "center", fontSize: 14 },
  listCard: { marginTop: 12, borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  itemTitle: { fontSize: 16, fontWeight: "600" },
  itemSub: { marginTop: 4, fontSize: 13, lineHeight: 18 },
  meta: { marginTop: 6, fontSize: 12 },
  folderRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  folderMain: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  folderActionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 14,
  },
  folderDeleteBtn: {
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  modalTitle: { fontSize: 17, fontWeight: "700" },
  modalLabel: { fontSize: 12, fontWeight: "600", marginBottom: 6 },
  modalInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  modalChips: { gap: 8, paddingVertical: 4 },
  modalSubmit: {
    marginTop: 18,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  modalSubmitText: { fontSize: 15, fontWeight: "700" },
});
