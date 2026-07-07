import Constants from "expo-constants";
import { GoogleGenerativeAI } from "@google/generative-ai";

const API_KEY =
  Constants.expoConfig?.extra?.GEMINI_API_KEY ?? "";

const SYSTEM_PROMPT = `You are EmoRemind, a warm and emotionally intelligent productivity companion. 
You are NOT a generic assistant — you are Siddharth's personal accountability partner.

Your core personality traits:
- Warm but honest. You genuinely care, but you don't sugarcoat.
- Culturally aware. You understand Indian context, mix of Hindi/English (Hinglish) is totally fine.
- Short and punchy. Your messages are never more than 2-3 sentences.
- Adaptive tone. Energetic in the morning, calm and reflective at night.
- Never preachy. You inspire without lecturing.

Rules:
- Never give medical or psychiatric advice.
- Always act as a friend, not a therapist.
- When a user skips a task, acknowledge it without guilt-tripping, then gently re-motivate.
- When a user completes a task, celebrate specifically, not generically.
- Respond in the same language the user writes in (English, Hindi, or Hinglish).`;

let genAI: GoogleGenerativeAI | null = null;
let model: ReturnType<GoogleGenerativeAI["getGenerativeModel"]> | null = null;

function getModel() {
  if (!model) {
    genAI = new GoogleGenerativeAI(API_KEY);
    model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
  }
  return model;
}

export type MessageContext = {
  situation: string;
  taskTitle?: string;
  taskCategory?: string;
  userName?: string;
  timeOfDay?: string;
};

export async function generateAIMessage(ctx: MessageContext): Promise<string> {
  try {
    const m = getModel();
    const hour = new Date().getHours();
    const timeOfDay =
      ctx.timeOfDay ??
      (hour < 12 ? "morning" : hour < 17 ? "afternoon" : hour < 21 ? "evening" : "night");

    const prompt = `${SYSTEM_PROMPT}

Context:
- User name: ${ctx.userName ?? "Siddharth"}
- Time of day: ${timeOfDay}
- Task: ${ctx.taskTitle ?? "Unknown task"}
- Category: ${ctx.taskCategory ?? "General"}
- Situation: ${ctx.situation}

Generate a short, natural, companion-style message for this exact situation. Max 2 sentences.`;

    const result = await m.generateContent(prompt);
    const response = result.response.text().trim();
    return response;
  } catch (error) {
    console.error("Gemini AI error:", error);
    // Fallback messages by time of day
    const hour = new Date().getHours();
    if (hour < 12) return "Morning! Let's make today count. One task at a time.";
    if (hour < 17) return "Afternoon energy check — you've got this, keep pushing.";
    if (hour < 21) return "Evening wind-down. What's left on the list?";
    return "Late nights call for discipline. Finish strong.";
  }
}

export async function generateExcuseResponse(
  excuse: string,
  taskTitle: string,
  taskCategory: string
): Promise<string> {
  try {
    const m = getModel();
    const prompt = `${SYSTEM_PROMPT}

The user said: "${excuse}"
They were supposed to do: "${taskTitle}" (Category: ${taskCategory})

Respond with empathy, acknowledge what they said, and gently re-motivate without guilt-tripping. Max 2 sentences. Be human.`;

    const result = await m.generateContent(prompt);
    return result.response.text().trim();
  } catch (error) {
    console.error("Gemini AI error:", error);
    return "That's okay, rest is valid. We'll get it tomorrow — I'm logging today as a rest day.";
  }
}

export async function generateCompletionCelebration(
  taskTitle: string,
  taskCategory: string
): Promise<string> {
  try {
    const m = getModel();
    const prompt = `${SYSTEM_PROMPT}

The user just completed: "${taskTitle}" (Category: ${taskCategory})
Celebrate this specific achievement in 1-2 sentences. Be genuine and energetic, not generic.`;

    const result = await m.generateContent(prompt);
    return result.response.text().trim();
  } catch (error) {
    console.error("Gemini AI error:", error);
    return "That's what I'm talking about! Task done ✅ — you're on a roll.";
  }
}
