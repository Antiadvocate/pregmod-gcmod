import type { Person, SaveState, PendingEvent } from "./types";
import { FETISH_BY_ID, type FetishId } from "../data/intimacy";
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
  const list=tastes(p).filter(([id])=>!isBanned(s,FETISH_BY_ID[id].name));
  if(!list.length)return "";
  const plan=activePlan(s,p);
  const cues=list.filter(([id,n])=>n>=40 && styles[id]).map(([id])=>styles[id]);
  return [
    cues.length && "Private inclinations, subordinate to her actual role and confidence: "+cues.join(", ")+". Blend compatible impulses into one decision, never recite them.",
    !plan && "Respond to what was said. Show her disposition now without assuming familiarity or proposing intimacy.",
    plan && !plan.ready && "Still considering this privately. Keep the private proposal to herself for now.",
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

// The weekly plan controls proposals. Temperament is visible even on a first meeting.
// Give the writer an immediate objective and a way to pursue it, never dialogue.
const motives: Record<Exclude<FetishId,"none">,string> = {
  boobs: "enjoy being admired and decide how to present herself",
  buttslut: "express a specific physical preference when intimacy is already on the table",
  cumslut: "have a definite opinion about how an intimate encounter ends",
  humiliation: "enjoy being the butt of a joke within established limits",
  masochist: "prefer a demanding challenge and choose her own limit",
  sadist: "enjoy setting a tough challenge and watching the effort it takes",
  pregnancy: "give particular weight to future family plans without assuming a pregnancy",
  armpits: "notice how close she can comfortably get and whether her scent is welcome",
  musk: "prefer her natural scent and take an interest in the response to it",
  facesitting: "prefer the upper position and control of physical distance",
  assworship: "enjoy drawing attention to her figure and decide who gets a better view",
  spit: "enjoy testing reactions to deliberately impolite manners",
  ballbusting: "enjoy a contest of nerve and judging a boast",
  breathplay: "value precise communication about trust and limits in private",
  tickling: "invite playful teasing and enjoy being made to laugh",
  scat: "notice how someone handles an embarrassing bodily subject if one arises",
  watersports: "be unusually frank about bodily needs when relevant",
  trampling: "enjoy the height difference and taking the higher position",
  bondage: "prefer handing over control for a clearly limited task",
  spanking: "respond to a correction by testing how strict the standard really is",
  freeuse: "enjoy spontaneity within an agreement, never presume one",
  sissy: "want a say in the player's styling and enjoy choosing something feminine",
  cei: "like holding the player responsible for finishing what they started",
  degradation: "prefer a blunt private appraisal over polite reassurance",
  ravishment: "like a partner taking the initiative within explicitly agreed limits",
  lactation: "seek a practical way to nurture someone without inventing a bodily state",
  latex: "care about the fit, texture and finish of something she might wear",
  knifeplay: "enjoy suspense in a situation she trusts",
  wax: "notice warmth and enjoy the suspense of waiting for a sensation",
  gangbang: "prefer being the focus of a group when others are actually present",
  chastity: "want someone she trusts to decide when she earns a privilege",
  mommydom: "take a small decision off the player's hands and give them something manageable to do in return",
  dom: "set the pace by choosing what happens next within her authority",
  disciplinarian: "pick one concrete standard, correct a slip or reward getting it right",
  cuckoldress: "enjoy making the player compete for her attention even with her own interests; no invented third party",
  sph: "puncture a boast with a playful comparison if invited; keep private judgements private",
  submissive: "seek a precise direction and take pride in carrying it out",
  footworship: "notice what the player notices about her feet and decide whether to invite attention",
  boots: "take particular interest in footwear, its condition and who tends it",
  findom: "take the lead in choosing how a real indulgence gets paid for",
  goddess: "expect a small courtesy and visibly enjoy receiving it",
  keyholder: "want to be the one entrusted with a decision about timing",
  praise: "seek specific approval and do more of what earned it",
  denial: "prefer being kept waiting by someone she trusts",
  rigger: "take charge of practical preparation and check comfort",
  exhibitionism: "choose to be seen doing something she takes pride in",
  voyeur: "prefer a chance to watch over being the centre of attention",
  petplay: "seek attention by doing a small task for a reward",
  furniture: "take pleasure in deciding where someone can be useful",
  pegging: "prefer leading physically and choosing the position herself, regardless of the player's gender",
};
export function interactionBeat(s:SaveState,p:Person,input:string,step=0):string {
  if (p.age<18 || (!eligible(p) && s.player.owned_by!==p.id) || onHold(s,p) || cowed(p) || p.health.recovery_weeks ||
      p.health.illness>=3 || p.health.energy<25 || directBoundary(input)) return "";
  const list=tastes(p).filter(([id])=>!isBanned(s,FETISH_BY_ID[id].name));
  if (!list.length) return "";
  const plan=activePlan(s,p);
  const lead=list.find(([id])=>plan?.ready && plan.focus===id) ?? list[0];
  const rest=list.filter(([id])=>id!==lead[0]);
  const secondary=rest.filter(([,n])=>n>=40);
  const accent=secondary.length ? secondary[Math.abs(step)%secondary.length] : rest[0];
  const cue=([id,n]:[string,number])=>{
    const def=FETISH_BY_ID[id];
    return def.id==="none" ? "" : def.name+" ("+n+"): "+motives[def.id];
  };
  const quiet=p.body.voice===0 || (p.rules?.speech ?? s.slave_rules?.speech ?? "free")!=="free";
  return [
    "PRIVATE DIRECTION for "+p.name+" this reply. Answer the actual player first.",
    "Her pull — "+cue(lead),
    accent && "How she goes about it — "+cue(accent),
    quiet ? "Keep speech restrictions. Use a permitted nonverbal choice." :
    lead[1]>=70 ? "Make this visibly change one thing she chooses, offers, or asks for now, even at introductions. In a job discussion let her pick a responsibility she would relish." :
    lead[1]>=40 ? "Let this bias a specific choice when there's an opening." :
    "A slight preference, only if directly relevant.",
    "If the impulses conflict, follow the lead. Use one natural move within her role. Follow up on the response to her last move instead of repeating it. No echo, self-analysis or labels. Keep private tastes implicit in ordinary conversation. No assumed history, permission or outcomes. A refusal, change of subject or goodbye ends the move."
  ].filter(Boolean).join("\n");
}
