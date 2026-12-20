import { useState } from "react";
import { useRouter } from "expo-router";
import { useMutation, useQuery } from "convex/react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Plus, Trash2 } from "lucide-react-native";
import { api } from "@convex/_generated/api";
import { useThemeColors } from "@/theme";

type Tab = "flashcards" | "notes" | "folders";

export default function LibraryScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const library = useQuery(api.mobile.getLibrary);
  const deleteSet = useMutation(api.mobile.deleteMobileSet);
  const deleteNote = useMutation(api.mobile.deleteMobileNote);
  const deleteFolder = useMutation(api.mobile.deleteMobileFolder);
  const [tab, setTab] = useState<Tab>("flashcards");
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);

  if (library === undefined) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.cyan} />
      </SafeAreaView>
    );
  }

  const visibleSets = selectedFolder
    ? library.sets.filter((set) => set.folderSlugs.includes(selectedFolder))
    : library.sets;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.eyebrow, { color: colors.faint }]}>SUBJECTS → SETS → CARDS</Text>
            <Text style={[styles.title, { color: colors.ink }]}>Library</Text>
          </View>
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
            {library.folders.length > 0 ? (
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
                {library.folders.map((folder) => {
                  const active = selectedFolder === folder.slug;
                  return (
                    <Pressable
                      key={folder.slug}
                      onPress={() => setSelectedFolder(folder.slug)}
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
          library.folders.length === 0 ? (
            <Text style={[styles.empty, { color: colors.muted }]}>No folders yet.</Text>
          ) : (
            <View style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              {library.folders.map((folder, index) => {
                const count = library.sets.filter((set) => set.folderSlugs.includes(folder.slug)).length;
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
                        { opacity: pressed ? 0.75 : 1 },
                      ]}
                    >
                      <Text style={[styles.itemTitle, { color: colors.ink }]}>{folder.title}</Text>
                      <Text style={[styles.meta, { color: colors.faint }]}>
                        {count} {count === 1 ? "set" : "sets"}
                      </Text>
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
                      <Trash2 color={colors.faint} size={17} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 20, paddingBottom: 40 },
  eyebrow: { fontSize: 11, fontWeight: "600", letterSpacing: 1 },
  title: { marginTop: 6, fontSize: 32, fontWeight: "700", letterSpacing: -0.6 },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
  },
  newButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 36,
    marginBottom: 4,
  },
  newButtonText: { fontSize: 13, fontWeight: "700" },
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
  segmentText: { fontSize: 13, fontWeight: "600" },
  chips: { marginTop: 14, gap: 8, paddingBottom: 4 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  chipText: { fontSize: 13, fontWeight: "500" },
  empty: { marginTop: 28, textAlign: "center", fontSize: 15 },
  listCard: { marginTop: 16, borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  listRow: { padding: 16 },
  folderRow: { flexDirection: "row", alignItems: "center" },
  folderMain: { flex: 1, padding: 16 },
  folderDeleteBtn: { paddingHorizontal: 16, paddingVertical: 14 },
  itemTitle: { fontSize: 16, fontWeight: "600" },
  itemSub: { marginTop: 4, fontSize: 14 },
  meta: { marginTop: 6, fontSize: 12 },
});
