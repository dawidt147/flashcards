import { useRouter } from "expo-router";
import { useQuery } from "convex/react";
import Constants from "expo-constants";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LogOut, Monitor, Moon, Sun, X } from "lucide-react-native";
import { api } from "@convex/_generated/api";
import { useAuth } from "@/auth";
import { useThemePreference, type ThemePreference } from "@/theme";

export default function SettingsScreen() {
  const router = useRouter();
  const { session, apiUrl, signOut } = useAuth();
  const { preference, setPreference, colors } = useThemePreference();
  const home = useQuery(api.mobile.getHome);

  const appVersion = Constants.expoConfig?.version ?? "1.0.0";

  async function handleSignOut() {
    await signOut();
    router.replace("/login");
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
          <Text style={[styles.accountName, { color: colors.ink }]}>
            {home?.name || session?.userName || "Signed in"}
          </Text>
          {session?.email ? (
            <Text style={[styles.accountSub, { color: colors.muted }]}>{session.email}</Text>
          ) : null}
          {home?.languagePair ? (
            <View style={[styles.pill, { backgroundColor: colors.raised }]}>
              <Text style={[styles.pillText, { color: colors.cyan }]}>{home.languagePair}</Text>
            </View>
          ) : null}
        </View>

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
  accountName: { fontSize: 18, fontWeight: "700" },
  accountSub: { marginTop: 4, fontSize: 14 },
  pill: {
    marginTop: 10,
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillText: { fontSize: 12, fontWeight: "600" },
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
