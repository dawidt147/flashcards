import { useRouter } from "expo-router";
import { useQuery } from "convex/react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LogOut, Play } from "lucide-react-native";
import { api } from "@convex/_generated/api";
import { useAuth } from "@/auth";
import { useThemeColors } from "@/theme";

function greeting(name: string) {
  const hour = new Date().getHours();
  if (hour < 12) return `Good morning, ${name}`;
  if (hour < 18) return `Good afternoon, ${name}`;
  return `Good evening, ${name}`;
}

function formatDateStamp() {
  const now = new Date();
  return now.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export default function TodayScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const { signOut } = useAuth();
  const home = useQuery(api.mobile.getHome);

  if (home === undefined) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.cyan} />
      </SafeAreaView>
    );
  }

  const featured = home.sets.find((set) => set.termCount > 0) ?? null;
  const recent = featured ? home.sets.filter((set) => set.id !== featured.id) : home.sets;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topRow}>
          <Text style={[styles.stamp, { color: colors.faint }]}>{formatDateStamp().toUpperCase()}</Text>
          <Pressable
            onPress={() => signOut()}
            accessibilityLabel="Sign out"
            style={[styles.iconButton, { borderColor: colors.line, backgroundColor: colors.surface }]}
          >
            <LogOut color={colors.muted} size={16} />
          </Pressable>
        </View>

        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.ink }]}>Today</Text>
          {home.languagePair ? (
            <View style={[styles.pill, { borderColor: colors.line }]}>
              <Text style={[styles.pillText, { color: colors.muted }]}>{home.languagePair}</Text>
            </View>
          ) : null}
        </View>
        <Text style={[styles.greeting, { color: colors.muted }]}>{greeting(home.name)}</Text>

        {/* Due Queue Card */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Text style={[styles.eyebrow, { color: colors.faint }]}>REVIEW QUEUE</Text>
          <Text style={[styles.dueNumber, { color: colors.ink }]}>
            {home.dueCount}{" "}
            <Text style={[styles.dueUnit, { color: colors.muted }]}>
              {home.dueCount === 1 ? "item due" : "items due"}
            </Text>
          </Text>
          <Text style={[styles.cardBody, { color: colors.muted }]}>
            {home.dueCount > 0
              ? "Cards whose next review time has arrived."
              : "Nothing is due. Cards you have not studied yet stay out of this queue."}
          </Text>

          {home.dueByFolder.length > 0 ? (
            <View style={styles.folderRow}>
              {home.dueByFolder.map((item) => (
                <View key={item.title} style={[styles.chip, { backgroundColor: colors.raised }]}>
                  <Text style={[styles.chipText, { color: colors.muted }]}>
                    {item.title} · {item.count}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {home.dueCount > 0 ? (
            <Pressable
              onPress={() => router.push({ pathname: "/session", params: { mode: "due" } })}
              style={({ pressed }) => [
                styles.primaryButton,
                { backgroundColor: colors.cyan, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Play color={colors.onaccent} size={15} fill={colors.onaccent} />
              <Text style={[styles.primaryButtonText, { color: colors.onaccent }]}>Start review</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Continue Studying */}
        {featured ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Continue</Text>
            <Pressable
              onPress={() =>
                router.push({ pathname: "/session", params: { courseId: featured.id } })
              }
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.line,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text style={[styles.setTitle, { color: colors.ink }]}>{featured.title}</Text>
              {featured.description ? (
                <Text style={[styles.setDesc, { color: colors.muted }]} numberOfLines={2}>
                  {featured.description}
                </Text>
              ) : null}
              <Text style={[styles.meta, { color: colors.faint }]}>
                {featured.termCount} {featured.termCount === 1 ? "term" : "terms"}
                {featured.folderTitle ? ` · ${featured.folderTitle}` : ""}
                {featured.dueCount > 0 ? ` · ${featured.dueCount} due` : ""}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Recent Sets */}
        {recent.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Recent sets</Text>
            <View style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              {recent.map((set, index) => (
                <Pressable
                  key={set.id}
                  onPress={() =>
                    set.termCount > 0
                      ? router.push({ pathname: "/session", params: { courseId: set.id } })
                      : null
                  }
                  style={({ pressed }) => [
                    styles.listRow,
                    index > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                    { opacity: set.termCount === 0 ? 0.55 : pressed ? 0.75 : 1 },
                  ]}
                >
                  <Text style={[styles.setTitle, { color: colors.ink }]}>{set.title}</Text>
                  <Text style={[styles.meta, { color: colors.faint }]}>
                    {set.termCount} {set.termCount === 1 ? "term" : "terms"}
                    {set.folderTitle ? ` · ${set.folderTitle}` : ""}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 20, paddingBottom: 40 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  stamp: { fontSize: 11, fontWeight: "600", letterSpacing: 1 },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  titleRow: { marginTop: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 32, fontWeight: "700", letterSpacing: -0.6 },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 11, fontWeight: "600" },
  greeting: { marginTop: 4, fontSize: 15, marginBottom: 20 },
  card: { borderRadius: 16, borderWidth: 1, padding: 18 },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.1 },
  dueNumber: { marginTop: 6, fontSize: 34, fontWeight: "700", letterSpacing: -0.8 },
  dueUnit: { fontSize: 16, fontWeight: "500" },
  cardBody: { marginTop: 6, fontSize: 14, lineHeight: 20 },
  folderRow: { marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontSize: 12, fontWeight: "500" },
  primaryButton: {
    marginTop: 16,
    height: 46,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryButtonText: { fontSize: 15, fontWeight: "600" },
  section: { marginTop: 24 },
  sectionTitle: { fontSize: 18, fontWeight: "600", marginBottom: 10 },
  setTitle: { fontSize: 16, fontWeight: "600" },
  setDesc: { marginTop: 4, fontSize: 14 },
  meta: { marginTop: 6, fontSize: 12 },
  listCard: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  listRow: { padding: 16 },
});
