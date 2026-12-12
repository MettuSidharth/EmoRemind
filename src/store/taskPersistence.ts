export type Task = {
  id: string;
  title: string;
  category: string;
  time: string;
  status: "pending" | "done" | "skipped" | "snoozed";
  createdAt: string;
  remindAt?: string;
};

export type EmotionLog = {
  taskId: string;
  emotion: string;
  note: string;
  timestamp: string;
};

type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

const TASKS_KEY = "emoremind_tasks_v2";
const EMOTION_KEY = "emoremind_emotions_v2";

function isTask(value: unknown): value is Task {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return ["id", "title", "category", "time", "createdAt"].every((key) => typeof row[key] === "string")
    && ["pending", "done", "skipped", "snoozed"].some((status) => status === row.status);
}

function isEmotionLog(value: unknown): value is EmotionLog {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return ["taskId", "emotion", "note", "timestamp"].every((key) => typeof row[key] === "string");
}

export function createTaskStorage(storage: Storage, now = Date.now) {
  let pending: Promise<unknown> = Promise.resolve();

  async function readList<T>(key: string, valid: (value: unknown) => value is T): Promise<T[]> {
    const raw = await storage.getItem(key);
    if (raw === null) return [];
    const rows: unknown = JSON.parse(raw);
    if (!Array.isArray(rows) || !rows.every(valid)) throw new Error("Invalid saved data");
    return rows;
  }

  function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = pending.then(operation);
    // Expose errors to the caller without blocking later writes.
    pending = result.catch(() => undefined);
    return result;
  }

  function mutateTasks<T>(change: (tasks: Task[]) => [Task[], T]): Promise<T> {
    return enqueue(async () => {
      const current = await readList(TASKS_KEY, isTask);
      const [next, result] = change(current);
      await storage.setItem(TASKS_KEY, JSON.stringify(next));
      return result;
    });
  }

  return {
    async loadTasks() {
      await pending;
      return readList(TASKS_KEY, isTask);
    },

    addTask(task: Omit<Task, "id" | "status" | "createdAt">): Promise<Task> {
      return mutateTasks((tasks) => {
        const time = now();
        const base = String(time);
        let id = base;
        for (let suffix = 1; tasks.some((existing) => existing.id === id); suffix++) {
          id = base + "-" + suffix;
        }
        const newTask: Task = { ...task, id, status: "pending", createdAt: new Date(time).toISOString() };
        return [[...tasks, newTask], newTask];
      });
    },

    updateTaskStatus(id: string, status: Task["status"]): Promise<void> {
      return mutateTasks((tasks) => [
        tasks.map((task) => task.id === id ? { ...task, status, remindAt: undefined } : task),
        undefined,
      ]);
    },

    snoozeTask(id: string, until: Date): Promise<Task | undefined> {
      return mutateTasks((tasks) => {
        const existing = tasks.find((task) => task.id === id);
        if (!existing || (existing.status !== "pending" && existing.status !== "snoozed")) {
          return [tasks, undefined];
        }
        const task: Task = { ...existing, status: "snoozed", remindAt: until.toISOString() };
        return [tasks.map((previous) => previous.id === id ? task : previous), task];
      });
    },

    deleteTask(id: string): Promise<void> {
      return mutateTasks((tasks) => [tasks.filter((task) => task.id !== id), undefined]);
    },

    logEmotion(log: EmotionLog): Promise<void> {
      return enqueue(async () => {
        const logs = await readList(EMOTION_KEY, isEmotionLog);
        await storage.setItem(EMOTION_KEY, JSON.stringify([...logs, log]));
      });
    },

    async loadEmotionLogs() {
      await pending;
      return readList(EMOTION_KEY, isEmotionLog);
    },
  };
}
