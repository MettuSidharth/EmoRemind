import assert from "node:assert/strict";
import { test } from "node:test";
import { nextReminder, snoozedUntil } from "../src/services/reminderTime.ts";

test("clock times later today and earlier today resolve to the correct day", () => {
  const now = new Date(2026, 7, 4, 13, 30, 12);
  assert.equal(nextReminder("19:00", now)?.getTime(), new Date(2026, 7, 4, 19).getTime());
  assert.equal(nextReminder("7:00 AM", now)?.getTime(), new Date(2026, 7, 5, 7).getTime());
});

test("midnight, noon, blank, and invalid times are distinguished", () => {
  const now = new Date(2026, 7, 4, 7);
  assert.equal(nextReminder("12:00 PM", now)?.getHours(), 12);
  assert.equal(nextReminder("12:00 AM", now)?.getDate(), 5);
  assert.equal(nextReminder("  ", now), null);
  for (const invalid of ["24:00", "7:90", "0:00 AM", "later"]) {
    assert.throws(() => nextReminder(invalid, now));
  }
});

test("snooze waits ten minutes", () => {
  const now = new Date(2026, 7, 4, 23, 55);
  assert.equal(snoozedUntil(now).getTime(), new Date(2026, 7, 5, 0, 5).getTime());
});
