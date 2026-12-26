# Repeat verification — 26 Dec 2026

The existing app passed all 28 original unit tests and TypeScript checks. Source review found three home-page issues:

- Multiple reminders due at the same minute could each be claimed durably in consecutive timer ticks while the newest banner overwrote the previous banner. This risk is reduced by selecting the oldest unclaimed reminder and refusing to claim another while a card is open or a claim is in flight. Dismissing or acting on a card opens the way for the next due reminder; acting on an unrelated task no longer hides the card. The browser is still foreground-only and closing/crashing the page can interrupt presentation.
- Skipped reminders remained in storage and progress totals, but had no visible home-page list or delete control. A skipped-task section now exposes these records and allows deletion.
- Home-page completion count was incorrectly presented as a streak, and all retained tasks were incorrectly labelled “today”. The labels now describe all retained tasks and show skipped count. Task control labels are accessible to assistive technologies.

## Regression and larger workload

Run `npm test` and `npm run typecheck`. The updated suite contains 32 tests (28 old + 4 additional). New tests record:

- 1,000 simultaneous saves with separate reminder IDs, then 200 completions, 200 skips, 200 snoozes, 200 deletions and 200 untouched tasks. 800 records persisted after restart. 400 active mocked notifications were preserved; 10 missing notifications repaired and one orphan removed. All 400 simultaneous mood-log saves persisted.
- 100 same-minute reminders selected serially and claimed exactly once, with no extra claim while a previous card or asynchronous claim is active. Earliest due reminder precedes later ones; resolved, already-claimed and future reminders are excluded.
- All 500 stale speech attempts after stop, mute and leave were refused by the speech controller; a subsequent valid message was accepted.

These are real store/controller tests with mocked notification, storage and speech adapters, not independent physical OS notification or browser audio acceptance tests. Browser interaction timed out. iPhone/Android device acceptance remains pending.
