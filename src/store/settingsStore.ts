import AsyncStorage from "@react-native-async-storage/async-storage";
import { createQueue } from "../core/reminderCore";
export type Persona = "friend" | "coach" | "mentor" | "dad" | "mom";
export type Settings = { persona:Persona;voiceOn:boolean;userName:string;language:"en"|"hi"|"auto" };
const SETTINGS_KEY="emoremind_settings_v1";
const DEFAULT_SETTINGS:Settings={persona:"friend",voiceOn:true,userName:"Siddharth",language:"auto"};
const queue=createQueue();
async function read():Promise<Settings>{
 const raw=await AsyncStorage.getItem(SETTINGS_KEY);
 if(raw===null)return {...DEFAULT_SETTINGS};
 const s={...DEFAULT_SETTINGS,...JSON.parse(raw)};
 if(!["friend","coach","mentor","dad","mom"].includes(s.persona)||typeof s.voiceOn!=="boolean"||typeof s.userName!=="string"||!["en","hi","auto"].includes(s.language))throw new Error("Saved settings are unreadable.");
 return s;
}
export const loadSettings=()=>queue(read);
export function saveSettings(settings:Partial<Settings>):Promise<Settings>{return queue(async()=>{
 const current=await read(),updated={...current,...settings};
 await AsyncStorage.setItem(SETTINGS_KEY,JSON.stringify(updated));return updated;
});}
