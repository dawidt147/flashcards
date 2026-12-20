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
import { Flame, Target, CheckCircle2 } from "lucide-react-native";
import { api } from "@convex/_generated/api";
import { useThemeColors } from "@/theme";

function formatDuration(ms: number) {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

function formatShortDate(ms: number) {
  const d = new Date(ms);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function ProgressScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const progress = useQuery(api.mobile.getProgress);

  if (progress === undefined) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.cyan} />
      </SafeAreaView>
    );
  }

  const maxDayCount = Math.max(1, ...progress.last7Days.map((d) => d.count));

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.eyebrow, { color: colors.faint }]}>HISTORY · RETENTION</Text>
        <Text style={[styles.title, { color: colors.ink }]}>Progress</Text>

        {/* KPI Row */}
        <View style={styles.kpiRow}>
          <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Flame color={colors.amber} size={16} />
            <Text style={[styles.kpiValue, { color: colors.ink }]}>{progress.streakDays}d</Text>
            <Text style={[styles.kpiLabel, { color: colors.faint }]}>Streak</Text>
          </View>

          <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Target color={colors.cyan} size={16} />
            <Text style={[styles.kpiValue, { color: colors.ink }]}>
              {progress.accuracy !== null ? `${progress.accuracy}%` : "—"}
            </Text>
            <Text style={[styles.kpiLabel, { color: colors.faint }]}>Accuracy</Text>
          </View>

          <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <CheckCircle2 color={colors.mint} size={16} />
            <Text style={[styles.kpiValue, { color: colors.ink }]}>{progress.totalReviews}</Text>
            <Text style={[styles.kpiLabel, { color: colors.faint }]}>Reviews</Text>
          </View>
        </View>

        {/* 7-day activity */}
        <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.faint }]}>LAST 7 DAYS</Text>
            <Text style={[styles.sectionMeta, { color: colors.muted }]}>
              {progress.masteredCount} mastered · {progress.learningCount} learning · {progress.dueCount} due
            </Text>
          </View>

          <View style={styles.chartRow}>
            {progress.last7Days.map((day) => {
              const heightPct = day.count > 0 ? Math.max(12, Math.round((day.count / maxDayCount) * 100)) : 4;
              return (
                <View key={day.key} style={styles.barColumn}>
                  <Text style={[styles.barCount, { color: day.count > 0 ? colors.muted : colors.faint }]}>
                    {day.count > 0 ? day.count : ""}
                  </Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          height: `${heightPct}%`,
                          backgroundColor:
                            day.count === 0
                              ? colors.raised
                              : day.isToday
                                ? colors.cyan
                                : colors.violet,
                        },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.barLabel,
                      { color: day.isToday ? colors.cyan : colors.faint },
                    ]}
                  >
                    {day.label}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Needs work */}
        <Text style={[styles.groupTitle, { color: colors.faint }]}>NEEDS WORK</Text>
        {progress.troubleTerms.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              No trouble terms yet. Missed cards will appear here.
            </Text>
          </View>
        ) : (
          <View style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            {progress.troubleTerms.map((item, index) => (
              <Pressable
                key={item.cardId}
                onPress={() =>
                  router.push({ pathname: "/session", params: { courseId: item.courseId } })
                }
                style={({ pressed }) => [
                  styles.listRow,
                  index > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                  { opacity: pressed ? 0.75 : 1 },
                ]}
              >
                <View style={styles.rowMain}>
                  <Text style={[styles.itemTitle, { color: colors.ink }]} numberOfLines={1}>
                    {item.term}
                  </Text>
                  <Text style={[styles.itemSub, { color: colors.faint }]} numberOfLines={1}>
                    {item.setTitle}
                  </Text>
                </View>
                <View style={[styles.missBadge, { backgroundColor: colors.raised }]}>
                  <Text style={[styles.missText, { color: colors.rose }]}>
                    {item.misses}×
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}

        {/* Recent sessions */}
        <Text style={[styles.groupTitle, { color: colors.faint }]}>RECENT SESSIONS</Text>
        {progress.recentSessions.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              Finish a study session and it will show up here.
            </Text>
          </View>
        ) : (
          <View style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            {progress.recentSessions.map((session, index) => {
              const pct = session.total > 0 ? Math.round((session.passed / session.total) * 100) : 0;
              return (
                <Pressable
                  key={session.sessionId}
                  disabled={!session.hasSet}
                  onPress={() =>
                    session.hasSet
                      ? router.push({ pathname: "/session", params: { courseId: session.courseId } })
                      : null
                  }
                  style={({ pressed }) => [
                    styles.listRow,
                    index > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                    { opacity: !session.hasSet ? 0.6 : pressed ? 0.75 : 1 },
                  ]}
                >
                  <View style={styles.rowMain}>
                    <Text style={[styles.itemTitle, { color: colors.ink }]} numberOfLines={1}>
                      {session.setTitle}
                    </Text>
                    <Text style={[styles.itemSub, { color: colors.faint }]}>
                      {formatShortDate(session.reviewedAt)} · {session.passed}/{session.total} passed ·{" "}
                      {formatDuration(session.elapsedMs)}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.pctText,
                      { color: pct >= 80 ? colors.mint : pct >= 50 ? colors.amber : colors.rose },
                    ]}
                  >
                    {pct}%
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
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
  kpiRow: { marginTop: 18, flexDirection: "row", gap: 10 },
  kpiCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  kpiValue: { fontSize: 22, fontWeight: "700", letterSpacing: -0.4 },
  kpiLabel: { fontSize: 11, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.6 },
  sectionCard: {
    marginTop: 16,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  sectionHeader: { gap: 4 },
  sectionTitle: { fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  sectionMeta: { fontSize: 12 },
  chartRow: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    height: 116,
    gap: 8,
  },
  barColumn: { flex: 1, alignItems: "center", height: "100%" },
  barCount: { fontSize: 10, height: 14, marginBottom: 4 },
  barTrack: {
    flex: 1,
    width: "100%",
    maxWidth: 26,
    justifyContent: "flex-end",
  },
  barFill: {
    width: "100%",
    borderRadius: 6,
  },
  barLabel: { marginTop: 6, fontSize: 11, fontWeight: "600" },
  groupTitle: {
    marginTop: 22,
    marginBottom: 10,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  emptyCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 18,
  },
  emptyText: { fontSize: 14, textAlign: "center" },
  listCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    gap: 12,
  },
  rowMain: { flex: 1, minWidth: 0 },
  itemTitle: { fontSize: 15, fontWeight: "600" },
  itemSub: { marginTop: 3, fontSize: 12 },
  missBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  missText: { fontSize: 12, fontWeight: "700" },
  pctText: { fontSize: 14, fontWeight: "700" },
});
