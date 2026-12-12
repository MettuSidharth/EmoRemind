export const SNOOZE_MINUTES = 10;

/** Interpret a local clock time as its next occurrence. */
export function nextReminder(value: string, now = new Date()): Date | null {
  const input = value.trim();
  if (!input) return null;
  const match = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(input);
  if (!match) throw new Error("Enter a time like 7:00 AM or 19:00.");
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toLowerCase();
  if (minutes > 59 || (meridiem ? hours < 1 || hours > 12 : hours > 23)) {
    throw new Error("Enter a time like 7:00 AM or 19:00.");
  }
  if (meridiem) hours = hours % 12 + (meridiem === "pm" ? 12 : 0);
  const next = new Date(now);
  next.setHours(hours, minutes, 0, 0);
  if (next <= now) {
    next.setDate(next.getDate() + 1);
    next.setHours(hours, minutes, 0, 0);
  }
  return next;
}

export function snoozedUntil(now = new Date()): Date {
  return new Date(now.getTime() + SNOOZE_MINUTES * 60_000);
}
