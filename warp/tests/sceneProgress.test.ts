import { check } from "./harness.ts";
import { nextPace, perceived, ready, recentDialogue } from "../src/engine/conversation.ts";
import { chooseInScene, sceneChoices } from "../src/engine/sceneChoices.ts";
import { newGame, rollback } from "../src/engine/state.ts";
import { momentsOf, openMoment, playMoment } from "../src/engine/moments.ts";
import { runTurn } from "../src/engine/turn.ts";
import { setOwnerContext, setVoiceContext, voiceContextNow } from "../src/llm.ts";
import { keepLine, voiceBrief } from "../src/engine/yourvoice.ts";
import { setApiKey } from "../src/config.ts";

const g=globalThis as unknown as Record<string,unknown>;
const old={fetch:g.fetch,localStorage:g.localStorage,location:g.location};
const voice=voiceContextNow();
const store: Record<string,string>={};
g.localStorage={getItem:(k:string)=>store[k]??null,setItem:(k:string,v:string)=>{store[k]=v;}};
g.location??={origin:"http://test"};
setApiKey("sk-test");
setOwnerContext("Secret family plan: VIOLET-HARBOR");
setVoiceContext("Secret writing: VIOLET-HARBOR");
const s=newGame({seed:"talk",starting_slaves:4} as never);
const [p,other]=Object.values(s.people).filter(x=>x.status==="owned" && x.age>=18);
s.models.narrator_model="deepseek/test";
s.models.history_window=3;
p.body.voice=1;
p.health.energy=75;
p.persona.interests=["restoring antique harpsichords"];
p.persona.fetishes=[{name:"praise",strength:85,known:true}];
s.scene.present=[p.id];
s.scene.time="Week 1, Monday 09:00";
const mid=openMoment(s,{person:p.id,title:"A visit",source:"encounter",happened:"She arrives.",ready:true});
const m=momentsOf(s).find(x=>x.id===mid)!;
const calls:string[]=[];
let answer="";
g.fetch=async (_url:string, init:{body:string})=>{
  const data=JSON.parse(init.body);
  calls.push(data.messages.map((x:{content:string})=>x.content).join("\n"));
  const content=init.body.includes("You are the Bookkeeper") ? "{}" : answer;
  return new Response(JSON.stringify({choices:[{message:{content}}],usage:{prompt_tokens:1,completion_tokens:1}}),{status:200});
};
const secret="VIOLET-HARBOR";
keepLine(s,"We will sail together tomorrow to VIOLET-HARBOR and you are to tell nobody.",[],[other.id]);
check("samples stay with their original audience",!voiceBrief(s,[p.id]).includes(secret) && voiceBrief(s,[other.id]).includes(secret));
check("an unspoken admission is private while an ordinary denial is audible",
  perceived("I don't know. I don't mention that I saw his children.").trim()==="I don't know.");
const history=recentDialogue([
  {role:"scene",text:"She taps the counter."},{role:"scene",text:"Invented cousin",disputed:true},
  {role:"you",text:"Why?"},{role:"scene",text:"She taps the counter."}]);
check("repeated business appears once and disputed material stays out",history.split("taps").length===2 && !history.includes("cousin"));

let ok=true, first=0, cues=0, peak=0;
for (let i=1;i<=36;i++) {
  const start=calls.length;
  answer=JSON.stringify({say:"I need time to decide.\n\nCould we try the other shift first?",pending:"try the other shift",aim:"avoid being late"});
  const r=await playMoment(s,mid,"How would that work? [private: VIOLET-HARBOR]");
  const prompt=calls[start];
  ok=ok && r.ok && r.prose.includes("\n\n") && !r.prose.includes("avoid being late") && !prompt.includes("harpsichords");
  if (i===2) check("a private intention and an open choice carry separately",prompt.includes("avoid being late") && prompt.includes("try the other shift"));
  if(prompt.includes("within her power")) cues++;
  peak=Math.max(peak,prompt.split("Could we try").length-1);
  if (sceneChoices(s,p,m) && !first) first=i;
  if(i===3) {
    const before=s.scene.time;
    const result=chooseInScene(s,p.id,"break",mid);
    check("an hour off changes time and energy and survives in the conversation",!!result && m.log.at(-1)?.text===result && s.scene.time!==before && p.health.energy===80);
    check("the decision is undoable and cannot be spent twice",rollback(structuredClone(s))?.scene.time===before && !chooseInScene(s,p.id,"break",mid));
  }
}
check("36 question-ending replies stay long and keep irrelevant hobbies out",ok);
check("questions cannot prevent an early decision or later action cues",first===3 && cues>=30 && !!sceneChoices(s,p,m) && !sceneChoices(s,p,m)?.canRest,[first,cues]);
check("long chats retain their start and bound repeated text",m.log.length<=40 && m.log[0].text==="She arrives." && peak<=1,peak);
check("private instructions and other scenes stay out of both calls",!calls.some(x=>x.includes(secret)));
check("the private preference remains available throughout",calls.at(-2)?.includes("praise")===true);
check("conversation time actually passes",s.scene.time==="Week 1, Monday 13:00",s.scene.time);
s.asks=[{id:"test-rest",person:p.id,kind:"comfort",text:"I want a week off.",gain:3,loss:1,week:s.arcology.week,payload:{kind:"rest"}}];
check("player can leave a decision unanswered",!chooseInScene(s,p.id,"later",mid) && !ready(m.pace) && s.asks.length===1);
for(let i=0;i<5;i++)m.pace=nextPace(s,p,m.pace,{canon_add:["another detail"]},undefined,m.arrivalLocation);
check("even constant bookkeeping does not hide decisions",ready(m.pace));
check("a stale request cannot answer a different one",!chooseInScene(s,p.id,"yes",mid,"old") && s.asks.length===1);
const granted=chooseInScene(s,p.id,"yes",mid,"test-rest");
check("accepting changes the actual assignment and clears the pending choice",!!granted && p.assignment==="rest" && !s.asks.length && !m.pace && !m.agenda);
answer="You consider VIOLET-HARBOR.";
calls.length=0;
await runTurn(s,secret,"think");
check("private thought has no bookkeeping call",calls.length===1);
calls.length=0;
answer=JSON.stringify({say:"Could I talk to you?",pending:"discuss the shift"});
await runTurn(s,"Good morning. [private: VIOLET-HARBOR]","say");
answer=JSON.stringify({say:"I want the morning shift."});
await runTurn(s,"What about?","say");
check("the main scene remembers a pending question without revealing thoughts",calls.at(-2)?.includes("discuss the shift")===true && !calls.some(x=>x.includes(secret)));
await runTurn(s,"When would you start?","say");
check("the main scene offers the same exits",!!sceneChoices(s,p));
s.events=[{person:p.id,id:"pending-scene",kind:"dynamic",week:s.arcology.week,severity:"minor",
  seed:"She is waiting for an answer.",options:[{id:"0:kindness",label:"Thank her"}]}];
check("the pending event takes priority over a new request",!!sceneChoices(s,p)?.event && !sceneChoices(s,p)?.canAsk);
const select={event:"pending-scene",option:"0:kindness"};
const done=chooseInScene(s,p.id,select);
check("one click resolves the real event once and leaves a continuing scene",!!done && s.history.at(-1)?.prose===done &&
  !s.events.length && !chooseInScene(s,p.id,select) && s.scene.present[0]===p.id);
answer=JSON.stringify({act:"She goes back to work."});
const moved=await playMoment(s,mid,"Continue.");
check("letting her act can advance the scene without another speech",moved.prose==="She goes back to work.",moved.prose);
for(let i=0;i<3;i++)s.scene.pace=nextPace(s,p,s.scene.pace,null);
s.scene.present=[other.id];
check("a cast change cannot inherit the choice",!sceneChoices(s,other));

setOwnerContext("");
setVoiceContext(voice);
for(const [key,value] of Object.entries(old)) if(value===undefined)delete g[key];else g[key]=value;
