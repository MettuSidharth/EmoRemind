import AsyncStorage from "@react-native-async-storage/async-storage";
import { createTaskStorage } from "./taskPersistence";

export type { Task, EmotionLog } from "./taskPersistence";

export const {
  loadTasks, addTask, updateTaskStatus, deleteTask, snoozeTask, logEmotion, loadEmotionLogs,
} = createTaskStorage(AsyncStorage);
