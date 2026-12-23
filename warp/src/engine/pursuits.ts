import type { Person, SaveState, PendingEvent } from "./types";
import { FETISH_BY_ID } from "../data/intimacy";
import { contactWeeks, hasSharedScene } from "./acquaintance";
import { cowed } from "./agreements";
import { disposition } from "./dialogue";
import { isBanned } from "./bans";

export interface Pursuit {
  week: number;
  drives: Record<string, number>;
  focus?: string;
  stage: number;
  until: number;
  stopped?: boolean;
  last?: { week:number; result:string; proposal?:string };
  intention?: string;
}
export interface Proposal { focus:string; stage:number; intention:string }
export type Signal = "encourage" | "later" | "stop" | "resume" | "fulfilled" | "setback";
const eligible = (p:Person) => p.age>=18 && (p.status==="owned" || p.status==="indentured");
const styles:Record<string,string> = {
  mommydom:"show care by taking responsibility for a detail",
  dom:"prefer deciding how something gets done",
  disciplinarian:"notice standards and hold people to what they agreed",
  sph:"notice bravado, keep personal teasing private unless welcomed",
  cuckoldress:"notice how attention is shared, never assume jealousy or invent a rival",
  submissive:"prefer clear direction with room to decline",
  caring:"notice an unmet need",
  exhibitionism:"enjoy being noticed",
  rigger:"enjoy precision and preparation",
  findom:"take an interest in who decides how resources are spent",
};
const steps = [
  "Let the preference affect one ordinary choice in her current work or interest. No pitch. Give the player room to respond.",
  "Develop the specific opening the player welcomed. Offer one optional shared activity with a clear immediate purpose.",
  "If there is mutual interest, let her explain what she actually wants in her own idiom and check limits.",
  "She can propose a specific next step within agreed limits. Let the player decide. Never narrate acceptance or completion in advance."
];
function tastes(p:Person) {
  const values=new Map<string,number>();
  for(const f of p.persona.fetishes ?? []) if(f.name!=="none" && Object.hasOwn(FETISH_BY_ID,f.name) && f.strength>0)
    values.set(f.name,Math.min(100,Math.max(values.get(f.name)??0,f.strength)));
  return [...values].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]));
}
function initial(week:number):Pursuit { return {week:week-1,drives:{},stage:0,until:0}; }
function available(s:SaveState,p:Person) {
  return eligible(p) && !p.governs && !cowed(p) && !p.health.recovery_weeks && p.health.energy>=25 &&
    p.health.illness<3 && p.body.voice!==0 && (p.rules?.speech ?? s.slave_rules?.speech ?? "free")==="free" &&
    (contactWeeks(s,p).length>0 || hasSharedScene(s,p));
}
export function onHold(s:SaveState,p:Person) {
  return !!p.pursuit && (p.pursuit.stopped || p.pursuit.until>s.arcology.week);
}
export function activePlan(s:SaveState,p:Person) {
  const a=p.pursuit;
  if(!a?.focus || a.stopped || a.until>s.arcology.week || !available(s,p))return;
  const focus=a.focus;
  if(!tastes(p).some(([id,n])=>id===focus && n>=20) || isBanned(s,FETISH_BY_ID[focus].name+" "+(a.intention??"")))return;
  return {focus,stage:a.stage,ready:(a.drives[focus]??0)>=100};
}

// Accumulation is private. Time can make a proposal more likely, never stand in for an answer.
export function tickPursuit(s:SaveState,p:Person) {
  const week=s.arcology.week;
  if(!eligible(p) || p.pursuit?.week===week || p.pursuit?.stopped)return;
  const list=tastes(p).filter(([id,n])=>n>=20 && !isBanned(s,FETISH_BY_ID[id].name));
  if(!list.length && !p.pursuit)return;
  const a=p.pursuit??=initial(week);
  if (a.intention && isBanned(s,a.intention)) { signalPursuit(s,p,"stop"); return; }
  a.week=week;
  for(const id of Object.keys(a.drives))if(!list.some(([k])=>k===id))delete a.drives[id];
  if(a.focus && !list.some(([id])=>id===a.focus)) {
    delete a.focus; delete a.intention; a.stage=0;
  }
  if(!available(s,p) || week<a.until || s.events.some(e=>e.person===p.id && e.proposal))return;
  const d=disposition(p);
  const pace=(.55+.6*d.initiative+.3*d.persistence)*(.8+.2*d.disclosure);
  for(const [id,n] of list) a.drives[id]=Math.min(150,(a.drives[id]??0)+pace*(4+68*(n/100)**2));
  if(!a.focus || !a.stage && !a.intention)
    a.focus=list.sort(([i],[j])=>a.drives[j]-a.drives[i])[0]?.[0];
}

export function pursuitBrief(s:SaveState,p:Person):string {
  if(!eligible(p))return "";
  const a=p.pursuit;
  if(a?.stopped)return "Player boundary: leave private pursuits alone. No hints, proposals or workarounds.";
  if(a && a.until>s.arcology.week)return "The previous approach is closed for now. Give it space. Do not bring it up.";
  const list=tastes(p);
  if(!list.length)return "";
  const plan=activePlan(s,p);
  const cues=list.filter(([id,n])=>n>=40 && styles[id]).map(([id])=>styles[id]);
  return [
    cues.length && "Private inclinations, subordinate to her actual role and confidence: "+cues.join(", ")+". Blend compatible impulses into one decision, never recite them.",
    !plan && "Respond to what was said. No assumed intimacy or private initiative.",
    plan && !plan.ready && "Still considering this privately. Do not make an offer or reopen the subject yet.",
    plan?.ready && "Private aim: "+FETISH_BY_ID[plan.focus].name+". "+steps[plan.stage],
    plan?.ready && a?.intention && "Her own unfinished intention (not an event): "+a.intention,
    plan?.ready && a?.last?.proposal && "Earlier proposal, week "+a.last.week+": "+a.last.proposal+" / response: "+a.last.result,
    plan && "Use subtext when it fits. Neither a preference nor a polite answer establishes permission. Respect a refusal immediately. Don't keep asking what the player wants."
  ].filter(Boolean).join("\n");
}
export function pursuitReason(s:SaveState,p:Person) {
  const plan=activePlan(s,p);
  if(!plan?.ready)return;
  return "Personal initiative about "+FETISH_BY_ID[plan.focus].name+" — "+steps[plan.stage];
}
export function signalPursuit(s:SaveState,p:Person,result:Signal,proposal?:string) {
  if(!eligible(p))return;
  const week=s.arcology.week, a=p.pursuit??=initial(week);
  if(a.stopped && result!=="resume")return;
  if(result==="resume" && !a.stopped)return;
  if (result==="encourage" && !activePlan(s,p)?.ready)return;
  if (result==="later" && a.last?.result==="later")result="stop";
  a.last={week,result,proposal:proposal?.slice(0,220)};
  a.week=week;
  if(result==="stop" || result==="resume" || result==="fulfilled" || result==="setback"){
    a.stopped=result==="stop";
    if (result==="fulfilled" && a.focus) {
      // Satisfying one interest need not erase the others.
      a.drives[a.focus]=0;
    } else a.drives={};
    a.stage=0;delete a.focus;delete a.intention;
  } else {
    if(a.focus)a.drives[a.focus]=0;
    if(result==="encourage")a.stage=Math.min(3,a.stage+1);
  }
  a.until=week+({later:4,fulfilled:5,setback:6,stop:0,resume:1,encourage:1})[result];
  s.events=s.events.filter(e=>e.person!==p.id || !e.proposal);
}
export function directBoundary(text:string) {
  return /^(?:no(?:[,.! ]+thanks)?|stop|please stop|drop it|leave it alone|do not bring (?:that|this) up again|don['’]t (?:ask|bring (?:it|that) up) again|not interested|i['’]m not interested)[.! ]*$/i.test(text.trim());
}
export function answerProposal(s:SaveState,e:PendingEvent,id:string) {
  const p=e.person && s.people[e.person], q=e.proposal;
  if(!p || !q || !s.events.some(x=>x.id===e.id) || !e.options.some(o=>o.id===id))return "";
  const plan=activePlan(s,p);
  s.events=s.events.filter(x=>x.id!==e.id);
  if(!eligible(p) || p.pursuit?.stopped)return "The proposal is no longer active.";
  if(id==="plan:stop")signalPursuit(s,p,"stop",e.seed);
  else if(id==="plan:yes" && plan?.ready && plan.focus===q.focus && plan.stage===q.stage) {
    signalPursuit(s,p,"encourage",e.seed);
    p.pursuit!.intention=q.intention;
    return "You welcomed this step. Nothing further was agreed.";
  } else signalPursuit(s,p,"later",e.seed);
  return id==="plan:stop"?"You closed the subject.":"The proposal was set aside.";
}
