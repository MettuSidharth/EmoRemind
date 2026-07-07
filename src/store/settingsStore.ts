import AsyncStorage from "@react-native-async-storage/async-storage";

export type Persona = "friend" | "coach" | "mentor";

export type Settings = {
  persona: Persona;
  voiceOn: boolean;
  userName: string;
  language: "en" | "hi" | "auto";
};

const SETTINGS_KEY = "emoremind_settings_v1";

const DEFAULT_SETTINGS: Settings = {
  persona: "friend",
  voiceOn: true,
  userName: "Siddharth",
  language: "auto",
};

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: Partial<Settings>): Promise<Settings> {
  try {
    const current = await loadSettings();
    const updated = { ...current, ...settings };
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return DEFAULT_SETTINGS;
  }
}
