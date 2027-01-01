import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "@/auth";
import { LocaleProvider } from "@/i18n";
import { ThemeProvider, useThemePreference } from "@/theme";

function AppStack() {
  const { colors, resolved } = useThemePreference();

  return (
    <>
      <StatusBar style={resolved === "light" ? "dark" : "light"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="login" />
        <Stack.Screen name="note" />
        <Stack.Screen name="set" />
        <Stack.Screen
          name="editor"
          options={{
            presentation: "modal",
          }}
        />
        <Stack.Screen
          name="note-editor"
          options={{
            presentation: "modal",
          }}
        />
        <Stack.Screen
          name="settings"
          options={{
            presentation: "modal",
          }}
        />
        <Stack.Screen
          name="session"
          options={{
            presentation: "fullScreenModal",
            animation: "slide_from_bottom",
          }}
        />
        <Stack.Screen
          name="practice"
          options={{
            presentation: "fullScreenModal",
            animation: "slide_from_bottom",
          }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LocaleProvider>
          <AuthProvider>
            <AppStack />
          </AuthProvider>
        </LocaleProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
