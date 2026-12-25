import AsyncStorage from "@react-native-async-storage/async-storage";
import { createReminderStore } from "../core/reminderCore";
import { notificationAdapter } from "../services/notifications";
export type { Task, EmotionLog } from "../core/reminderCore";
const store=createReminderStore(AsyncStorage,notificationAdapter);
export const {loadTasks,addTask,updateTaskStatus,snoozeTask,deleteTask,reconcile,claimForegroundAlert,logEmotion,loadEmotionLogs}=store;
