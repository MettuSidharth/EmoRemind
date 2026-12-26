export type TaskStatus = "pending" | "done" | "skipped" | "snoozed";
export type ScheduleStatus = "none" | "pending" | "scheduled" | "foreground-only" | "denied" | "failed" | "expired";
export type Task = {
  id: string; title: string; category: string; time: string; status: TaskStatus; createdAt: string;
  dueAt?: string | null; notificationId?: string | null; scheduleStatus?: ScheduleStatus; alertedDueAt?: string | null;
};
export type EmotionLog = { taskId: string; emotion: string; note: string; timestamp: string };
export type Storage = {getItem(k:string):Promise<string|null>;setItem(k:string,v:string):Promise<void>};
export type ScheduleResult={status:"scheduled"|"foreground-only"|"denied"|"failed";id?:string};
export type NotificationAdapter={
  schedule(task:Task,requestPermission:boolean):Promise<ScheduleResult>;
  cancel(id:string):Promise<void>;
  list():Promise<{id:string;taskId:string;dueAt:string}[]>;
};
export const TASKS_KEY="emoremind_tasks_v2";
export const EMOTION_KEY="emoremind_emotions_v2";
const isActive=(t:Task)=>t.status==="pending"||t.status==="snoozed";
const dateMs=(value:string|null|undefined)=>value?Date.parse(value):NaN;

export function nextLocalDue(input:string,now:Date):string|null{
  const text=input.trim();
  if(!text||text==="—")return null;
  const m=/^(\d{1,2}):(\d{2})$/.exec(text);
  if(!m||Number(m[1])>23||Number(m[2])>59)throw new Error("Enter a valid 24-hour time, e.g. 07:30.");
  const date=new Date(now);
  date.setHours(Number(m[1]),Number(m[2]),0,0);
  if(date<=now)date.setDate(date.getDate()+1);
  // Reject nonexistent local wall time on a DST transition, rather than silently shifting.
  if(date.getHours()!==Number(m[1])||date.getMinutes()!==Number(m[2]))throw new Error("That local time does not exist on this date.");
  return date.toISOString();
}
/** Present due cards one at a time. Do not claim the next card before the
 * current one is dismissed; a durable claim otherwise hides it on reload. */
export function nextUnclaimedReminder(tasks:Task[], nowMs:number, hasActiveCard:boolean, claimInFlight:boolean):Task|undefined{
  if(hasActiveCard||claimInFlight)return undefined;
  return tasks.filter(t=>isActive(t)&&t.dueAt&&dateMs(t.dueAt)<=nowMs&&t.alertedDueAt!==t.dueAt)
    .sort((a,b)=>dateMs(a.dueAt)-dateMs(b.dueAt))[0];
}
export function dueLabel(dueAt:string):string{
  return new Date(dueAt).toLocaleString(undefined,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
}
export function createQueue(){
  let tail:Promise<unknown>=Promise.resolve();
  return <T>(work:()=>Promise<T>):Promise<T>=>{
    const next=tail.then(work,work);tail=next.then(()=>undefined,()=>undefined);return next;
  };
}
export function parseTasks(raw:string|null):Task[]{
  if(raw===null)return [];
  const parsed:unknown=JSON.parse(raw);
  if(!Array.isArray(parsed)||parsed.some(t=>!t||typeof t.id!=="string"||typeof t.title!=="string"||typeof t.category!=="string"||typeof t.time!=="string"||typeof t.createdAt!=="string"||!["pending","done","skipped","snoozed"].includes(t.status)))throw new Error("Saved reminders are unreadable. No records were overwritten.");
  if(parsed.some(t=>t.dueAt!=null&&(typeof t.dueAt!=="string"||!Number.isFinite(Date.parse(t.dueAt)))||t.notificationId!=null&&typeof t.notificationId!=="string"))throw new Error("Saved reminder schedule is unreadable.");
  if(new Set(parsed.map(t=>t.id)).size!==parsed.length)throw new Error("Saved reminder IDs are duplicated. No records were overwritten.");
  return parsed;
}
export function createReminderStore(storage:Storage,notifications:NotificationAdapter,now:()=>Date=()=>new Date(),id:()=>string=()=>Date.now().toString(36)+"-"+Math.random().toString(36).slice(2)){
  const queue=createQueue();
  const read=async()=>parseTasks(await storage.getItem(TASKS_KEY));
  const write=async(tasks:Task[])=>storage.setItem(TASKS_KEY,JSON.stringify(tasks));
  async function applySchedule(tasks:Task[],task:Task,ask:boolean):Promise<Task>{
    if(!task.dueAt)return task;
    let result:ScheduleResult;
    try{result=await notifications.schedule(task,ask);}catch{result={status:"failed"};}
    if(result.status==="scheduled"&&!result.id)result={status:"failed"};
    const updated={...task,notificationId:result.id??null,scheduleStatus:result.status};
    try{await write(tasks.map(t=>t.id===task.id?updated:t));}
    catch{if(result.id)try{await notifications.cancel(result.id);}catch{}return task;}
    return updated;
  }
  async function cancelTask(id:string|null|undefined){
    if(id)await notifications.cancel(id);
  }
  return {
    loadTasks:()=>queue(read),
    addTask:(input:Omit<Task,"id"|"status"|"createdAt"|"notificationId"|"scheduleStatus"|"dueAt">)=>queue(async()=>{
      if(!input.title.trim())throw new Error("A title is required.");
      const tasks=await read();const dueAt=nextLocalDue(input.time,now());
      const task:Task={...input,title:input.title.trim(),id:id(),createdAt:now().toISOString(),status:"pending",dueAt,time:dueAt?dueLabel(dueAt):"—",notificationId:null,scheduleStatus:dueAt?"pending":"none"};
      if(tasks.some(t=>t.id===task.id))throw new Error("Duplicate reminder ID. Try again.");
      const updated=[...tasks,task];await write(updated);
      // A task exists durably before the OS request; failures remain visible.
      return applySchedule(updated,task,true);
    }),
    updateTaskStatus:(taskId:string,status:"done"|"skipped")=>queue(async()=>{
      const tasks=await read();const old=tasks.find(t=>t.id===taskId);if(!old)throw new Error("Reminder not found.");
      // Cancel before changing durable state; a cancel failure is visible and retryable.
      await cancelTask(old.notificationId);
      const task:Task={...old,status,notificationId:null,scheduleStatus:"none"};
      await write(tasks.map(t=>t.id===taskId?task:t));return task;
    }),
    snoozeTask:(taskId:string)=>queue(async()=>{
      const tasks=await read();const old=tasks.find(t=>t.id===taskId);if(!old||!isActive(old))throw new Error("Active reminder not found.");
      await cancelTask(old.notificationId);
      const dueAt=new Date(now().getTime()+10*60*1000).toISOString();
      const task:Task={...old,status:"snoozed",dueAt,time:dueLabel(dueAt),notificationId:null,scheduleStatus:"pending"};
      const updated=tasks.map(t=>t.id===taskId?task:t);await write(updated);
      return applySchedule(updated,task,true);
    }),
    deleteTask:(taskId:string)=>queue(async()=>{
      const tasks=await read(),old=tasks.find(t=>t.id===taskId);
      if(!old)return;await cancelTask(old.notificationId);await write(tasks.filter(t=>t.id!==taskId));
    }),
    claimForegroundAlert:(taskId:string,dueAt:string)=>queue(async()=>{
      const tasks=await read(),old=tasks.find(t=>t.id===taskId);
      if(!old||!isActive(old)||old.dueAt!==dueAt||old.alertedDueAt===dueAt||dateMs(dueAt)>now().getTime())return null;
      const claimed:Task={...old,alertedDueAt:dueAt};
      await write(tasks.map(t=>t.id===taskId?claimed:t));
      return claimed;
    }),
    reconcile:()=>queue(async()=>{
      let tasks=await read();
      const scheduled=await notifications.list();
      // A crash between OS scheduling and persisting its ID must not leave a duplicate.
      for(const n of scheduled){
        const owner=tasks.find(t=>t.id===n.taskId);
        if(!owner||!isActive(owner)||owner.dueAt!==n.dueAt||owner.notificationId!==n.id)await notifications.cancel(n.id);
      }
      for(const old of tasks){
        if(!isActive(old)||!old.dueAt)continue;
        if(dateMs(old.dueAt)<=now().getTime()){
          if(old.notificationId&&scheduled.some(n=>n.id===old.notificationId))await cancelTask(old.notificationId);
          const expired:Task={...old,notificationId:null,scheduleStatus:"expired"};
          tasks=tasks.map(t=>t.id===old.id?expired:t);await write(tasks);continue;
        }
        if(!scheduled.some(n=>n.id===old.notificationId&&n.taskId===old.id&&n.dueAt===old.dueAt)){
          const pending:Task={...old,notificationId:null,scheduleStatus:"pending"};
          tasks=tasks.map(t=>t.id===old.id?pending:t);await write(tasks);
          const updated=await applySchedule(tasks,pending,false);
          tasks=tasks.map(t=>t.id===old.id?updated:t);
        }
      }
      return tasks;
    }),
    logEmotion:(log:EmotionLog)=>queue(async()=>{
      const raw=await storage.getItem(EMOTION_KEY);const logs:unknown=raw===null?[]:JSON.parse(raw);
      if(!Array.isArray(logs))throw new Error("Saved mood records are unreadable.");
      await storage.setItem(EMOTION_KEY,JSON.stringify([...logs,log]));
    }),
    loadEmotionLogs:()=>queue(async()=>{
      const raw=await storage.getItem(EMOTION_KEY);const logs:unknown=raw===null?[]:JSON.parse(raw);
      if(!Array.isArray(logs))throw new Error("Saved mood records are unreadable.");return logs as EmotionLog[];
    })
  };
}
