import test from "node:test";
import assert from "node:assert/strict";
import {createReminderStore,nextLocalDue,parseTasks,TASKS_KEY,EMOTION_KEY} from "../src/core/reminderCore.ts";
import {createSpeechController} from "../src/core/speechController.ts";

function fixture(){
 const m=new Map();let count=0,now=new Date(2026,11,25,9,0),failWrite=false,failCancel=false,failSchedule=false,allow=true,web=false;
 const os=new Map(),calls=[];
 const storage={async getItem(k){return m.get(k)??null},async setItem(k,v){if(failWrite)throw new Error("disk error");m.set(k,v)}};
 const notif={async schedule(t,ask){calls.push(["schedule",t.id,ask]);if(failSchedule)throw Error("notification error");if(web)return {status:"foreground-only"};if(!allow)return {status:"denied"};const id="n"+(++count);os.set(id,{id,taskId:t.id,dueAt:t.dueAt});return {status:"scheduled",id}},async cancel(id){calls.push(["cancel",id]);if(failCancel)throw Error("cancel error");os.delete(id)},async list(){return [...os.values()]}};
 let sequence=0;
 const store=createReminderStore(storage,notif,()=>now,()=>"t"+(++sequence));
 const input=(title="Study",time="10:00")=>({title,category:"Study",time});
 return {store,m,os,calls,storage,notif,input,advance(ms){now=new Date(now.getTime()+ms)},failWrite(v){failWrite=v},failCancel(v){failCancel=v},failSchedule(v){failSchedule=v},allow(v){allow=v},web(v){web=v},now:()=>now};
}
test("later local time today; passed time tomorrow; blank unscheduled",()=>{
 const now=new Date(2026,11,25,9,0);
 assert.equal(new Date(nextLocalDue("10:15",now)).getDate(),25);
 assert.equal(new Date(nextLocalDue("08:15",now)).getDate(),26);
 assert.equal(nextLocalDue("",now),null);
 assert.throws(()=>nextLocalDue("25:10",now));
 assert.throws(()=>nextLocalDue("07:65",now));
});
test("concurrent saves are serialized and unique",async()=>{
 const f=fixture();await Promise.all(Array.from({length:30},(_,i)=>f.store.addTask(f.input("Task "+i,""))));
 const loaded=await f.store.loadTasks();assert.equal(loaded.length,30);assert.equal(new Set(loaded.map(x=>x.id)).size,30);
});
test("storage failure does not report success or schedule",async()=>{
 const f=fixture();f.failWrite(true);await assert.rejects(f.store.addTask(f.input()));assert.equal(f.os.size,0);assert.equal((await f.store.loadTasks()).length,0);
 f.failWrite(false);await f.store.addTask(f.input());assert.equal(f.os.size,1);
});
test("malformed durable records not overwritten",async()=>{
 const f=fixture();f.m.set(TASKS_KEY,"broken");await assert.rejects(f.store.addTask(f.input()));assert.equal(f.m.get(TASKS_KEY),"broken");
});
test("legacy records remain readable without fabricated schedule",()=>{
 const legacy={id:"old",title:"Old task",category:"Study",time:"7 AM",status:"pending",createdAt:new Date().toISOString()};
 assert.deepEqual(parseTasks(JSON.stringify([legacy])),[legacy]);
});
test("add creates persistent due time and matching notification ID",async()=>{
 const f=fixture();const t=await f.store.addTask(f.input());assert.equal(t.scheduleStatus,"scheduled");
 assert.equal(f.os.get(t.notificationId).dueAt,t.dueAt);assert.deepEqual((await f.store.loadTasks())[0],t);
});
test("denied notification permission preserves task and reports denied",async()=>{
 const f=fixture();f.allow(false);const t=await f.store.addTask(f.input());assert.equal(t.scheduleStatus,"denied");assert.equal(f.os.size,0);assert.equal((await f.store.loadTasks()).length,1);
});
test("notification failure keeps task visibly unscheduled",async()=>{
 const f=fixture();f.failSchedule(true);const t=await f.store.addTask(f.input());assert.equal(t.scheduleStatus,"failed");assert.equal(t.notificationId,null);assert.equal((await f.store.loadTasks()).length,1);
});
test("web reminder is explicitly foreground-only",async()=>{
 const f=fixture();f.web(true);const t=await f.store.addTask(f.input());assert.equal(t.scheduleStatus,"foreground-only");assert.equal(f.os.size,0);
});
test("snooze cancels old notification and creates ten-minute due time",async()=>{
 const f=fixture();const t=await f.store.addTask(f.input());const s=await f.store.snoozeTask(t.id);
 assert.equal(s.status,"snoozed");assert.equal(Date.parse(s.dueAt)-f.now().getTime(),600000);assert.notEqual(s.notificationId,t.notificationId);assert.equal(f.os.size,1);assert(!f.os.has(t.notificationId));
});
for(const status of ["done","skipped"]){
 test(status+" cancels the alert and persists terminal state",async()=>{
  const f=fixture();const t=await f.store.addTask(f.input());await f.store.updateTaskStatus(t.id,status);
  assert.equal(f.os.size,0);assert.equal((await f.store.loadTasks())[0].status,status);
 });
}
test("deletion cancels alert and removes durable record",async()=>{
 const f=fixture();const t=await f.store.addTask(f.input());await f.store.deleteTask(t.id);assert.equal(f.os.size,0);assert.equal((await f.store.loadTasks()).length,0);
});
test("cancellation failure keeps existing state instead of false success",async()=>{
 const f=fixture();const t=await f.store.addTask(f.input());f.failCancel(true);await assert.rejects(f.store.updateTaskStatus(t.id,"done"));assert.equal((await f.store.loadTasks())[0].status,"pending");assert.equal(f.os.size,1);
});
test("reconcile recreates missing notification without permission prompt",async()=>{
 const f=fixture();const t=await f.store.addTask(f.input());f.os.clear();const result=await f.store.reconcile();
 assert.equal(result[0].scheduleStatus,"scheduled");assert.notEqual(result[0].notificationId,t.notificationId);assert.equal(f.calls.at(-1)[2],false);
});
test("reconcile cancels orphan and duplicate notification records",async()=>{
 const f=fixture();const t=await f.store.addTask(f.input());f.os.set("duplicate",{id:"duplicate",taskId:t.id,dueAt:t.dueAt});f.os.set("orphan",{id:"orphan",taskId:"missing",dueAt:t.dueAt});
 await f.store.reconcile();assert.deepEqual([...f.os.keys()],[t.notificationId]);
});
test("reconcile marks overdue alerts without silently scheduling tomorrow",async()=>{
 const f=fixture();await f.store.addTask(f.input());f.advance(3600001);const [t]=await f.store.reconcile();assert.equal(t.scheduleStatus,"expired");assert.equal(f.os.size,0);
});
test("concurrent mood logs are preserved",async()=>{
 const f=fixture();await Promise.all(Array.from({length:12},(_,i)=>f.store.logEmotion({taskId:"t"+i,emotion:"neutral",note:"",timestamp:f.now().toISOString()})));assert.equal((await f.store.loadEmotionLogs()).length,12);
});
test("speech stops on close and ignores stale asynchronous response",async()=>{
 let spoken=[],stops=0;const c=createSpeechController({stop:()=>{stops++},speak:t=>spoken.push(t)});
 c.activate();const token=c.token();c.deactivate();assert.equal(await c.speak("late",token,{language:"en-IN",pitch:1,rate:1}),false);assert.equal(spoken.length,0);assert(stops>0);
});
test("speech rechecks epoch after asynchronous stop",async()=>{
 let release;let spoken=[];const c=createSpeechController({stop:()=>new Promise(r=>{release=r}),speak:t=>spoken.push(t)});
 c.activate();const token=c.token(),pending=c.speak("obsolete",token,{language:"en-IN",pitch:1,rate:1});
 const firstRelease=release;c.deactivate();firstRelease();assert.equal(await pending,false);assert.equal(spoken.length,0);
});
test("muting prevents speech until enabled again",async()=>{
 let spoken=[];const c=createSpeechController({stop:()=>{},speak:t=>spoken.push(t)});
 c.activate();c.setEnabled(false);assert.equal(await c.speak("muted",c.token(),{language:"en-IN",pitch:1,rate:1}),false);
 c.setEnabled(true);assert.equal(await c.speak("new",c.token(),{language:"en-IN",pitch:1,rate:1}),true);assert.deepEqual(spoken,["new"]);
});
test("new token supersedes earlier speech request",async()=>{
 let spoken=[];const c=createSpeechController({stop:()=>{},speak:t=>spoken.push(t)});
 c.activate();const old=c.token(),newest=c.token();
 assert.equal(await c.speak("old",old,{language:"en-IN",pitch:1,rate:1}),false);
 assert.equal(await c.speak("newest",newest,{language:"en-IN",pitch:1,rate:1}),true);assert.deepEqual(spoken,["newest"]);
});
test("foreground alert claim is durable and exactly once across concurrent ticks",async()=>{
 const f=fixture();f.web(true);const task=await f.store.addTask(f.input());f.advance(3600000);
 const result=await Promise.all(Array.from({length:10},()=>f.store.claimForegroundAlert(task.id,task.dueAt)));
 assert.equal(result.filter(Boolean).length,1);
 const reopened=createReminderStore(f.storage,f.notif,f.now);
 assert.equal(await reopened.claimForegroundAlert(task.id,task.dueAt),null);
});
test("old foreground claim cannot fire after snooze",async()=>{
 const f=fixture();f.web(true);const t=await f.store.addTask(f.input());f.advance(3600000);
 const snoozed=await f.store.snoozeTask(t.id);assert.equal(await f.store.claimForegroundAlert(t.id,t.dueAt),null);
 assert.equal(await f.store.claimForegroundAlert(t.id,snoozed.dueAt),null);
 f.advance(600000);assert(await f.store.claimForegroundAlert(t.id,snoozed.dueAt));
});
test("permission can be granted later without duplicate notification",async()=>{
 const f=fixture();f.allow(false);const t=await f.store.addTask(f.input());assert.equal(t.scheduleStatus,"denied");f.allow(true);
 const [saved]=await f.store.reconcile();assert.equal(saved.scheduleStatus,"scheduled");assert.equal(f.os.size,1);
 await f.store.reconcile();assert.equal(f.os.size,1);
});
test("failure persisting notification ID cancels the external alert and keeps task pending",async()=>{
 const f=fixture();const original=f.notif.schedule;f.notif.schedule=async(...args)=>{const result=await original(...args);f.failWrite(true);return result};
 const t=await f.store.addTask(f.input());assert.equal(t.scheduleStatus,"pending");assert.equal(f.os.size,0);assert.equal((await f.store.loadTasks())[0].scheduleStatus,"pending");
});
test("stored invalid due timestamp is rejected, not overwritten",()=>{
 const t={id:"old",title:"Old",category:"Study",time:"10:00",status:"pending",createdAt:"2026-12-25T09:00:00Z",dueAt:"not a date"};
 assert.throws(()=>parseTasks(JSON.stringify([t])));
});
test("parent and friend messages are distinct offline styles",async()=>{
 const {generateAIMessage}=await import("../src/services/aiService.ts");
 const options={situation:"welcome",userName:"Tester",timeOfDay:"morning"};
 const messages=await Promise.all(["dad","mom","friend"].map(persona=>generateAIMessage({...options,persona})));
 assert.equal(new Set(messages).size,3);assert(messages.every(m=>m.includes("Tester")));
});
