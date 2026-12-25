# EmoRemind reliability audit

25 December 2026. Baseline public repo commit `015596e5896081e498c482d22a2cdfe1fa45d9e7`. Goal: a usable local reminder prototype that persists tasks correctly, schedules and cancels alerts predictably and stops synthetic voice playback when the user dismisses it. Not a medical or therapeutic tool.

## Motivation

Generic alarms are easy to ignore. A familiar tone can feel more personally relevant, so the prototype combines an editable reminder list, mood logging and selectable parent-/friend-inspired encouragement. This is a product hypothesis; there is no measured productivity or psychological benefit.

## Findings and changes

| Baseline finding | Revision |
|---|---|
| Read-modify-write tasks and mood logs could overwrite concurrent saves. Storage errors were swallowed, and timestamp-only IDs could collide. | Serialized durable operations, unique IDs, explicit errors and corruption guards; no successful UI save before persistence. |
| Time was arbitrary text, no notification scheduling call, and snooze only changed a status. | Valid local 24-hour time, next occurrence as an ISO timestamp, actual ten-minute snooze, native local notification adapter, and explicit web foreground-only mode. Existing text-only legacy tasks are preserved without inventing due times. |
| Done/skipped/delete did not cancel pending alerts. | Cancel the prior notification before terminal mutation; schedule failures are visible. Reconcile pending/missing/duplicate/orphan notifications on focus and resume. |
| Async greeting could call speech after close, background, mute, navigation, or a superseding response. | Epoch-based speech controller gates playback both before and after asynchronous stop; cancellation on close, focus loss, app-state change and browser page hide. |
| Web alarm could replay after reload. | Durable foreground-alert claim per task and due timestamp; a stale snooze claim cannot fire. This is an exactly-once **claim**, not guaranteed human notification delivery. |
| Gemini API key config was empty in the public source; if supplied in a client bundle, it could expose credentials and send private task/mood text to a provider. | Remove client-side provider dependency/config. Use deterministic local persona copy; no external LLM or voice cloning is claimed. A secure opt-in backend remains future work. |
| Insight screen labelled completed-task count as a streak. | Show total/completed counts and completion rate instead of inventing streak analytics. |

## System architecture

```mermaid
flowchart TD
    UI[Expo Router screens] --> Q[Serialized reminder operations]
    Q --> S[AsyncStorage: tasks and moods]
    Q --> T[Local time and dueAt]
    T --> N[Expo local notifications adapter]
    N --> O[OS-managed alert; permission and timing dependent]
    Q --> W[Browser foreground due-time loop]
    W --> C[Durable per-due-time claim]
    C --> B[In-app reminder banner]
    UI --> P[Offline persona text]
    P --> G[Speech epoch, focus and cancellation gate]
    G --> V[Expo Speech / browser synthesis]
```

React Native, Expo SDK 54, TypeScript, AsyncStorage, Expo Notifications 0.32.17 and Expo Speech 14.0.8. Package API types were verified by TypeScript compilation. Local storage is not an encrypted vault. The platform notification permission and scheduling interfaces are described in [Expo's notification documentation](https://docs.expo.dev/versions/latest/sdk/notifications/) and [speech documentation](https://docs.expo.dev/versions/latest/sdk/speech/). The installed SDK's types are the authority for the compiled implementation.

## Reproducible evaluation

```bash
npm ci
npm test
npm run typecheck
npm run eval:reliability
npx expo export --platform web
```

- **28 automated tests passed** using Node 24. Tests cover concurrent persistence, failed storage writes, corrupt data, local time rollover and validation, permission denial, scheduling failures, snooze, cancellation, deletion, orphan cleanup, restart reconciliation, foreground claims, and stale speech cancellation.
- Five deterministic stress runs each submitted 100 fictional reminders concurrently: **500/500 persisted with unique IDs**. Then across runs 250 completed, 125 snoozed and 125 deleted. All final records matched the expected state, 125 active mock notifications remained, and **zero duplicate or orphan mock notifications** remained. **0/500 stale speech attempts** started playback after cancellation. [Machine-readable results](../eval/reliability_results.json).
- TypeScript typecheck and Expo static web build verified in the cloud. The website's browser demo uses foreground-only reminder timing; it cannot deliver a notification when a browser tab or iframe is closed. Native OS delivery, alarm sound, Android exact time, physical device permissions and iOS silent-mode behavior remain **unverified**.
- The renderer and fake OS adapter do not establish native delivery latency, real voice quality or improved productivity.

## Engineering choices and limits

A local task is saved before scheduling. If the OS schedule succeeds but persisting its ID fails, cancel the new notification; the task remains pending/unconfirmed. If cancellation fails, preserve the prior task state and show the error. Reconciliation repairs missing or orphan notifications on next entry. Storage and OS scheduling are not a true distributed transaction; crashes at intermediate points can delay an alert until reconciliation.

Browser reminders claim an overdue task once per due time to reduce repeated voice after reopening. Browser timers may be throttled, a crash after the durable claim but before rendering can miss a display, and no background notification is promised. The app's synthetic voice changes style and pitch/rate; it does not imitate a real person's voice. Native reminder scheduling is best-effort subject to OS permissions; no exact-alarm guarantee.

## Physical device acceptance checklist (pending)

1. Install on a supported development build on iOS and Android; grant or deny notification permission and verify the reported state.
2. Schedule a reminder several minutes ahead, foreground and background; record actual arrival timestamp and OS settings. Repeat after snooze, completion, deletion, app restart and permission revoke.
3. Verify opening/closing the app, navigating tabs and muting during speech; ensure no queued message starts afterwards. Test default and alternate synthetic voices under silent mode and normal audio.
4. Test long task names, concurrent saves, storage exhaustion, timezone/DST changes and device reboot; log failures and repair before claiming production reliability.

## Interview prompts

- Why does a read-modify-write race lose a task, and how does a Promise queue serialize operations?
- Why persist the notification ID and due timestamp? What happens if the app crashes between storage and OS calls?
- How do native local notifications differ from a web timer and remote push?
- Why does a ten-minute snooze use a fresh absolute due time, and how do you handle old notification cancellation?
- Why do speech cancellation and epoch checks both matter? What can still occur when the operating system controls audio?
- How would you measure delivery latency on physical devices and distinguish code tests from actual OS behavior?
- Why remove an API key from the client and keep moods/task content local? What would a secure optional LLM backend require?
