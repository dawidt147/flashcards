import { useRouter } from "expo-router";
import { useMutation, useQuery } from "convex/react";
import Constants from "expo-constants";
import { Image, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LogOut, Monitor, Moon, Sun, X } from "lucide-react-native";
import { api } from "@convex/_generated/api";
import { useAuth } from "@/auth";
import { useThemePreference, type ThemePreference } from "@/theme";

const LESSON_SIZES = [10, 15, 20, 30] as const;
const NEW_BUDGETS = [0, 5, 10, 15] as const;
const RETENTIONS = [
  { value: 0.85, label: "85%" },
  { value: 0.9, label: "90%" },
  { value: 0.95, label: "95%" },
] as const;
const REMINDER_HOURS = [8, 12, 18, 19, 20, 21] as const;

export default function SettingsScreen() {
  const router = useRouter();
  const { session, apiUrl, signOut } = useAuth();
  const { preference, setPreference, colors } = useThemePreference();

  const home = useQuery(api.mobile.getHome);
  const studySettings = useQuery(api.studySettings.getMobileStudySettings);
  const reminderSync = useQuery(api.reminders.getMobileReminderSync);

  const saveLanguages = useMutation(api.mobile.saveMobileLanguages);
  const saveStudy = useMutation(api.studySettings.saveMobileStudySettings);
  const saveReminders = useMutation(api.mobile.saveMobileReminderSettings);

  const appVersion = Constants.expoConfig?.version ?? "1.0.0";
  const displayName = home?.name || session?.userName || "Signed in";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "K";

  async function handleSignOut() {
    await signOut();
    router.replace("/login");
  }

  function updateStudy(patch: Partial<NonNullable<typeof studySettings>>) {
    if (!studySettings) return;
    const next = { ...studySettings, ...patch };
    if (next.newCardsPerLesson > next.cardsPerLesson) {
      next.newCardsPerLesson = next.cardsPerLesson;
    }
    void saveStudy(next);
  }

  function updateReminders(
    patch: Partial<{
      enabled: boolean;
      reminderHour: number;
      timezone: string;
      streakSaver: boolean;
    }>,
  ) {
    if (!reminderSync) return;
    const tz =
      reminderSync.timezone && reminderSync.timezone !== "UTC"
        ? reminderSync.timezone
        : Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    void saveReminders({
      enabled: patch.enabled ?? reminderSync.enabled,
      reminderHour: patch.reminderHour ?? reminderSync.reminderHour,
      timezone: patch.timezone ?? tz,
      streakSaver: patch.streakSaver ?? reminderSync.streakSaver,
    });
  }

  function swapLanguages(nativeLanguage: "english" | "polish") {
    const learningLanguage = nativeLanguage === "english" ? "polish" : "english";
    void saveLanguages({ nativeLanguage, learningLanguage });
  }

  const options: Array<{ key: ThemePreference; label: string; icon: "system" | "dark" | "light" }> = [
    { key: "system", label: "System", icon: "system" },
    { key: "dark", label: "Dark", icon: "dark" },
    { key: "light", label: "Light", icon: "light" },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
      <View style={[styles.topBar, { borderBottomColor: colors.line }]}>
        <View style={{ width: 36 }} />
        <Text style={[styles.topTitle, { color: colors.ink }]}>Settings</Text>
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          style={[styles.iconButton, { borderColor: colors.line, backgroundColor: colors.surface }]}
        >
          <X color={colors.ink} size={18} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.sectionLabel, { color: colors.faint }]}>ACCOUNT</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <View style={styles.accountRow}>
            {home?.avatarUrl ? (
              <Image source={{ uri: home.avatarUrl }} style={styles.avatarImg} />
            ) : (
              <View style={[styles.avatarFallback, { backgroundColor: colors.raised, borderColor: colors.line }]}>
                <Text style={[styles.avatarInitials, { color: colors.cyan }]}>{initials}</Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.accountName, { color: colors.ink }]}>{displayName}</Text>
              {session?.email ? (
                <Text style={[styles.accountSub, { color: colors.muted }]}>{session.email}</Text>
              ) : null}
            </View>
          </View>
        </View>

        <Text style={[styles.sectionLabel, { color: colors.faint, marginTop: 22 }]}>STUDY LANGUAGES</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <View style={styles.themeRow}>
            {([
              { native: "polish", label: "PL → EN" },
              { native: "english", label: "EN → PL" },
            ] as const).map((pair) => {
              const active = home?.nativeLanguage === pair.native;
              return (
                <Pressable
                  key={pair.native}
                  onPress={() => swapLanguages(pair.native)}
                  style={[
                    styles.themeOption,
                    {
                      borderColor: active ? colors.cyan : colors.line,
                      backgroundColor: active ? colors.raised : colors.bg,
                    },
                  ]}
                >
                  <Text style={[styles.themeOptionText, { color: active ? colors.ink : colors.muted }]}>
                    {pair.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {studySettings ? (
          <>
            <Text style={[styles.sectionLabel, { color: colors.faint, marginTop: 22 }]}>STUDY & FSRS</Text>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              <Text style={[styles.fieldLabel, { color: colors.muted }]}>Cards per lesson</Text>
              <View style={styles.pillRow}>
                {LESSON_SIZES.map((size) => {
                  const active = studySettings.cardsPerLesson === size;
                  return (
                    <Pressable
                      key={size}
                      onPress={() => updateStudy({ cardsPerLesson: size })}
                      style={[
                        styles.choicePill,
                        {
                          borderColor: active ? colors.cyan : colors.line,
                          backgroundColor: active ? colors.raised : colors.bg,
                        },
                      ]}
                    >
                      <Text style={[styles.choiceText, { color: active ? colors.ink : colors.muted }]}>
                        {size}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.muted, marginTop: 14 }]}>
                New cards per lesson
              </Text>
              <View style={styles.pillRow}>
                {NEW_BUDGETS.map((count) => {
                  const active = studySettings.newCardsPerLesson === count;
                  return (
                    <Pressable
                      key={count}
                      onPress={() => updateStudy({ newCardsPerLesson: count })}
                      style={[
                        styles.choicePill,
                        {
                          borderColor: active ? colors.cyan : colors.line,
                          backgroundColor: active ? colors.raised : colors.bg,
                        },
                      ]}
                    >
                      <Text style={[styles.choiceText, { color: active ? colors.ink : colors.muted }]}>
                        {count}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.muted, marginTop: 14 }]}>
                Target retention (FSRS)
              </Text>
              <View style={styles.pillRow}>
                {RETENTIONS.map((item) => {
                  const active = Math.abs(studySettings.targetRetention - item.value) < 0.01;
                  return (
                    <Pressable
                      key={item.value}
                      onPress={() => updateStudy({ targetRetention: item.value })}
                      style={[
                        styles.choicePill,
                        {
                          borderColor: active ? colors.cyan : colors.line,
                          backgroundColor: active ? colors.raised : colors.bg,
                        },
                      ]}
                    >
                      <Text style={[styles.choiceText, { color: active ? colors.ink : colors.muted }]}>
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.muted, marginTop: 14 }]}>
                Default front side
              </Text>
              <View style={styles.pillRow}>
                {(["term", "definition"] as const).map((side) => {
                  const active = studySettings.defaultPromptSide === side;
                  return (
                    <Pressable
                      key={side}
                      onPress={() => updateStudy({ defaultPromptSide: side })}
                      style={[
                        styles.choicePill,
                        {
                          borderColor: active ? colors.cyan : colors.line,
                          backgroundColor: active ? colors.raised : colors.bg,
                        },
                      ]}
                    >
                      <Text style={[styles.choiceText, { color: active ? colors.ink : colors.muted }]}>
                        {side === "term" ? "Term" : "Definition"}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={[styles.switchRow, { borderTopColor: colors.line }]}>
                <Text style={[styles.switchLabel, { color: colors.ink }]}>Show interval previews</Text>
                <Switch
                  value={studySettings.showIntervalPreviews}
                  onValueChange={(v) => updateStudy({ showIntervalPreviews: v })}
                  trackColor={{ true: colors.cyan }}
                />
              </View>

              <View style={[styles.switchRow, { borderTopColor: colors.line }]}>
                <Text style={[styles.switchLabel, { color: colors.ink }]}>Re-test missed cards</Text>
                <Switch
                  value={studySettings.requeueAgain}
                  onValueChange={(v) => updateStudy({ requeueAgain: v })}
                  trackColor={{ true: colors.cyan }}
                />
              </View>
            </View>
          </>
        ) : null}

        {reminderSync ? (
          <>
            <Text style={[styles.sectionLabel, { color: colors.faint, marginTop: 22 }]}>REMINDERS</Text>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              <View style={styles.switchRowFirst}>
                <Text style={[styles.switchLabel, { color: colors.ink }]}>Daily study reminders</Text>
                <Switch
                  value={reminderSync.enabled}
                  onValueChange={(v) => updateReminders({ enabled: v })}
                  trackColor={{ true: colors.cyan }}
                />
              </View>

              <Text style={[styles.fieldLabel, { color: colors.muted, marginTop: 12 }]}>
                Reminder hour
              </Text>
              <View style={styles.pillRow}>
                {REMINDER_HOURS.map((hour) => {
                  const active = reminderSync.reminderHour === hour;
                  return (
                    <Pressable
                      key={hour}
                      onPress={() => updateReminders({ reminderHour: hour })}
                      style={[
                        styles.choicePill,
                        {
                          borderColor: active ? colors.cyan : colors.line,
                          backgroundColor: active ? colors.raised : colors.bg,
                        },
                      ]}
                    >
                      <Text style={[styles.choiceText, { color: active ? colors.ink : colors.muted }]}>
                        {`${String(hour).padStart(2, "0")}:00`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={[styles.switchRow, { borderTopColor: colors.line }]}>
                <Text style={[styles.switchLabel, { color: colors.ink }]}>Evening streak saver</Text>
                <Switch
                  value={reminderSync.streakSaver}
                  onValueChange={(v) => updateReminders({ streakSaver: v })}
                  trackColor={{ true: colors.cyan }}
                />
              </View>
            </View>
          </>
        ) : null}

        <Text style={[styles.sectionLabel, { color: colors.faint, marginTop: 22 }]}>APPEARANCE</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <View style={styles.themeRow}>
            {options.map((opt) => {
              const active = preference === opt.key;
              const Icon = opt.icon === "system" ? Monitor : opt.icon === "dark" ? Moon : Sun;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setPreference(opt.key)}
                  style={[
                    styles.themeOption,
                    {
                      borderColor: active ? colors.cyan : colors.line,
                      backgroundColor: active ? colors.raised : colors.bg,
                    },
                  ]}
                >
                  <Icon color={active ? colors.cyan : colors.muted} size={16} />
                  <Text
                    style={[
                      styles.themeOptionText,
                      { color: active ? colors.ink : colors.muted },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Text style={[styles.sectionLabel, { color: colors.faint, marginTop: 22 }]}>APP</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <View style={styles.infoRow}>
            <Text style={[styles.infoKey, { color: colors.muted }]}>Version</Text>
            <Text style={[styles.infoVal, { color: colors.ink }]}>{appVersion}</Text>
          </View>
          <View style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, marginTop: 12 }]}>
            <Text style={[styles.infoKey, { color: colors.muted }]}>Web server</Text>
            <Text style={[styles.infoVal, { color: colors.faint }]} numberOfLines={1}>
              {apiUrl.replace(/^https?:\/\//, "")}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={handleSignOut}
          style={({ pressed }) => [
            styles.signOutButton,
            {
              backgroundColor: colors.surface,
              borderColor: colors.line,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <LogOut color={colors.rose} size={16} />
          <Text style={[styles.signOutText, { color: colors.rose }]}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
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
  content: { padding: 20, paddingBottom: 40 },
  sectionLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 1, marginBottom: 8 },
  card: { borderRadius: 16, borderWidth: 1, padding: 16 },
  accountRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatarImg: { width: 44, height: 44, borderRadius: 22 },
  avatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: { fontSize: 16, fontWeight: "700" },
  accountName: { fontSize: 18, fontWeight: "700" },
  accountSub: { marginTop: 2, fontSize: 14 },
  fieldLabel: { fontSize: 12, fontWeight: "600", marginBottom: 8 },
  pillRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choicePill: {
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  choiceText: { fontSize: 13, fontWeight: "600" },
  switchRowFirst: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  switchRow: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  switchLabel: { fontSize: 14, fontWeight: "500" },
  themeRow: { flexDirection: "row", gap: 8 },
  themeOption: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  themeOptionText: { fontSize: 13, fontWeight: "600" },
  infoRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  infoKey: { fontSize: 14 },
  infoVal: { fontSize: 14, fontWeight: "500", flexShrink: 1, textAlign: "right" },
  signOutButton: {
    marginTop: 28,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  signOutText: { fontSize: 15, fontWeight: "600" },
});
