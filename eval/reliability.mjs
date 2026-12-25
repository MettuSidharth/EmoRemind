import assert from "node:assert/strict";
import { createReminderStore } from "../src/core/reminderCore.ts";
import { createSpeechController } from "../src/core/speechController.ts";
import {writeFile} from "node:fs/promises";
const turns=[];
for(let iteration=1;iteration<=5;iteration++){
 const data=new Map(),os=new Map();let i=0,n=0;
 const storage={async getItem(k){await new Promise(r=>setTimeout(r,1));return data.get(k)??null},async setItem(k,v){await new Promise(r=>setTimeout(r,1));data.set(k,v)}};
 const adapter={async schedule(t){const id="n"+(++n);os.set(id,{id,taskId:t.id,dueAt:t.dueAt});return {status:"scheduled",id}},async cancel(id){os.delete(id)},async list(){return [...os.values()]}};
 const now=()=>new Date(2026,11,25,9);
 const store=createReminderStore(storage,adapter,now,()=>"t"+(++i));
 const start=performance.now();
 const all=await Promise.all(Array.from({length:100},(_,k)=>store.addTask({title:"Fictional reminder "+k,category:"Study",time:"10:30"})));
 const loaded=await store.loadTasks();assert.equal(loaded.length,100);assert.equal(new Set(loaded.map(t=>t.id)).size,100);assert.equal(os.size,100);
 await Promise.all(all.map((t,k)=>k<50?store.updateTaskStatus(t.id,"done"):k<75?store.snoozeTask(t.id):store.deleteTask(t.id)));
 const final=await store.loadTasks();const actual=final.filter(t=>t.status==="snoozed");assert.equal(final.length,75);assert.equal(final.filter(t=>t.status==="done").length,50);assert.equal(actual.length,25);assert.equal(os.size,25);
 assert(actual.every(t=>os.has(t.notificationId)&&Date.parse(t.dueAt)-now().getTime()===600000));
 const before=os.size;await store.reconcile();assert.equal(os.size,before);
 let spoken=0;const speech=createSpeechController({stop:()=>{},speak:()=>spoken++});speech.activate();
 const pending=Array.from({length:100},()=>speech.token());speech.deactivate();
 for(const t of pending)await speech.speak("late",t,{language:"en-IN",pitch:1,rate:1});
 assert.equal(spoken,0);
 turns.push({iteration,submitted:100,persisted_after_add:100,unique_ids:100,completed:50,snoozed:25,deleted:25,final_records:75,active_mock_notifications:25,orphan_or_duplicate_mock_notifications:0,late_speech_attempts:100,stale_speech_starts:spoken,elapsed_with_mock_delays_ms:Math.round(performance.now()-start)});
}
const result={source_kind:"deterministic_mock_storage_scheduler_and_speech",runs:turns,limitations:"No physical device, OS notification delivery, human voice quality or real-world productivity outcome measured. Elapsed time uses artificial storage delays."};
await writeFile("eval/reliability_results.json",JSON.stringify(result,null,2)+"\n");console.log(result);
