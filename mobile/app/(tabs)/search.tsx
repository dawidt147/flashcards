import { useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { useQuery } from "convex/react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Search as SearchIcon, X } from "lucide-react-native";
import { api } from "@convex/_generated/api";
import { useThemeColors } from "@/theme";

function normalizeSearch(value: string) {
  if (!value) return "";
  return value
    .replace(/[łŁ]/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export default function SearchScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const corpus = useQuery(api.mobile.getMobileSearchCorpus);
  const [query, setQuery] = useState("");
  const [folderSlug, setFolderSlug] = useState<string | null>(null);

  const index = useMemo(() => {
    if (!corpus) return null;
    const sets = corpus.sets.map((set) => ({
      set,
      normText: normalizeSearch(`${set.title} ${set.description}`),
    }));
    const cards = corpus.sets.flatMap((set) =>
      set.cards.map((card) => ({
        card,
        set,
        normTerm: normalizeSearch(card.term),
        normDef: normalizeSearch(card.definition),
      })),
    );
    const notes = corpus.notes.map((note) => ({
      note,
      normText: normalizeSearch(`${note.title} ${note.titleSecondary} ${note.searchBody}`),
    }));
    return { sets, cards, notes };
  }, [corpus]);

  const allowedFolders = useMemo(() => {
    if (!corpus || !folderSlug) return null;
    const out = new Set<string>([folderSlug]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const f of corpus.folders) {
        if (f.parentSlug && out.has(f.parentSlug) && !out.has(f.slug)) {
          out.add(f.slug);
          changed = true;
        }
      }
    }
    return out;
  }, [corpus, folderSlug]);

  const results = useMemo(() => {
    if (!index) return { sets: [], cards: [], notes: [] };
    const tokens = normalizeSearch(query.trim()).split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return { sets: [], cards: [], notes: [] };

    const matchedSets = index.sets
      .filter(({ set, normText }) => {
        if (allowedFolders && !set.folderSlugs.some((s) => allowedFolders.has(s))) return false;
        return tokens.every((tok) => normText.includes(tok));
      })
      .map(({ set }) => set);

    const matchedCards = index.cards
      .filter(({ set, normTerm, normDef }) => {
        if (allowedFolders && !set.folderSlugs.some((s) => allowedFolders.has(s))) return false;
        return tokens.every((tok) => normTerm.includes(tok) || normDef.includes(tok));
      })
      .slice(0, 50);

    const matchedNotes = allowedFolders
      ? []
      : index.notes
          .filter(({ normText }) => tokens.every((tok) => normText.includes(tok)))
          .map(({ note }) => note);

    return { sets: matchedSets, cards: matchedCards, notes: matchedNotes };
  }, [index, query, allowedFolders]);

  if (corpus === undefined) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.cyan} />
      </SafeAreaView>
    );
  }

  const hasQuery = query.trim().length > 0;
  const totalHits = results.sets.length + results.cards.length + results.notes.length;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.title, { color: colors.ink }]}>Search</Text>

        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.surface, borderColor: colors.line },
          ]}
        >
          <SearchIcon color={colors.faint} size={18} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search sets, cards, and notes"
            placeholderTextColor={colors.faint}
            autoCorrect={false}
            style={[styles.searchInput, { color: colors.ink }]}
          />
          {hasQuery ? (
            <Pressable onPress={() => setQuery("")} hitSlop={10}>
              <X color={colors.muted} size={16} />
            </Pressable>
          ) : null}
        </View>

        {corpus.folders.length > 0 ? (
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
              <Text style={[styles.chipText, { color: folderSlug === null ? colors.ink : colors.muted }]}>
                All
              </Text>
            </Pressable>
            {corpus.folders.map((folder) => {
              const active = folderSlug === folder.slug;
              return (
                <Pressable
                  key={folder.slug}
                  onPress={() => setFolderSlug(active ? null : folder.slug)}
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

        {!hasQuery ? (
          <Text style={[styles.hint, { color: colors.muted }]}>
            Search set titles, card terms & definitions, and bilingual notes.
          </Text>
        ) : null}

        {hasQuery && totalHits === 0 ? (
          <Text style={[styles.hint, { color: colors.muted }]}>
            Nothing matches “{query.trim()}”.
          </Text>
        ) : null}

        {results.sets.length > 0 ? (
          <>
            <Text style={[styles.sectionLabel, { color: colors.faint }]}>
              SETS · {results.sets.length}
            </Text>
            <View style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              {results.sets.map((set, idx) => (
                <Pressable
                  key={set.id}
                  onPress={() => router.push({ pathname: "/set", params: { courseId: set.id } })}
                  style={({ pressed }) => [
                    styles.row,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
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
              ))}
            </View>
          </>
        ) : null}

        {results.cards.length > 0 ? (
          <>
            <Text style={[styles.sectionLabel, { color: colors.faint }]}>
              CARDS · {results.cards.length}
            </Text>
            <View style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              {results.cards.map(({ card, set }, idx) => (
                <Pressable
                  key={card.id}
                  onPress={() => router.push({ pathname: "/set", params: { courseId: set.id } })}
                  style={({ pressed }) => [
                    styles.row,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                    { opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <Text style={[styles.itemTitle, { color: colors.ink }]}>{card.term}</Text>
                  <Text style={[styles.itemSub, { color: colors.muted }]}>{card.definition}</Text>
                  <Text style={[styles.meta, { color: colors.faint }]}>in {set.title}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        {results.notes.length > 0 ? (
          <>
            <Text style={[styles.sectionLabel, { color: colors.faint }]}>
              NOTES · {results.notes.length}
            </Text>
            <View style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              {results.notes.map((note, idx) => (
                <Pressable
                  key={note.id}
                  onPress={() => router.push({ pathname: "/note", params: { slug: note.slug } })}
                  style={({ pressed }) => [
                    styles.row,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                    { opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <Text style={[styles.itemTitle, { color: colors.ink }]}>{note.title}</Text>
                  {note.preview ? (
                    <Text style={[styles.itemSub, { color: colors.muted }]} numberOfLines={2}>
                      {note.preview}
                    </Text>
                  ) : null}
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 20, paddingBottom: 40 },
  title: { fontSize: 28, fontWeight: "700", letterSpacing: -0.5 },
  searchBox: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  searchInput: { flex: 1, fontSize: 16 },
  chips: { gap: 8, paddingVertical: 14 },
  chip: {
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: "center",
  },
  chipText: { fontSize: 13, fontWeight: "600" },
  hint: { marginTop: 16, fontSize: 14, lineHeight: 20 },
  sectionLabel: {
    marginTop: 20,
    marginBottom: 8,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  listCard: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  row: { paddingHorizontal: 16, paddingVertical: 14 },
  itemTitle: { fontSize: 16, fontWeight: "600" },
  itemSub: { marginTop: 4, fontSize: 13, lineHeight: 18 },
  meta: { marginTop: 6, fontSize: 12 },
});
