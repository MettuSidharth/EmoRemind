import React, { useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, SafeAreaView,
  Platform, TouchableOpacity, Switch, TextInput,
} from "react-native";
import { User, Brain, Volume2, Globe, ChevronRight } from "lucide-react-native";
import { theme } from "../theme/colors";
import { loadSettings, saveSettings, type Settings, type Persona } from "../store/settingsStore";

const PERSONAS: { key: Persona; label: string; emoji: string; desc: string }[] = [
  { key: "friend", label: "The Gentle Friend", emoji: "🤝", desc: "Warm, empathetic, supportive — never judges you." },
  { key: "coach", label: "The Strict Coach", emoji: "💪", desc: "Direct, tough-love, pushes you hard to deliver results." },
  { key: "dad", label: "Parent-inspired (Dad)", emoji: "💬", desc: "Firm, caring encouragement; synthetic speech, not a cloned voice." },
  { key: "mom", label: "Parent-inspired (Mom)", emoji: "🌼", desc: "Warm, gentle encouragement; synthetic speech, not a cloned voice." },
  { key: "mentor", label: "The Sarcastic Mentor", emoji: "😏", desc: "Witty and sarcastic, but always rooting for you." },
];

const LANGUAGES: { key: Settings["language"]; label: string }[] = [
  { key: "auto", label: "Default voice (English)" },
  { key: "en", label: "English" },
  { key: "hi", label: "Hindi voice (speech only)" },
];

export default function SettingsScreen() {
  const [settings, setSettings] = useState<Settings>({
    persona: "friend",
    voiceOn: true,
    userName: "Siddharth",
    language: "auto",
  });
  const [nameInput, setNameInput] = useState("");
  const [error,setError]=useState("");

  useEffect(() => {
    loadSettings().then((s) => {
      setSettings(s);
      setNameInput(s.userName);
    }).catch(()=>setError("Could not load saved settings."));
  }, []);

  async function update(patch: Partial<Settings>) {
    try { const updated = await saveSettings(patch);setSettings(updated);setError(""); }
    catch { setError("Settings could not be saved. Please retry."); }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.header}>Settings</Text>
        <Text style={styles.subHeader}>Personalise your companion</Text>
        {!!error && <Text accessibilityRole="alert" style={{color:"#ef9a9a"}}>{error}</Text>}

        {/* Name */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>YOUR NAME</Text>
          <View style={styles.card}>
            <View style={styles.cardRow}>
              <User size={16} color={theme.colors.primary} />
              <TextInput
                style={styles.nameInput}
                value={nameInput}
                onChangeText={setNameInput}
                onBlur={() => update({ userName: nameInput.trim() || "Siddharth" })}
                placeholder="Your name"
                placeholderTextColor={theme.colors.mutedForeground}
              />
            </View>
          </View>
        </View>

        {/* AI Persona */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>COMPANION PERSONA</Text>
          <View style={styles.card}>
            {PERSONAS.map((p, i) => (
              <TouchableOpacity
                key={p.key}
                style={[
                  styles.personaRow,
                  i < PERSONAS.length - 1 && styles.rowBorder,
                  settings.persona === p.key && styles.personaActive,
                ]}
                onPress={() => update({ persona: p.key })}
              >
                <Text style={styles.personaEmoji}>{p.emoji}</Text>
                <View style={styles.personaInfo}>
                  <Text style={[styles.personaLabel, settings.persona === p.key && { color: theme.colors.primary }]}>
                    {p.label}
                  </Text>
                  <Text style={styles.personaDesc}>{p.desc}</Text>
                </View>
                {settings.persona === p.key && (
                  <View style={styles.checkDot} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Voice */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>VOICE READBACK</Text>
          <View style={styles.card}>
            <View style={styles.switchRow}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Volume2 size={16} color={theme.colors.primary} />
                <View>
                  <Text style={styles.switchLabel}>Speak companion messages</Text>
                  <Text style={styles.switchDesc}>Local synthetic speech reads messages aloud</Text>
                </View>
              </View>
              <Switch
                value={settings.voiceOn}
                onValueChange={(v) => update({ voiceOn: v })}
                thumbColor={settings.voiceOn ? theme.colors.primary : theme.colors.mutedForeground}
                trackColor={{ false: theme.colors.secondary, true: theme.colors.primary + "60" }}
              />
            </View>
          </View>
        </View>

        {/* Language */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>LANGUAGE</Text>
          <View style={styles.card}>
            {LANGUAGES.map((l, i) => (
              <TouchableOpacity
                key={l.key}
                style={[styles.langRow, i < LANGUAGES.length - 1 && styles.rowBorder]}
                onPress={() => update({ language: l.key })}
              >
                <Globe size={15} color={theme.colors.mutedForeground} />
                <Text style={[styles.langLabel, settings.language === l.key && { color: theme.colors.primary, fontWeight: "700" }]}>
                  {l.label}
                </Text>
                {settings.language === l.key && <View style={styles.checkDot} />}
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={{ height: 80 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.colors.background },
  container: { padding: 20, paddingTop: Platform.OS === "android" ? 44 : 20 },
  header: { color: theme.colors.foreground, fontSize: 28, fontWeight: "700", marginBottom: 4 },
  subHeader: { color: theme.colors.mutedForeground, fontSize: 14, marginBottom: 24 },

  section: { marginBottom: 24 },
  sectionTitle: { color: theme.colors.mutedForeground, fontSize: 11, fontWeight: "700", letterSpacing: 1.2, marginBottom: 10 },

  card: {
    backgroundColor: theme.colors.card,
    borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border,
    overflow: "hidden",
  },
  cardRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: theme.colors.border },

  nameInput: { flex: 1, color: theme.colors.foreground, fontSize: 16, fontWeight: "500" },

  personaRow: {
    flexDirection: "row", alignItems: "center", padding: 16, gap: 12,
  },
  personaActive: { backgroundColor: theme.colors.primary + "10" },
  personaEmoji: { fontSize: 22 },
  personaInfo: { flex: 1 },
  personaLabel: { color: theme.colors.foreground, fontSize: 15, fontWeight: "600", marginBottom: 2 },
  personaDesc: { color: theme.colors.mutedForeground, fontSize: 12, lineHeight: 17 },
  checkDot: {
    width: 10, height: 10, borderRadius: 5,
    backgroundColor: theme.colors.primary,
  },

  switchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 16 },
  switchLabel: { color: theme.colors.foreground, fontSize: 15, fontWeight: "600" },
  switchDesc: { color: theme.colors.mutedForeground, fontSize: 12, marginTop: 2 },

  langRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  langLabel: { flex: 1, color: theme.colors.foreground, fontSize: 15 },
});
