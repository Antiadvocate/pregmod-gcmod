import { choicesOf, resolveAny } from "./living";
import { throughHer } from "./share";
import type { Person, SaveState } from "./types";
import type { Moment } from "./moments";
import { noteMoment } from "./moments";
import { advanceClock } from "./turn";
import { currentPace, ready } from "./conversation";
import { generateAsk, grantAsk, refuseAsk } from "./asks";
import { hasPending } from "./pending";
import { initiativeBlock, onHold } from "./pursuits";
import { brief } from "./agreements";
import { snapshot } from "./state";
import { chronicle } from "./chronicle";
import { refresh } from "./obedience";

export function sceneChoices(s:SaveState, p:Person, m?:Moment) {
  const scene = m ?? s.scene;
  if (m ? !m.open || m.person!==p.id || m.others?.length :
      s.scene.present.length!==1 || s.scene.present[0]!==p.id) return;
  if (!ready(currentPace(s,p,scene.pace,m?.arrivalLocation)) || ["dead","sold"].includes(p.status)) return;
  const ask = s.asks?.find(a=>a.person===p.id && !a.answered);
  // Shared encounters and government or reign decisions have their own cast
  // and resolution screens. Only offer this person's standalone event here.
  const event = !ask && s.events.find(e=>e.person===p.id && !e.other && e.kind!=="gov" &&
    !e.kind.startsWith("reign_") && choicesOf(e).length);
  const canAsk = !ask && !hasPending(s,p.id) && !initiativeBlock(s,p) && !brief(p) &&
    !onHold(s,p) && !p.pursuit?.stopped && p.counters.sceneRequest !== s.arcology.week;
  const canRest = (p.status==="owned" || p.status==="indentured") && !p.governs &&
    p.counters.sceneBreak !== s.arcology.week && !/Sunday 23:/.test(s.scene.time);
  return {ask,event,canAsk,canRest};
}

type Choice = "later" | "ask" | "break" | "yes" | "no" | {event:string;option:string};

// A decision is made through the same save and request queue as the household
// screen. A stale button must never spend twice or answer a replacement request.
export function chooseInScene(s:SaveState, id:string, choice:Choice, momentId?:string, askId?:string) {
  const p=s.people[id], m=momentId ? s.moments?.find(x=>x.id===momentId) : undefined;
  if (!p || (momentId && !m)) return;
  const options=sceneChoices(s,p,m);
  if (!options) return;
  const scene=m ?? s.scene;
  if (choice==="later") {
    if (scene.pace) scene.pace={...scene.pace,idle:0,turns:0};
    return;
  }
  const {ask,canAsk,canRest}=options;
  let text: string;
  if (typeof choice==="object") {
    const e=options.event;
    if (!e || e.id!==choice.event) return;
    const choices=choicesOf(e);
    const selected=choices.find(o=>o.id===choice.option);
    if (!selected) return;
    snapshot(s);
    const via=e.proposal ? {id:selected.id,line:""} : throughHer(s,"people",selected,choices);
    text=[e.seed,"You chose "+selected.label+".",via.line,resolveAny(s,e,via.id)].filter(Boolean).join("\n\n");
  } else if (choice==="ask") {
    if (!canAsk) return;
    snapshot(s);
    p.counters.sceneRequest=s.arcology.week;
    const request=generateAsk(s,p);
    if (request) {
      (s.asks ??= []).push(request);
      return; // Keep the decision open until answered or deferred.
    }
    text="You ask "+p.name+" what she needs. She has no request just now.";
  } else if (choice==="break") {
    if (!canRest) return;
    snapshot(s);
    p.counters.sceneBreak=s.arcology.week;
    const gain=Math.min(5,Math.max(0,100-p.health.energy));
    p.health.energy+=gain;
    advanceClock(s,60);
    text="You give "+p.name+" an hour off. She rests"+(gain ? " and recovers "+gain+" energy" : "")+".";
    chronicle(s,{keys:[p.id],title:"An hour off",text});
  } else {
    if (!ask || ask.id!==askId) return;
    snapshot(s);
    const result=choice==="yes" ? grantAsk(s,ask) : refuseAsk(s,ask);
    text=[p.name+" asked, “"+ask.text+"”",choice==="yes" ? "You say yes." : "You say no.",result.what,
      result.said && "“"+result.said+"”"].filter(Boolean).join(" ");
  }
  refresh(p,s.memory[id]);
  scene.pace=undefined;
  scene.privateAim=undefined;
  if (m) {
    m.agenda=undefined;
    m.agendaKey=undefined;
    m.options=[];
    m.flat=0;
    m.winding=undefined;
    noteMoment(s,m.id,[{role:"scene",text}]);
  } else {
    s.history.push({turn:++s.turn,week:s.arcology.week,action:"",mode:"do",prose:text,summary:text,
      present:[id],location:s.scene.location,time:s.scene.time,bookkeeping:"ok"});
    if(s.history.length>200)s.history.shift();
  }
  return text;
}
