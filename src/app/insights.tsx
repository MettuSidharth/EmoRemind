import React, { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  View, Text, StyleSheet, ScrollView, SafeAreaView,
  Platform, TouchableOpacity,
} from "react-native";
import { BarChart2, Flame, Target, TrendingUp, Award } from "lucide-react-native";
import { theme } from "../theme/colors";
import { loadTasks, loadEmotionLogs, type Task, type EmotionLog } from "../store/taskStore";

const categoryColors: Record<string, string> = {
  Fitness: "#F59E0B",
  Study: "#3B82F6",
  Work: "#8B5CF6",
  Family: "#EC4899",
  Personal: "#10B981",
  Health: "#EF4444",
};

const MOODS = ["😄 Energetic", "😐 Neutral", "😓 Tired", "😰 Stressed", "😌 Calm"];

function StatCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string | number; color: string }) {
  return (
    <View style={[styles.statCard, { borderColor: color + "40" }]}>
      <View style={[styles.statIcon, { backgroundColor: color + "20" }]}>{icon}</View>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export default function InsightsScreen() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [logs, setLogs] = useState<EmotionLog[]>([]);

  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useFocusEffect(useCallback(() => {
    let active = true;
    setState("loading");
    Promise.all([loadTasks(), loadEmotionLogs()]).then(([savedTasks, savedLogs]) => {
      if (!active) return;
      setTasks(savedTasks);
      setLogs(savedLogs);
      setState("ready");
    }).catch(() => {
      if (active) setState("error");
    });
    return () => { active = false; };
  }, []));

  if (state !== "ready") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.container}>
          <Text style={styles.subHeader}>
            {state === "loading" ? "Loading insights…" : "Couldn't load insights. Return to this tab to retry."}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const done = tasks.filter((t) => t.status === "done");
  const skipped = tasks.filter((t) => t.status === "skipped");
  const total = tasks.length;
  const streak = done.length; // simplified: each done = 1 streak point
  const completionRate = total > 0 ? Math.round((done.length / total) * 100) : 0;

  // Category breakdown
  const catMap: Record<string, number> = {};
  done.forEach((t) => {
    catMap[t.category] = (catMap[t.category] ?? 0) + 1;
  });
  const catEntries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(...Object.values(catMap), 1);

  // Mood breakdown
  const moodMap: Record<string, number> = {};
  logs.forEach((l) => {
    moodMap[l.emotion] = (moodMap[l.emotion] ?? 0) + 1;
  });
  const topMood = Object.entries(moodMap).sort((a, b) => b[1] - a[1])[0];

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.header}>Your Insights</Text>
        <Text style={styles.subHeader}>Here's how you've been doing 📊</Text>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
          <StatCard
            icon={<Flame size={18} color={theme.colors.primary} />}
            label="Streak"
            value={`${streak} 🔥`}
            color={theme.colors.primary}
          />
          <StatCard
            icon={<Target size={18} color={theme.colors.success} />}
            label="Done"
            value={done.length}
            color={theme.colors.success}
          />
          <StatCard
            icon={<TrendingUp size={18} color="#3B82F6" />}
            label="Rate"
            value={`${completionRate}%`}
            color="#3B82F6"
          />
          <StatCard
            icon={<Award size={18} color="#8B5CF6" />}
            label="Skipped"
            value={skipped.length}
            color="#8B5CF6"
          />
        </View>

        {/* Category Breakdown */}
        {catEntries.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>CATEGORY BREAKDOWN</Text>
            <View style={styles.chartCard}>
              {catEntries.map(([cat, count]) => (
                <View key={cat} style={styles.barRow}>
                  <Text style={styles.barLabel}>{cat}</Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${(count / maxCat) * 100}%` as any,
                          backgroundColor: categoryColors[cat] ?? theme.colors.primary,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.barCount, { color: categoryColors[cat] ?? theme.colors.primary }]}>
                    {count}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Mood Log */}
        {logs.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>MOOD LOG</Text>
            <View style={styles.chartCard}>
              {topMood && (
                <Text style={styles.moodInsight}>
                  🧠 You're most productive when feeling <Text style={{ color: theme.colors.primary, fontWeight: "700" }}>{topMood[0]}</Text>
                </Text>
              )}
              <View style={styles.moodGrid}>
                {Object.entries(moodMap).map(([mood, count]) => (
                  <View key={mood} style={styles.moodChip}>
                    <Text style={styles.moodEmoji}>{mood}</Text>
                    <Text style={styles.moodCount}>{count}x</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}

        {/* Empty State */}
        {total === 0 && (
          <View style={styles.emptyState}>
            <BarChart2 size={40} color={theme.colors.mutedForeground} />
            <Text style={styles.emptyTitle}>No data yet</Text>
            <Text style={styles.emptyText}>Add and complete tasks on the Today tab to see insights here.</Text>
          </View>
        )}

        <View style={{ height: 80 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.colors.background },
  container: {
    padding: 20,
    paddingTop: Platform.OS === "android" ? 44 : 20,
  },
  header: { color: theme.colors.foreground, fontSize: 28, fontWeight: "700", marginBottom: 4 },
  subHeader: { color: theme.colors.mutedForeground, fontSize: 14, marginBottom: 24 },

  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 28 },
  statCard: {
    flex: 1, minWidth: "44%",
    backgroundColor: theme.colors.card,
    borderRadius: 16, padding: 16,
    borderWidth: 1, alignItems: "center", gap: 6,
  },
  statIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  statValue: { fontSize: 22, fontWeight: "800" },
  statLabel: { color: theme.colors.mutedForeground, fontSize: 12 },

  section: { marginBottom: 24 },
  sectionTitle: {
    color: theme.colors.mutedForeground, fontSize: 11,
    fontWeight: "700", letterSpacing: 1.2, marginBottom: 12,
  },
  chartCard: {
    backgroundColor: theme.colors.card,
    borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: theme.colors.border,
    gap: 14,
  },
  barRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  barLabel: { color: theme.colors.foreground, fontSize: 13, width: 70 },
  barTrack: { flex: 1, height: 8, backgroundColor: theme.colors.secondary, borderRadius: 4, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4 },
  barCount: { fontSize: 13, fontWeight: "700", width: 20, textAlign: "right" },

  moodInsight: { color: theme.colors.mutedForeground, fontSize: 14, lineHeight: 20, marginBottom: 4 },
  moodGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  moodChip: {
    backgroundColor: theme.colors.background,
    borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6,
    borderWidth: 1, borderColor: theme.colors.border,
    flexDirection: "row", gap: 6, alignItems: "center",
  },
  moodEmoji: { color: theme.colors.foreground, fontSize: 13 },
  moodCount: { color: theme.colors.primary, fontSize: 12, fontWeight: "700" },

  emptyState: { alignItems: "center", paddingVertical: 60, gap: 12 },
  emptyTitle: { color: theme.colors.foreground, fontSize: 18, fontWeight: "700" },
  emptyText: { color: theme.colors.mutedForeground, fontSize: 14, textAlign: "center", maxWidth: 260, lineHeight: 20 },
});
