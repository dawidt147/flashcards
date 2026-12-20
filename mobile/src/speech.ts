import * as Speech from "expo-speech";

export function speakText(text: string, language?: "english" | "polish") {
  if (!text.trim()) {
    return;
  }

  Speech.stop();
  Speech.speak(text, {
    language: language === "polish" ? "pl-PL" : "en-GB",
    rate: 0.95,
  });
}
