import AsyncStorage from "@react-native-async-storage/async-storage";
import { createTaskStorage } from "./taskPersistence";

export type { Task, EmotionLog } from "./taskPersistence";

export const {
  loadTasks, addTask, updateTaskStatus, deleteTask, logEmotion, loadEmotionLogs,
} = createTaskStorage(AsyncStorage);
