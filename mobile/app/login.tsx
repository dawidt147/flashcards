import { useState } from "react";
import { Redirect, useRouter } from "expo-router";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useAuth } from "@/auth";
import { useThemeColors } from "@/theme";

function GoogleMark() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <Path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <Path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
      />
      <Path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </Svg>
  );
}

export default function LoginScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const { session, isLoading, apiUrl, signIn, signInWithGoogle } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [serverUrl, setServerUrl] = useState(apiUrl);
  const [showServer, setShowServer] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [googlePending, setGooglePending] = useState(false);

  if (!isLoading && session) {
    return <Redirect href="/(tabs)" />;
  }

  async function onGooglePress() {
    setGooglePending(true);
    setError(null);
    const result = await signInWithGoogle();
    setGooglePending(false);

    if (!result.ok) {
      if (result.error !== "Google sign-in was cancelled.") {
        setError(result.error);
      }
      return;
    }

    router.replace("/(tabs)");
  }

  async function onSubmit() {
    setPending(true);
    setError(null);
    const result = await signIn(email, password, serverUrl);
    setPending(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    router.replace("/(tabs)");
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.container}
      >
        <View style={styles.header}>
          <Text style={[styles.eyebrow, { color: colors.faint }]}>KERNEL · KNOWLEDGE LAB</Text>
          <Text style={[styles.title, { color: colors.ink }]}>Sign in</Text>
          <Text style={[styles.subtitle, { color: colors.muted }]}>
            Study your due queue and sets on iPhone.
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Pressable
            onPress={onGooglePress}
            disabled={googlePending || pending}
            style={({ pressed }) => [
              styles.googleButton,
              {
                backgroundColor: colors.bg,
                borderColor: colors.line,
                opacity: googlePending || pending ? 0.55 : pressed ? 0.85 : 1,
              },
            ]}
          >
            {googlePending ? (
              <ActivityIndicator color={colors.ink} />
            ) : (
              <>
                <GoogleMark />
                <Text style={[styles.googleButtonText, { color: colors.ink }]}>
                  Continue with Google
                </Text>
              </>
            )}
          </Pressable>

          <View style={styles.dividerRow}>
            <View style={[styles.dividerLine, { backgroundColor: colors.line }]} />
            <Text style={[styles.dividerText, { color: colors.faint }]}>or</Text>
            <View style={[styles.dividerLine, { backgroundColor: colors.line }]} />
          </View>

          <Text style={[styles.label, { color: colors.muted }]}>Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            style={[
              styles.input,
              { backgroundColor: colors.bg, borderColor: colors.line, color: colors.ink },
            ]}
          />

          <Text style={[styles.label, { color: colors.muted, marginTop: 14 }]}>Password</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            placeholderTextColor={colors.faint}
            secureTextEntry
            autoCapitalize="none"
            style={[
              styles.input,
              { backgroundColor: colors.bg, borderColor: colors.line, color: colors.ink },
            ]}
          />

          <Pressable onPress={() => setShowServer((v) => !v)} style={styles.serverToggle}>
            <Text style={[styles.serverToggleText, { color: colors.faint }]}>
              {showServer ? "Hide server URL" : "Change login server URL"}
            </Text>
          </Pressable>

          {showServer ? (
            <View style={{ marginTop: 6 }}>
              <Text style={[styles.label, { color: colors.muted }]}>Next.js API URL</Text>
              <TextInput
                value={serverUrl}
                onChangeText={setServerUrl}
                placeholder="http://192.168.1.x:3000"
                placeholderTextColor={colors.faint}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={[
                  styles.input,
                  { backgroundColor: colors.bg, borderColor: colors.line, color: colors.ink },
                ]}
              />
            </View>
          ) : null}

          {error ? <Text style={[styles.error, { color: colors.rose }]}>{error}</Text> : null}

          <Pressable
            onPress={onSubmit}
            disabled={pending || googlePending || !email.trim() || password.length < 6}
            style={({ pressed }) => [
              styles.button,
              {
                backgroundColor: colors.cyan,
                opacity:
                  pending || googlePending || !email.trim() || password.length < 6
                    ? 0.5
                    : pressed
                      ? 0.85
                      : 1,
              },
            ]}
          >
            {pending ? (
              <ActivityIndicator color={colors.onaccent} />
            ) : (
              <Text style={[styles.buttonText, { color: colors.onaccent }]}>Log in</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { flex: 1, justifyContent: "center", paddingHorizontal: 20 },
  header: { marginBottom: 24 },
  eyebrow: { fontSize: 11, fontWeight: "600", letterSpacing: 1.2 },
  title: { marginTop: 8, fontSize: 32, fontWeight: "700", letterSpacing: -0.6 },
  subtitle: { marginTop: 6, fontSize: 15 },
  card: { borderRadius: 16, borderWidth: 1, padding: 20 },
  googleButton: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  googleButtonText: { fontSize: 15, fontWeight: "600" },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginVertical: 16,
  },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 12, textTransform: "uppercase", letterSpacing: 0.8 },
  label: { fontSize: 13, fontWeight: "500", marginBottom: 6 },
  input: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  serverToggle: { marginTop: 12, alignSelf: "flex-start" },
  serverToggleText: { fontSize: 12 },
  error: { marginTop: 12, fontSize: 13 },
  button: {
    marginTop: 18,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 16, fontWeight: "600" },
});
