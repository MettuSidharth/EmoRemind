import AsyncStorage from "@react-native-async-storage/async-storage";

export type Task = {
  id: string;
  title: string;
  category: string;
  time: string;
  status: "pending" | "done" | "skipped" | "snoozed";
  createdAt: string;
};

export type EmotionLog = {
  taskId: string;
  emotion: string;
  note: string;
  timestamp: string;
};

const TASKS_KEY = "emoremind_tasks_v2";
const EMOTION_KEY = "emoremind_emotions_v2";

export async function loadTasks(): Promise<Task[]> {
  try {
    const raw = await AsyncStorage.getItem(TASKS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function saveTasks(tasks: Task[]): Promise<void> {
  try {
    await AsyncStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  } catch (e) {
    console.error("saveTasks error:", e);
  }
}

export async function addTask(
  task: Omit<Task, "id" | "status" | "createdAt">
): Promise<Task> {
  const tasks = await loadTasks();
  const newTask: Task = {
    ...task,
    id: Date.now().toString(),
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  await saveTasks([...tasks, newTask]);
  return newTask;
}

export async function updateTaskStatus(
  id: string,
  status: Task["status"]
): Promise<void> {
  const tasks = await loadTasks();
  const updated = tasks.map((t) => (t.id === id ? { ...t, status } : t));
  await saveTasks(updated);
}

export async function deleteTask(id: string): Promise<void> {
  const tasks = await loadTasks();
  await saveTasks(tasks.filter((t) => t.id !== id));
}

export async function logEmotion(log: EmotionLog): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(EMOTION_KEY);
    const logs: EmotionLog[] = raw ? JSON.parse(raw) : [];
    await AsyncStorage.setItem(EMOTION_KEY, JSON.stringify([...logs, log]));
  } catch (e) {
    console.error("logEmotion error:", e);
  }
}

export async function loadEmotionLogs(): Promise<EmotionLog[]> {
  try {
    const raw = await AsyncStorage.getItem(EMOTION_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}
