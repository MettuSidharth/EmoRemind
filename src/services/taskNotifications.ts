import { Platform } from "react-native";
import type { Task } from "../store/taskStore";

type Outcome = "scheduled" | "unsupported" | "denied" | "unavailable";
let notificationModule: Promise<typeof import("expo-notifications")> | undefined;
let operations: Promise<unknown> = Promise.resolve();
const prefix = "emoremind-task-";
const channel = "task-reminders";

function nativeNotifications() {
  notificationModule ??= import("expo-notifications").then((api) => {
    api.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
      }),
    });
    return api;
  });
  return notificationModule;
}

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const result = operations.then(operation);
  operations = result.catch(() => undefined);
  return result;
}

export function scheduleTaskReminder(task: Task): Promise<Outcome> {
  return enqueue(async () => {
    if (Platform.OS !== "android" && Platform.OS !== "ios") return "unsupported";
    const date = new Date(task.remindAt ?? "");
    if (!Number.isFinite(date.getTime()) || date <= new Date()) return "unavailable";
    try {
      const api = await nativeNotifications();
      if (Platform.OS === "android") {
        await api.setNotificationChannelAsync(channel, {
          name: "Task reminders", importance: api.AndroidImportance.DEFAULT,
        });
      }
      const previous = await api.getPermissionsAsync();
      const granted = previous.granted || (previous.canAskAgain && (await api.requestPermissionsAsync()).granted);
      if (!granted) return "denied";
      const identifier = prefix + task.id;
      await api.cancelScheduledNotificationAsync(identifier);
      await api.scheduleNotificationAsync({
        identifier,
        content: { title: "EmoRemind", body: task.title },
        trigger: { type: api.SchedulableTriggerInputTypes.DATE, date, channelId: channel },
      });
      return "scheduled";
    } catch {
      return "unavailable";
    }
  });
}

export function cancelTaskReminder(id: string): Promise<void> {
  return enqueue(async () => {
    if (Platform.OS !== "android" && Platform.OS !== "ios") return;
    const api = await nativeNotifications();
    await api.cancelScheduledNotificationAsync(prefix + id);
  });
}

export function cleanUpTaskReminders(tasks: Task[]): Promise<void> {
  return enqueue(async () => {
    if (Platform.OS !== "android" && Platform.OS !== "ios") return;
    const active = new Set(tasks.filter((task) =>
      !!task.remindAt && (task.status === "pending" || task.status === "snoozed")
    ).map((task) => prefix + task.id));
    const api = await nativeNotifications();
    for (const { identifier } of await api.getAllScheduledNotificationsAsync()) {
      if (identifier.startsWith(prefix) && !active.has(identifier)) {
        await api.cancelScheduledNotificationAsync(identifier);
      }
    }
  });
}
