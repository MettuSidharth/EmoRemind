# EmoRemind

A local-first React Native / Expo reminder prototype. It grew from the idea that a familiar, encouraging tone can be more meaningful than a generic alarm. Tasks, mood logs and preferences remain in the local app or browser storage; the current companion uses offline text templates and synthetic device speech. This is not therapy, voice cloning, a production alarm clock, or a proven productivity intervention.

## Current implementation

- Live task list, category, completion and skip, mood logging and honest local insights.
- Optional 24-hour reminder time: the next local occurrence. Ten-minute snooze changes the actual due timestamp.
- Native local notification schedule/cancel adapter with explicit permission/unconfirmed state; done/skip/delete cancel old notifications and reconciliation cleans duplicates and orphans.
- Browser web demo: foreground-only due reminder banner and speech; does not promise alerts with a closed tab or app.
- Parent-inspired, friend, coach and mentor speaking styles using synthetic TTS, not cloned voices or verified live AI generation.
- Serialized persistence and speech cancellation on dismiss, mute, navigation, app background and page exit.
- 28 automated tests and five deterministic mock stress runs (500 concurrent additions, zero duplicate/orphan mock notifications, zero stale speech starts in 500 cancelled attempts). See [technical audit, architecture, evidence, limitations and interview questions](docs/TECHNICAL_AUDIT.md).

## Run

Node.js 24 and npm were used in the cloud verification.

```bash
git clone https://github.com/MettuSidharth/EmoRemind.git
cd EmoRemind
npm ci
npm start
```

Press `w` for web, or use a compatible Expo development build/device for native testing. Some notification capabilities depend on OS and build configuration. Do not put provider API keys into Expo public configuration. No paid AI service is required.

```bash
npm test
npm run typecheck
npm run eval:reliability
npx expo export --platform web
```

The portfolio is hosted under its existing `/demos/emoremind` path; set `EMOREMIND_WEB_BASE=/demos/emoremind` before exporting when deploying there. Normal local startup leaves the base path unchanged.

## Evidence and limits

The stress evaluation simulates storage, OS notifications and speech adapters; it measures state consistency, **not actual device delivery**, accuracy of alarms or change in productivity. Native iOS/Android delivery, background behavior, exact timing, restart/reboot, and real speech quality require the physical-device checklist. The app does not perform clinical inference from moods. AI-assisted development and established framework APIs are used; no novelty claim about the underlying notification or speech algorithms.
