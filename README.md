# EmoRemind 🧠✨

**EmoRemind** is a cross-platform mobile application built with React Native and Expo that aims to solve productivity issues through emotional regulation. By analyzing your mood and acting as a dynamic, context-aware AI companion, EmoRemind helps you overcome procrastination and stay consistent.

Instead of a standard, rigid to-do list, EmoRemind adapts to *how you feel*, offering personalized motivation, tracking your mental wellbeing alongside your tasks, and interacting with you via native Text-to-Speech (TTS).

---

## 🌟 Key Features

- **Dynamic AI Companion**: Powered by Gemini API, your virtual companion adopts different personas (The Gentle Friend, The Strict Coach, The Sarcastic Mentor) to match what you need on any given day.
- **Emotion Logging & Insights**: Tag your moods upon task completion. The app tracks your emotional trends and displays them on an intuitive Insights Dashboard.
- **Voice Interactivity**: Features native Text-to-Speech integration (`expo-speech`), allowing the AI companion to speak to you in English, Hindi, and Hinglish.
- **Excuse Engine**: Thinking about skipping a task? Tell the AI why, and it will respond empathetically (or strictly, depending on the persona) to keep you on track.
- **Local task storage**: Tasks, preferences, and mood logs are stored with AsyncStorage. Task saves work offline. AsyncStorage is not encrypted.
- **Premium UI/UX**: Designed with a custom "Warm Stone & Amber" dark theme, fluid micro-animations, and a highly responsive file-based routing system (`expo-router`).

---

## 🛠 Tech Stack

- **Framework**: React Native, Expo
- **Routing**: Expo Router (File-based navigation)
- **Language**: TypeScript
- **AI Integration**: Google Gemini API (`@google/generative-ai`)
- **Native Modules**: `expo-speech` (Text-to-Speech), `expo-av` (Audio interactions)
- **State & Storage**: React Hooks (`useState`, `useEffect`), `AsyncStorage`
- **UI & Icons**: `lucide-react-native`, Custom Animated components

---

## 🚀 Getting Started

Follow these steps to run the project locally on your machine.

### Prerequisites
- Node.js (v18 or higher)
- npm or yarn
- Expo Go app on your iOS/Android device (or Android Studio / Xcode for emulators)

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/MettuSidharth/EmoRemind.git
   cd EmoRemind
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start the development server**
   ```bash
   npx expo start
   ```
   You don't need an API key to save, complete, or reopen tasks.

4. **Run the app**
   - Press `a` to open in Android Emulator
   - Press `i` to open in iOS Simulator
   - Or scan the QR code using the **Expo Go** app on your physical mobile device.

---

## Reliability and testing

Saving, completing, and deleting tasks updates the local list only after the
write succeeds. Overlapping changes are queued so one save cannot erase another.
An unreadable record is left intact instead of being written over.

Run the storage tests with Node.js 24:

```bash
node --test tests/*.test.mts
```

The optional cloud companion is a prototype. Do not embed a private API key in
an Expo client build. If cloud AI is configured, prompts can contain task titles
or mood context. Timed tasks schedule one local device notification at the next occurrence of the
entered time. Snooze replaces the alert with a 10-minute delay. Completing,
skipping, or deleting the task cancels it. Alerts require permission on a
compatible iOS or Android device; web can still save tasks but cannot show
device alerts. The app displays a notice when a device alert cannot be scheduled.

## 📊 Live Working & Architecture Overview

### 1. The Dashboard (`app/index.tsx`)
The home screen serves as your daily command center. A pulsing AI Orb greets you with a context-aware message. From here, you can add tasks, mark them as completed (triggering the Mood Picker), or hit "Skip" to engage the Excuse Engine.

### 2. The Insights Engine (`app/insights.tsx`)
As you complete tasks and log your emotions, the Insights screen generates localized visual analytics. It calculates your overall consistency, identifies the emotions you feel most often during productivity (e.g., "Energetic", "Calm", "Stressed"), and breaks down your task categories.

### 3. AI Service Layer (`services/aiService.ts`)
This dedicated module handles all prompt engineering and API calls to the Gemini model. It is fully persona-aware. For example, if you set the persona to "Strict Coach," the AI service injects that context into the prompt before asking Gemini to generate a response about your snoozed task.

### 4. Local State Management (`store/`)
`taskStore.ts` and `settingsStore.ts` use AsyncStorage to reload tasks and preferences from the device when the app opens.

---

## 🤝 Contributing
Since this is a personal project, direct contributions are not currently active, but feel free to fork the repository, explore the code, and submit Pull Requests if you have exciting ideas!

## 📄 License
This project is licensed under the MIT License.
