type SpeechOptions={language:string;pitch:number;rate:number};
type SpeechAdapter={stop:()=>void|Promise<void>;speak:(text:string,options:SpeechOptions)=>void|Promise<void>};
export function createSpeechController(adapter:SpeechAdapter){
  let epoch=0;let active=false;let enabled=true;
  function invalidate(){epoch++;try{void Promise.resolve(adapter.stop()).catch(()=>{});}catch{}}
  return {
    activate(){active=true;},
    deactivate(){active=false;invalidate();},
    setEnabled(value:boolean){enabled=value;if(!value)invalidate();},
    token(){return ++epoch;},
    isCurrent(token:number){return active&&token===epoch;},
    async speak(text:string,token:number,options:SpeechOptions){
      if(!active||!enabled||token!==epoch)return false;
      try{await adapter.stop();}catch{return false;}
      if(!active||!enabled||token!==epoch)return false;
      await adapter.speak(text,options);return true;
    },
    stop(){invalidate();}
  }
}
