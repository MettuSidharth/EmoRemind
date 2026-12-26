import test from "node:test";
import assert from "node:assert/strict";
import {createReminderStore,nextUnclaimedReminder,TASKS_KEY,EMOTION_KEY} from "../src/core/reminderCore.ts";
import {createSpeechController} from "../src/core/speechController.ts";

function fixture(web=false) {
  const data=new Map(),os=new Map();
  let current=new Date("2026-12-25T09:00:00"),id=0,nid=0;
  const storage={getItem:async k=>data.get(k)??null,setItem:async(k,v)=>{data.set(k,v);}};
  const adapter={
    async schedule(t){if(web)return {status:"foreground-only"};const id="n"+(++nid);os.set(id,{id,taskId:t.id,dueAt:t.dueAt});return {status:"scheduled",id};},
    async cancel(id){os.delete(id);},
    async list(){return [...os.values()]}
  };
  const create=()=>createReminderStore(storage,adapter,()=>current,()=>"t"+(++id));
  return {storage,data,os,adapter,create,now:()=>current,advance:ms=>current=new Date(current.getTime()+ms)};
}

test("1000 concurrent varied reminders, mixed completion/skip/snooze/delete, restart and repair",async()=>{
  const f=fixture(),s=f.create(),categories=["Study","Fitness","Work","Family","Health"];
  const count=1000,tasks=await Promise.all(Array.from({length:count},(_,i)=>s.addTask({title:"review "+i,category:categories[i%5],time:i%10===0?"":"10:"+String(i%60).padStart(2,"0")})));
  assert.equal(new Set(tasks.map(t=>t.id)).size,count);
  assert.equal((await s.loadTasks()).length,count);
  assert.equal(f.os.size,900);
  const tasksByStatus={done:0,skipped:0,snoozed:0,deleted:0,unchanged:0};
  await Promise.all(tasks.map((t,i)=>{
    switch(i%5){
      case 0: tasksByStatus.done++;return s.updateTaskStatus(t.id,"done");
      case 1: tasksByStatus.skipped++;return s.updateTaskStatus(t.id,"skipped");
      case 2: tasksByStatus.snoozed++;return s.snoozeTask(t.id);
      case 3: tasksByStatus.deleted++;return s.deleteTask(t.id);
      default: tasksByStatus.unchanged++;return Promise.resolve();
    }
  }));
  const reopened=f.create();
  let saved=await reopened.loadTasks();
  assert.equal(saved.length,800);
  for(const key of ["done","skipped","snoozed","pending"])assert.equal(saved.filter(t=>t.status===key).length,200);
  assert.equal(f.os.size,400);
  // Force a missing notification plus an orphan; restart must restore validity.
  const missing=[...f.os.keys()].slice(0,10);missing.forEach(id=>f.os.delete(id));
  f.os.set("orphan",{id:"orphan",taskId:"unknown",dueAt:tasks[0].dueAt??""});
  saved=await reopened.reconcile();
  assert.equal(f.os.size,400);
  assert(!f.os.has("orphan"));
  const pending=saved.filter(t=>t.status==="pending"||t.status==="snoozed");
  assert.equal(pending.length,400);
  for(const t of pending)assert.equal(f.os.get(t.notificationId)?.taskId,t.id);
  for(const t of saved.filter(t=>["done","skipped"].includes(t.status)))assert.equal(t.notificationId,null);
  await Promise.all(pending.map((t,i)=>reopened.logEmotion({taskId:t.id,emotion:i%2?"calm":"neutral",note:"review",timestamp:f.now().toISOString()})));
  assert.equal((await f.create().loadEmotionLogs()).length,400);
});

test("100 same-minute reminders are presented one at a time and claimed once",async()=>{
  const f=fixture(true),s=f.create();
  const tasks=await Promise.all(Array.from({length:100},(_,i)=>s.addTask({title:"due "+i,category:"Study",time:"10:00"})));
  f.advance(3600000);
  let displayed=[];
  for(let i=0;i<tasks.length;i++){
    const saved=await s.loadTasks(),due=nextUnclaimedReminder(saved,f.now().getTime(),false,false);
    assert(due);
    assert.equal(nextUnclaimedReminder(saved,f.now().getTime(),true,false),undefined);
    assert.equal(nextUnclaimedReminder(saved,f.now().getTime(),false,true),undefined);
    const claimed=await s.claimForegroundAlert(due.id,due.dueAt);
    assert(claimed);
    assert.equal(await s.claimForegroundAlert(due.id,due.dueAt),null);
    displayed.push(claimed.id);
  }
  assert.equal(new Set(displayed).size,100);
  assert.equal(nextUnclaimedReminder(await f.create().loadTasks(),f.now().getTime(),false,false),undefined);
});

test("oldest first among multiple due times, then skip resolved/claimed/future reminders",async()=>{
  const f=fixture(true),s=f.create();
  const future=await s.addTask({title:"future",category:"Work",time:"12:00"});
  const later=await s.addTask({title:"later",category:"Study",time:"10:30"});
  const earlier=await s.addTask({title:"earlier",category:"Study",time:"10:00"});
  f.advance(5400000);
  assert.equal(nextUnclaimedReminder(await s.loadTasks(),f.now().getTime(),false,false)?.id,earlier.id);
  await s.updateTaskStatus(earlier.id,"done");
  assert.equal(nextUnclaimedReminder(await s.loadTasks(),f.now().getTime(),false,false)?.id,later.id);
  await s.claimForegroundAlert(later.id,later.dueAt);
  assert.equal(nextUnclaimedReminder(await s.loadTasks(),f.now().getTime(),false,false),undefined);
  assert((await s.loadTasks()).some(t=>t.id===future.id&&t.status==="pending"));
});

test("500 late speech attempts after stop, mute and leave never play",async()=>{
  const spoken=[],c=createSpeechController({stop(){},speak(t){spoken.push(t)}});c.activate();
  for(let i=0;i<500;i++){
    c.activate();c.setEnabled(true);
    const token=c.token();
    if(i%3===0)c.stop();else if(i%3===1)c.setEnabled(false);else c.deactivate();
    assert.equal(await c.speak("late "+i,token,{language:"en-IN",pitch:1,rate:1}),false);
  }
  assert.equal(spoken.length,0);
  c.activate();c.setEnabled(true);assert.equal(await c.speak("valid",c.token(),{language:"en-IN",pitch:1,rate:1}),true);
  assert.deepEqual(spoken,["valid"]);
});
