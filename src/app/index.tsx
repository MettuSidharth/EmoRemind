import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  SafeAreaView, Platform, Modal, TextInput, ActivityIndicator,
  Animated, AppState,
} from "react-native";
import {
  Sparkles, Mic, Check, X, Clock, RefreshCw,
  Volume2, VolumeX, Plus, Trash2,
} from "lucide-react-native";
import { theme } from "../theme/colors";
import {
  generateAIMessage, generateExcuseResponse,
  generateCompletionCelebration,
} from "../services/aiService";
import {
  loadTasks, addTask, updateTaskStatus, deleteTask, logEmotion, snoozeTask, reconcile, claimForegroundAlert,
  type Task,
} from "../store/taskStore";
import { loadSettings, saveSettings, type Settings } from "../store/settingsStore";
import * as Speech from "expo-speech";
import { useFocusEffect } from "expo-router";
import { createSpeechController } from "../core/speechController";
import { nextUnclaimedReminder } from "../core/reminderCore";

const CATEGORIES = ["Fitness", "Study", "Work", "Family", "Personal", "Health"];

const categoryColors: Record<string, string> = {
  Fitness: "#F59E0B",
  Study: "#3B82F6",
  Work: "#8B5CF6",
  Family: "#EC4899",
  Personal: "#10B981",
  Health: "#EF4444",
};

const MOODS = [
  { key: "😄 Energetic", emoji: "😄" },
  { key: "😐 Neutral", emoji: "😐" },
  { key: "😓 Tired", emoji: "😓" },
  { key: "😰 Stressed", emoji: "😰" },
  { key: "😌 Calm", emoji: "😌" },
];

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good Morning ☀️";
  if (h < 17) return "Good Afternoon 🚀";
  if (h < 21) return "Good Evening 👋";
  return "Good Night 🌙";
}

function personaContext(persona: string) {
  if (persona === "coach") return "Be direct, motivating, tough-love style. No fluff.";
  if (persona === "mentor") return "Be witty and slightly sarcastic, but clearly rooting for the user.";
  return "Be warm, empathetic and encouraging like a close friend.";
}

export default function HomeScreen() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [message, setMessage] = useState("");
  const [loadingMsg, setLoadingMsg] = useState(true);
  const [voiceOn, setVoiceOn] = useState(true);
  const [errorText,setErrorText]=useState("");
  const [busy,setBusy]=useState(false);
  const [dueReminder,setDueReminder]=useState<Task|null>(null);
  const taskRef=useRef<Task[]>([]);
  taskRef.current=tasks;
  const dueReminderRef=useRef<Task|null>(null);
  const claimInFlight=useRef(false);
  const showDue=(task:Task)=>{dueReminderRef.current=task;setDueReminder(task);};
  const clearDue=(id?:string)=>{
    if(id&&dueReminderRef.current?.id!==id)return;
    dueReminderRef.current=null;setDueReminder(null);
  };
  const settingsRef=useRef<Settings|null>(null);
  const controller=useRef(createSpeechController({stop:()=>Speech.stop(),speak:(text,opts)=>Speech.speak(text,opts)})).current;
  const toastTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const voiceOptions=()=>{ const s=settingsRef.current;return {language:s?.language==="hi"?"hi-IN":"en-IN",pitch:s?.persona==="mom"?1.12:s?.persona==="dad"?.88:1,rate:s?.persona==="coach"?1.03:.9}; };
  const showError=(e:unknown)=>setErrorText(e instanceof Error?e.message:"Could not save reminder. Please retry.");

  // Add task modal
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newTime, setNewTime] = useState("");
  const [newCategory, setNewCategory] = useState("Personal");

  // Skip / excuse modal
  const [showExcuseModal, setShowExcuseModal] = useState(false);
  const [excuseTask, setExcuseTask] = useState<Task | null>(null);
  const [excuseText, setExcuseText] = useState("");
  const [loadingExcuse, setLoadingExcuse] = useState(false);

  // Mood pick after completion
  const [showMoodPick, setShowMoodPick] = useState(false);
  const [completedTask, setCompletedTask] = useState<Task | null>(null);

  // Celebration toast
  const [celebration, setCelebration] = useState("");
  const [showCelebration, setShowCelebration] = useState(false);

  // Orb pulse animation
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const startPulse = () => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.18, duration: 700, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    ).start();
  };
  const stopPulse = () => {
    pulseAnim.stopAnimation();
    Animated.timing(pulseAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
  };

  const speak = useCallback((text:string,token=controller.token())=>{
    void controller.speak(text,token,voiceOptions()).catch(()=>{});
  },[controller]);

  const refreshMessage=useCallback(async(situation?:string,persona?:Settings["persona"])=>{
    const token=controller.token();
    setLoadingMsg(true);startPulse();
    try{
      const s=await loadSettings();
      if(!controller.isCurrent(token))return;
      settingsRef.current=s;
      const msg=await generateAIMessage({situation:situation??"Welcome back",persona:persona??s.persona,userName:s.userName});
      if(!controller.isCurrent(token))return;
      setMessage(msg);speak(msg,token);
    }catch(e){if(controller.isCurrent(token))showError(e);}
    finally{if(controller.isCurrent(token)){stopPulse();setLoadingMsg(false);}}
  },[controller,speak]);

  useFocusEffect(useCallback(()=>{
    let alive=true;
    controller.activate();
    const deactivate=()=>{controller.deactivate();stopPulse();if(alive)setLoadingMsg(false);};
    const subscription=AppState.addEventListener("change",state=>{
      if(state==="active"){controller.activate();void reconcile().then(t=>{if(alive)setTasks(t)}).catch(e=>{if(alive)showError(e)});}
      else deactivate();
    });
    function visibility(){
      if(typeof document!=="undefined"&&document.visibilityState==="hidden")deactivate();
      else if(alive)controller.activate();
    }
    if(Platform.OS==="web"&&typeof window!=="undefined"){
      window.addEventListener("pagehide",deactivate);document.addEventListener("visibilitychange",visibility);
    }
    (async()=>{
      try{
        const [saved,s]=await Promise.all([reconcile(),loadSettings()]);
        if(!alive)return;
        setTasks(saved);setSettings(s);settingsRef.current=s;setVoiceOn(s.voiceOn);controller.setEnabled(s.voiceOn);
        void refreshMessage();
      }catch(e){if(alive){showError(e);setLoadingMsg(false);try{setTasks(await loadTasks());}catch{}}}
    })();
    // Web alarms are foreground-only. Native OS alerts use the notification adapter.
    const timer=setInterval(()=>{
      if(!alive||Platform.OS!=="web"||(typeof document!=="undefined"&&document.visibilityState==="hidden"))return;
      const due=nextUnclaimedReminder(taskRef.current,Date.now(),!!dueReminderRef.current,claimInFlight.current);
      if(due&&due.dueAt){
        const dueAt=due.dueAt;
        claimInFlight.current=true;
        void claimForegroundAlert(due.id,dueAt).then(claimed=>{
          if(!alive||!claimed)return;
          setTasks(prev=>prev.map(t=>t.id===claimed.id&&t.dueAt===dueAt?claimed:t));
          // Hold the banner until dismissed rather than overwriting it with
          // the next due task. Hidden pages retain the card but don't speak.
          showDue(claimed);
          if(typeof document==="undefined"||document.visibilityState!=="hidden")speak("Reminder: "+claimed.title);
        }).catch(e=>{if(alive)showError(e);}).finally(()=>{claimInFlight.current=false;});
      }
    },1000);
    return ()=>{
      alive=false;clearInterval(timer);deactivate();subscription.remove();
      if(toastTimer.current)clearTimeout(toastTimer.current);
      if(Platform.OS==="web"&&typeof window!=="undefined"){
        window.removeEventListener("pagehide",deactivate);document.removeEventListener("visibilitychange",visibility);
      }
    };
  },[controller,refreshMessage,speak]));

  async function handleAddTask(){
    if(!newTitle.trim()||busy)return;
    setBusy(true);setErrorText("");
    try{
      const task=await addTask({title:newTitle.trim(),category:newCategory,time:newTime.trim()||"—"});
      setTasks(prev=>[...prev,task]);
      setNewTitle("");setNewTime("");setNewCategory("Personal");setShowAdd(false);
      if(task.scheduleStatus==="failed"||task.scheduleStatus==="pending")setErrorText("Task saved, but the alert is not confirmed. Reopen or retry scheduling.");
      if(task.scheduleStatus==="denied")setErrorText("Task saved. Notification permission is denied.");
      void refreshMessage("Task added");
    }catch(e){showError(e);}finally{setBusy(false);}
  }
  async function handleDone(task:Task){
    try{
      controller.stop();
      const saved=await updateTaskStatus(task.id,"done");clearDue(task.id);
      setTasks(prev=>prev.map(t=>t.id===saved.id?saved:t));setCompletedTask(saved);setShowMoodPick(true);
      setErrorText("");
    }catch(e){showError(e);}
  }
  async function submitMood(mood:string){
    if(!completedTask)return;
    const token=controller.token();
    try{
      await logEmotion({taskId:completedTask.id,emotion:mood,note:"",timestamp:new Date().toISOString()});
      setShowMoodPick(false);
      const msg=await generateCompletionCelebration(completedTask.title,completedTask.category);
      if(!controller.isCurrent(token))return;
      setCelebration(msg);setShowCelebration(true);speak(msg,token);
      if(toastTimer.current)clearTimeout(toastTimer.current);
      toastTimer.current=setTimeout(()=>setShowCelebration(false),4000);
      setCompletedTask(null);setErrorText("");
    }catch(e){showError(e);}
  }
  async function handleSkip(task:Task){setExcuseTask(task);setExcuseText("");setShowExcuseModal(true);}
  async function submitExcuse(){
    if(!excuseTask||loadingExcuse)return;
    setLoadingExcuse(true);const token=controller.token();
    try{
      const saved=await updateTaskStatus(excuseTask.id,"skipped");
      setTasks(prev=>prev.map(t=>t.id===saved.id?saved:t));setShowExcuseModal(false);clearDue(excuseTask.id);
      const response=await generateExcuseResponse(excuseText||"Not right now.",excuseTask.title,excuseTask.category);
      if(controller.isCurrent(token)){setMessage(response);speak(response,token);}
      setErrorText("");
    }catch(e){showError(e);}finally{setLoadingExcuse(false);}
  }
  async function handleSnooze(task:Task){
    try{
      controller.stop();
      const saved=await snoozeTask(task.id);clearDue(task.id);
      setTasks(prev=>prev.map(t=>t.id===saved.id?saved:t));
      setErrorText(saved.scheduleStatus==="failed"||saved.scheduleStatus==="pending"?"Snoozed, but notification is not confirmed.":saved.scheduleStatus==="denied"?"Snoozed. Notification permission denied.":"");
    }catch(e){showError(e);}
  }
  async function handleDelete(task:Task){
    try{controller.stop();await deleteTask(task.id);clearDue(task.id);setTasks(prev=>prev.filter(t=>t.id!==task.id));setErrorText("");}catch(e){showError(e);}
  }

  const pendingTasks = tasks.filter((t) => t.status === "pending" || t.status === "snoozed");
  const doneTasks = tasks.filter((t) => t.status === "done");
  const skippedTasks = tasks.filter((t) => t.status === "skipped");
  const completionPct = tasks.length > 0 ? Math.round((doneTasks.length / tasks.length) * 100) : 0;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        {!!errorText && <Text accessibilityRole="alert" style={{color:"#ef9a9a",marginBottom:12}}>{errorText}</Text>}
        {dueReminder && <View style={{padding:14,borderWidth:1,borderColor:theme.colors.primary,borderRadius:12,marginBottom:12}}><Text style={{color:theme.colors.foreground,fontWeight:"700"}}>Reminder due: {dueReminder.title}</Text><TouchableOpacity accessibilityRole="button" onPress={()=>{controller.stop();clearDue();}}><Text style={{color:theme.colors.primary,marginTop:8}}>Dismiss &amp; stop voice</Text></TouchableOpacity></View>}


        {/* AI Companion Bubble */}
        <View style={styles.companionSection}>
          <View style={styles.companionRow}>
            <Animated.View style={[styles.companionOrb, { transform: [{ scale: pulseAnim }] }]}>
              <Sparkles size={18} color={theme.colors.primaryForeground} />
            </Animated.View>
            <View style={styles.bubbleWrap}>
              <View style={styles.bubbleHeader}>
                <Text style={styles.bubbleName}>EmoRemind · offline</Text>
                <View style={styles.bubbleActions}>
                  <TouchableOpacity style={styles.iconBtn} onPress={async () => {
                    const next = !voiceOn;
                    controller.setEnabled(next);setVoiceOn(next);if(!next){stopPulse();setLoadingMsg(false);}
                    try{const s=await saveSettings({voiceOn:next});settingsRef.current=s;setSettings(s);}
                    catch(e){controller.setEnabled(voiceOn);setVoiceOn(voiceOn);showError(e);}
                  }}>
                    {voiceOn
                      ? <Volume2 size={13} color={theme.colors.primary} />
                      : <VolumeX size={13} color={theme.colors.mutedForeground} />}
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityLabel="Stop speaking" style={styles.iconBtn} onPress={()=>{controller.stop();stopPulse();setLoadingMsg(false);}}><X size={13} color={theme.colors.mutedForeground}/></TouchableOpacity>
                  <TouchableOpacity style={styles.iconBtn} onPress={() => refreshMessage()} disabled={loadingMsg}>
                    <RefreshCw size={13} color={loadingMsg ? theme.colors.primary : theme.colors.mutedForeground} />
                  </TouchableOpacity>
                </View>
              </View>
              <View style={styles.chatBubble}>
                {loadingMsg
                  ? <View style={styles.loadingRow}>
                      <ActivityIndicator size="small" color={theme.colors.primary} />
                      <Text style={styles.loadingText}>Thinking…</Text>
                    </View>
                  : <Text style={styles.chatText}>{message}</Text>
                }
              </View>
            </View>
          </View>
        </View>

        {/* Progress */}
        <View style={styles.progressCard}>
          <View style={styles.progressTop}>
            <Text style={styles.progressLabel}>Task progress</Text>
            <Text style={styles.progressPct}>{completionPct}%</Text>
          </View>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${completionPct}%` as any }]} />
          </View>
          <Text style={styles.progressSub}>{doneTasks.length}/{tasks.length} tasks completed · {skippedTasks.length} skipped</Text>
        </View>

        <Text style={styles.greeting}>{getGreeting()}</Text>

        {/* Pending Tasks */}
        <View style={styles.tasksSection}>
          <Text style={styles.sectionTitle}>PENDING TASKS</Text>
          {pendingTasks.length === 0 && (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>No pending tasks — tap + to add one 👇</Text>
            </View>
          )}
          <View style={styles.tasksList}>
            {pendingTasks.map((task) => (
              <View key={task.id} style={styles.taskCard}>
                <View style={[styles.taskAccent, { backgroundColor: categoryColors[task.category] ?? theme.colors.primary }]} />
                <View style={styles.taskInfo}>
                  <Text style={styles.taskTitle}>{task.title}</Text>
                  <View style={styles.taskMeta}>
                    <View style={[styles.badge, { borderColor: categoryColors[task.category] ?? theme.colors.primary }]}>
                      <Text style={[styles.badgeText, { color: categoryColors[task.category] ?? theme.colors.primary }]}>{task.category}</Text>
                    </View>
                    {task.time !== "—" && <Text style={styles.taskTime}>🕒 {task.time}</Text>}
                    {task.status === "snoozed" && <Text style={styles.snoozedTag}>snoozed · 10 min</Text>}
                    {task.dueAt && <Text style={styles.taskTime}>{task.scheduleStatus==="scheduled"?"Scheduled on device":task.scheduleStatus==="foreground-only"?"In-app alert only":task.scheduleStatus==="expired"?"Due":task.scheduleStatus==="denied"?"Permission denied":"Alert unconfirmed"}</Text>}
                  </View>
                </View>
                <View style={styles.taskActions}>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={"Snooze "+task.title} style={styles.actionBtn} onPress={() => handleSnooze(task)}>
                    <Clock size={15} color={theme.colors.mutedForeground} />
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={"Skip "+task.title} style={styles.actionBtn} onPress={() => handleSkip(task)}>
                    <X size={15} color={theme.colors.mutedForeground} />
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={"Complete "+task.title} style={[styles.actionBtn, styles.doneBtn]} onPress={() => handleDone(task)}>
                    <Check size={15} color={theme.colors.background} />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Done Tasks */}
        {doneTasks.length > 0 && (
          <View style={styles.tasksSection}>
            <Text style={styles.sectionTitle}>COMPLETED ✅</Text>
            <View style={styles.tasksList}>
              {doneTasks.map((task) => (
                <View key={task.id} style={[styles.taskCard, styles.doneCard]}>
                  <View style={[styles.taskAccent, { backgroundColor: theme.colors.success }]} />
                  <View style={styles.taskInfo}>
                    <Text style={[styles.taskTitle, styles.doneTitle]}>{task.title}</Text>
                    <View style={styles.taskMeta}>
                      <View style={[styles.badge, { borderColor: theme.colors.success }]}>
                        <Text style={[styles.badgeText, { color: theme.colors.success }]}>{task.category}</Text>
                      </View>
                    </View>
                  </View>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={"Delete "+task.title} style={styles.actionBtn} onPress={() => handleDelete(task)}>
                    <Trash2 size={14} color={theme.colors.mutedForeground} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>
        )}

        {skippedTasks.length > 0 && (
          <View style={styles.tasksSection}>
            <Text style={styles.sectionTitle}>SKIPPED TASKS</Text>
            <View style={styles.tasksList}>{skippedTasks.map(task=>(
              <View key={task.id} style={styles.taskCard}>
                <View style={[styles.taskAccent,{backgroundColor:theme.colors.mutedForeground}]} />
                <View style={styles.taskInfo}><Text style={styles.taskTitle}>{task.title}</Text><Text style={styles.taskTime}>{task.category} · skipped</Text></View>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={"Delete skipped task "+task.title} style={styles.actionBtn} onPress={()=>handleDelete(task)}><Trash2 size={14} color={theme.colors.mutedForeground}/></TouchableOpacity>
              </View>
            ))}</View>
          </View>
        )}
        <View style={{ height: 100 }} />
      </ScrollView>

      {/* FAB */}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Add task" style={styles.fab} onPress={() => setShowAdd(true)}>
        <Plus size={24} color={theme.colors.background} />
      </TouchableOpacity>

      {/* Add Task Modal */}
      <Modal visible={showAdd} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>New Task</Text>
            <TextInput style={styles.input} placeholder="What do you need to do?" placeholderTextColor={theme.colors.mutedForeground} value={newTitle} onChangeText={setNewTitle} autoFocus />
            <TextInput style={styles.input} placeholder="Time (24h, e.g. 07:30) — optional" placeholderTextColor={theme.colors.mutedForeground} value={newTime} onChangeText={setNewTime} />
            <Text style={styles.inputLabel}>Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {CATEGORIES.map((cat) => (
                  <TouchableOpacity key={cat} style={[styles.catChip, newCategory === cat && { backgroundColor: categoryColors[cat] ?? theme.colors.primary, borderColor: "transparent" }]} onPress={() => setNewCategory(cat)}>
                    <Text style={[styles.catChipText, newCategory === cat && { color: theme.colors.background }]}>{cat}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleAddTask} disabled={busy}><Text style={styles.primaryBtnText}>{busy?"Saving…":"Save Task"}</Text></TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAdd(false)}><Text style={styles.cancelBtnText}>Cancel</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Excuse Modal */}
      <Modal visible={showExcuseModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalOrbRow}><Mic size={22} color={theme.colors.primary} /></View>
            <Text style={styles.modalTitle}>Why are we skipping?</Text>
            <Text style={styles.modalSubtitle}>{excuseTask?.title}</Text>
            <TextInput style={[styles.input, { height: 80, textAlignVertical: "top" }]} placeholder="Tell me what's going on… Hindi/English both fine 🙏" placeholderTextColor={theme.colors.mutedForeground} value={excuseText} onChangeText={setExcuseText} multiline autoFocus />
            <TouchableOpacity style={styles.primaryBtn} onPress={submitExcuse} disabled={loadingExcuse}>
              {loadingExcuse ? <ActivityIndicator color={theme.colors.background} /> : <Text style={styles.primaryBtnText}>Submit</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowExcuseModal(false)}><Text style={styles.cancelBtnText}>Go back</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Mood Pick Modal */}
      <Modal visible={showMoodPick} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>How are you feeling?</Text>
            <Text style={styles.modalSubtitle}>Tap your current mood — helps us track patterns</Text>
            <View style={styles.moodGrid}>
              {MOODS.map((m) => (
                <TouchableOpacity key={m.key} style={styles.moodChip} onPress={() => submitMood(m.key)}>
                  <Text style={styles.moodEmoji}>{m.emoji}</Text>
                  <Text style={styles.moodLabel}>{m.key.split(" ")[1]}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {/* Celebration Toast */}
      {showCelebration && (
        <View style={styles.toast}>
          <Text style={styles.toastText}>✨ {celebration}</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.colors.background },
  container: { flex: 1 },
  contentContainer: { padding: 20, paddingTop: Platform.OS === "android" ? 44 : 20 },

  companionSection: { marginBottom: 24 },
  companionRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  companionOrb: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: theme.colors.primary,
    alignItems: "center", justifyContent: "center",
    shadowColor: theme.colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 8, marginTop: 2,
  },
  bubbleWrap: { flex: 1 },
  bubbleHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  bubbleName: { color: theme.colors.foreground, fontSize: 12, fontWeight: "600", opacity: 0.8 },
  bubbleActions: { flexDirection: "row", gap: 12 },
  iconBtn: { padding: 4 },
  chatBubble: {
    backgroundColor: "rgba(245,158,11,0.08)",
    borderWidth: 1, borderColor: "rgba(245,158,11,0.18)",
    borderRadius: 14, borderTopLeftRadius: 3, padding: 14,
  },
  chatText: { color: theme.colors.foreground, fontSize: 15, lineHeight: 22 },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  loadingText: { color: theme.colors.mutedForeground, fontSize: 14 },

  progressCard: {
    backgroundColor: theme.colors.card, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: theme.colors.border, marginBottom: 20,
  },
  progressTop: { flexDirection: "row", justifyContent: "space-between", marginBottom: 10 },
  progressLabel: { color: theme.colors.foreground, fontSize: 14, fontWeight: "600" },
  progressPct: { color: theme.colors.primary, fontSize: 14, fontWeight: "700" },
  progressBar: { height: 6, backgroundColor: theme.colors.secondary, borderRadius: 3, overflow: "hidden", marginBottom: 6 },
  progressFill: { height: 6, backgroundColor: theme.colors.primary, borderRadius: 3 },
  progressSub: { color: theme.colors.mutedForeground, fontSize: 12 },

  greeting: { color: theme.colors.foreground, fontSize: 22, fontWeight: "700", marginBottom: 20 },

  tasksSection: { marginBottom: 24 },
  sectionTitle: { color: theme.colors.mutedForeground, fontSize: 11, fontWeight: "700", letterSpacing: 1.2, marginBottom: 12 },
  tasksList: { gap: 10 },
  taskCard: {
    flexDirection: "row", backgroundColor: theme.colors.card,
    borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: theme.colors.border, alignItems: "center",
  },
  doneCard: { opacity: 0.55 },
  taskAccent: { width: 4, alignSelf: "stretch" },
  taskInfo: { flex: 1, padding: 14 },
  taskTitle: { color: theme.colors.foreground, fontSize: 15, fontWeight: "500", marginBottom: 6 },
  doneTitle: { textDecorationLine: "line-through", color: theme.colors.mutedForeground },
  taskMeta: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, borderWidth: 1 },
  badgeText: { fontSize: 11, fontWeight: "600" },
  taskTime: { color: theme.colors.mutedForeground, fontSize: 12 },
  snoozedTag: { color: theme.colors.primary, fontSize: 11, fontStyle: "italic" },
  taskActions: { flexDirection: "row", gap: 6, paddingRight: 10 },
  actionBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: theme.colors.background, alignItems: "center", justifyContent: "center" },
  doneBtn: { backgroundColor: theme.colors.foreground },

  emptyState: {
    backgroundColor: theme.colors.card, borderRadius: 14, padding: 24, alignItems: "center",
    borderWidth: 1, borderColor: theme.colors.border, borderStyle: "dashed",
  },
  emptyText: { color: theme.colors.mutedForeground, fontSize: 14 },

  fab: {
    position: "absolute", bottom: 32, right: 24,
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center",
    shadowColor: theme.colors.primary, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4, shadowRadius: 16, elevation: 10,
  },

  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "flex-end" },
  modalBox: {
    backgroundColor: theme.colors.card,
    borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 28, paddingBottom: 44,
  },
  modalOrbRow: { alignItems: "center", marginBottom: 12 },
  modalTitle: { color: theme.colors.foreground, fontSize: 20, fontWeight: "700", marginBottom: 6, textAlign: "center" },
  modalSubtitle: { color: theme.colors.mutedForeground, fontSize: 14, marginBottom: 16, textAlign: "center" },
  inputLabel: { color: theme.colors.foreground, fontSize: 13, fontWeight: "600", marginBottom: 8 },
  input: {
    backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border,
    borderRadius: 12, padding: 14, color: theme.colors.foreground, fontSize: 15, marginBottom: 14,
  },
  catChip: {
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20,
    borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.background,
  },
  catChipText: { color: theme.colors.mutedForeground, fontSize: 13, fontWeight: "500" },
  primaryBtn: { backgroundColor: theme.colors.primary, borderRadius: 14, padding: 16, alignItems: "center", marginBottom: 10 },
  primaryBtnText: { color: theme.colors.background, fontSize: 16, fontWeight: "700" },
  cancelBtn: { alignItems: "center", padding: 8 },
  cancelBtnText: { color: theme.colors.mutedForeground, fontSize: 15 },

  moodGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "center", marginTop: 8 },
  moodChip: {
    alignItems: "center", gap: 4,
    backgroundColor: theme.colors.background, borderRadius: 16,
    paddingHorizontal: 18, paddingVertical: 14,
    borderWidth: 1, borderColor: theme.colors.border,
  },
  moodEmoji: { fontSize: 28 },
  moodLabel: { color: theme.colors.mutedForeground, fontSize: 12 },

  toast: {
    position: "absolute", bottom: 100, left: 20, right: 20,
    backgroundColor: theme.colors.card, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: theme.colors.primary,
    shadowColor: theme.colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2, shadowRadius: 12,
  },
  toastText: { color: theme.colors.foreground, fontSize: 14, lineHeight: 20 },
});
