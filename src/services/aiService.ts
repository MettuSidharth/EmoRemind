/** Offline persona-based copy. Never sends task titles, moods, or notes to a service.
 * The old unconfigured client-side Gemini path is not presented as tested AI.
 * A future opt-in authenticated backend could provide generated messages.
 */
export type MessageContext={situation:string;taskTitle?:string;taskCategory?:string;userName?:string;timeOfDay?:string;persona?:"friend"|"coach"|"mentor"|"dad"|"mom"};
export async function generateAIMessage(ctx:MessageContext):Promise<string>{
 const name=ctx.userName?.trim()||"friend";
 const h=new Date().getHours(),timeOfDay=ctx.timeOfDay??(h<12?"morning":h<17?"afternoon":h<21?"evening":"night");
 const prefix=timeOfDay==="morning"?"Good morning":timeOfDay==="afternoon"?"Good afternoon":timeOfDay==="evening"?"Good evening":"Time to wind down";
 if(ctx.persona==="dad")return `${prefix}, ${name}. Pick one task and finish it before moving on.`;
 if(ctx.persona==="mom")return `${prefix}, ${name}. Take care of yourself and handle one task at a time.`;
 if(ctx.persona==="coach")return `${prefix}, ${name}. One clear action now; no need to wait for motivation.`;
 if(ctx.persona==="mentor")return `${prefix}, ${name}. Start small, learn from the result, and keep going.`;
 return `${prefix}, ${name}. Let's take the next step together.`;
}
export async function generateExcuseResponse(_excuse:string,taskTitle:string,_category:string):Promise<string>{
 return `It's okay to pause ${taskTitle}. Choose a smaller next step when you're ready.`;
}
export async function generateCompletionCelebration(taskTitle:string,_category:string):Promise<string>{
 return `You completed ${taskTitle}. That's progress worth noticing.`;
}
