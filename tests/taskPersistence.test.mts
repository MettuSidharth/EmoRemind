import assert from "node:assert/strict";
import { test } from "node:test";
import { createTaskStorage } from "../src/store/taskPersistence.ts";

const task = (title: string) => ({ title, category: "Study", time: "—" });
const tasksKey = "emoremind_tasks_v2";

function makeStorage() {
  const data = new Map<string, string>();
  return {
    data,
    async getItem(key: string) {
      await new Promise((resolve) => setTimeout(resolve, 1));
      return data.get(key) ?? null;
    },
    async setItem(key: string, value: string) {
      await new Promise((resolve) => setTimeout(resolve, 1));
      data.set(key, value);
    },
  };
}

test("overlapping saves survive a store restart and same-millisecond IDs are unique", async () => {
  const disk = makeStorage();
  const store = createTaskStorage(disk, () => 100);
  const result = await Promise.all([store.addTask(task("First")), store.addTask(task("Second"))]);
  assert.notEqual(result[0].id, result[1].id);
  assert.deepEqual(await createTaskStorage(disk).loadTasks(), result);
});

test("overlapping completion, deletion, and addition keep unrelated writes", async () => {
  const disk = makeStorage();
  const store = createTaskStorage(disk);
  const first = await store.addTask(task("First"));
  const second = await store.addTask(task("Second"));
  await Promise.all([
    store.updateTaskStatus(first.id, "done"),
    store.deleteTask(second.id),
    store.addTask(task("Third")),
  ]);
  const rows = await createTaskStorage(disk).loadTasks();
  assert.deepEqual(rows.map(({ title, status }) => [title, status]), [["First", "done"], ["Third", "pending"]]);
});

test("a failed write rejects without poisoning the next save", async () => {
  const disk = makeStorage();
  let shouldFail = true;
  const store = createTaskStorage({
    getItem: disk.getItem,
    async setItem(key, value) {
      if (shouldFail) {
        shouldFail = false;
        throw new Error("Storage unavailable");
      }
      await disk.setItem(key, value);
    },
  });
  const [failure, success] = await Promise.allSettled([
    store.addTask(task("Failed")), store.addTask(task("Saved")),
  ]);
  assert.equal(failure.status, "rejected");
  assert.equal(success.status, "fulfilled");
  assert.deepEqual((await store.loadTasks()).map(({ title }) => title), ["Saved"]);
});

test("unreadable stored data is never treated as an empty list and overwritten", async () => {
  const disk = makeStorage();
  disk.data.set(tasksKey, '[{"title": "unrecognized shape"}]');
  const store = createTaskStorage(disk);
  await assert.rejects(store.loadTasks());
  await assert.rejects(store.addTask(task("Do not write")));
  assert.equal(disk.data.get(tasksKey), '[{"title": "unrecognized shape"}]');
});

test("two mood entries are stored without either one being lost", async () => {
  const disk = makeStorage();
  const store = createTaskStorage(disk);
  const log = { taskId: "1", note: "", timestamp: new Date(100).toISOString() };
  await Promise.all([
    store.logEmotion({ ...log, emotion: "Calm" }),
    store.logEmotion({ ...log, emotion: "Tired" }),
  ]);
  assert.deepEqual((await createTaskStorage(disk).loadEmotionLogs()).map(({ emotion }) => emotion), ["Calm", "Tired"]);
});

test("snooze persists a new alert time and completion clears it", async () => {
  const disk = makeStorage();
  const store = createTaskStorage(disk, () => 100);
  const row = await store.addTask(task("Snooze me"));
  const until = new Date(10_000);
  await store.snoozeTask(row.id, until);
  assert.equal((await createTaskStorage(disk).loadTasks())[0].remindAt, until.toISOString());
  await store.updateTaskStatus(row.id, "done");
  assert.equal((await store.loadTasks())[0].remindAt, undefined);
  assert.equal(await store.snoozeTask(row.id, until), undefined);
});
