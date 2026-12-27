import { dickWord } from "./genitals";
import { playerBody } from "./you";
import { preferenceList } from "./preferenceList";
import { motives } from "./preferenceMotives";
import type { Person, SaveState, PendingEvent } from "./types";
import { preferenceRole, FETISH_BY_ID } from "../data/intimacy";
import { contactWeeks, hasSharedScene } from "./acquaintance";
import type { Floor } from "./speaking";
import { brief, cowed, silenced } from "./agreements";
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
  nextPhrase?: string;
  blend?: string[];
}
export interface Proposal { invitation?:string; focus:string; stage:number; intention:string; blend?:string[] }
export type Signal = "encourage" | "later" | "stop" | "resume" | "fulfilled" | "setback";
const eligible = (p:Person) => p.age>=18 && (p.status==="owned" || p.status==="indentured");
const steps = [
  "Let her make one small move toward the reaction she wants from the player. Leave the response up to them.",
  "She already knows the answer to the first invitation. Let her take her own first step now and leave the player a different choice.",
  "Move the idea forward. Let her do something specific herself that changes what the player can do next.",
  "She can propose a specific next step within agreed limits. Let the player decide. Never narrate acceptance or completion in advance."
];
function tastes(p:Person,s?:SaveState):[string,number][] {
  return preferenceList(s,p).map(f=>[f.name,f.strength]);
}
function initial(week:number):Pursuit { return {week:week-1,drives:{},stage:0,until:0}; }
/** Weekly scheduling has narrower requirements than reacting to an
 * existing situation. Use the same reasons in the interaction panel. */
export function initiativeBlock(s:SaveState,p:Person):string|undefined {
  if(!eligible(p) || p.governs)return "Away from the household";
  if(p.health.recovery_weeks || p.health.illness>=3)return "Recovering";
  if(p.health.energy<25)return "Low energy";
  if(p.body.voice===0 || (p.rules?.speech ?? s.slave_rules?.speech ?? "free")!=="free" || silenced(p))return "Speech restricted";
  if(cowed(p))return "Under stress";
  if(!contactWeeks(s,p).length && !hasSharedScene(s,p))return "Awaiting first meeting";
}
function available(s:SaveState,p:Person) {
  return !initiativeBlock(s,p);
}
export function initiativeStatus(s:SaveState,p:Person) {
  if(p.pursuit?.stopped)return "Closed";
  if(onHold(s,p))return "Paused until week "+p.pursuit!.until;
  const block=initiativeBlock(s,p);
  if(block)return block;
  if(s.events.some(e=>e.person===p.id && e.proposal))return "Awaiting your answer";
  if(p.pursuit && p.pursuit.until>s.arcology.week)return "Next check in week "+p.pursuit.until;
  const plan=activePlan(s,p);
  if(!plan)return "No pending plan";
  if(!plan.ready)return "Considering";
  return plan.stage ? "Follow-up ready" : "Ready to propose";
}
export function onHold(s:SaveState,p:Person) {
  const a=p.pursuit;
  // A scheduling cooldown is not a change in personality. A welcomed or
  // fulfilled idea still matters when the next interaction fits it.
  return !!a && (!!a.stopped || (a.until>s.arcology.week &&
    a.last?.result!=="encourage" && a.last?.result!=="fulfilled"));
}
export function activePlan(s:SaveState,p:Person) {
  const a=p.pursuit;
  if(!a?.focus || a.stopped || a.until>s.arcology.week || !available(s,p))return;
  const focus=a.focus;
  const ids=preferenceList(s,p).map(f=>String(f.name));
  if(!ids.includes(focus) || a.blend?.some(id=>!ids.includes(id)) || isBanned(s,a.intention??""))return;
  return {focus,stage:a.stage,ready:(a.drives[focus]??0)>=100};
}

// Accumulation is private. Time can make a proposal more likely, never stand in for an answer.
export function tickPursuit(s:SaveState,p:Person) {
  const week=s.arcology.week;
  if(!eligible(p) || p.pursuit?.week===week || p.pursuit?.stopped)return;
  const list=tastes(p,s);
  if(!list.length && !p.pursuit)return;
  const a=p.pursuit??=initial(week);
  if (a.intention && isBanned(s,a.intention)) { signalPursuit(s,p,"stop"); return; }
  a.week=week;
  for(const id of Object.keys(a.drives))if(!list.some(([k])=>k===id))delete a.drives[id];
  if(a.focus && (!list.some(([id])=>id===a.focus) || a.blend?.some(id=>!list.some(([k])=>k===id)))) {
    delete a.blend; delete a.last;
    delete a.focus; delete a.intention; delete a.nextPhrase; a.stage=0;
  }
  if(!available(s,p) || week<a.until || s.events.some(e=>e.person===p.id && e.proposal))return;
  const d=disposition(p);
  const pace=(.55+.6*d.initiative+.3*d.persistence)*(.8+.2*d.disclosure);
  // Preserve the ordinary curve. Above 100, give extra weight without skipping a stage.
  for(const [id,n] of list) {
    const gain=4+68*(Math.min(n,100)/100)**2+36*Math.log2(Math.max(1,n/100));
    a.drives[id]=Math.min(150,(a.drives[id]??0)+pace*gain);
  }
  if(!a.focus || !a.stage && !a.intention)
    a.focus=list.sort(([i,u],[j,v])=>a.drives[j]-a.drives[i] || v-u)[0]?.[0];
}

export function pursuitBrief(s:SaveState,p:Person):string {
  if(!eligible(p))return "";
  const a=p.pursuit;
  if(a?.stopped)return "Player boundary: leave private pursuits alone. No hints, proposals or workarounds.";
  if(onHold(s,p))return "The previous approach is closed for now. Give it space. Do not bring it up.";
  const list=tastes(p,s);
  if(!list.length)return "";
  const plan=activePlan(s,p);
  return [
    "Private interests can work together. A reaction is not an invitation or evidence of a past encounter.",
    !plan && "Respond to what was said. Show her disposition now without assuming familiarity or proposing intimacy.",
    plan && !plan.ready && "The longer-term proposal is still forming. She can act on attraction in this exchange.",
    plan?.ready && "Private aim: "+FETISH_BY_ID[plan.focus].name+". "+steps[plan.stage],
    plan?.ready && a?.intention && "Her own unfinished intention (not an event): "+a.intention,
    plan?.ready && a?.last?.proposal && "Earlier proposal, week "+a.last.week+": "+a.last.proposal+" / response: "+a.last.result,
    plan && "Use subtext when it fits. Neither a preference nor a polite answer establishes permission. Respect a refusal immediately. Don't keep asking what the player wants."
  ].filter(Boolean).join("\n");
}
// Focus sets the due date. It never limits which parts of the current
// profile the writer can consider, or what she actually chooses to propose.
export function proposalBlend(s:SaveState,p:Person,focus:string) {
  const ids=tastes(p,s).map(([id])=>id);
  return ids.includes(focus) ? [focus,...ids.filter(id=>id!==focus)] : [];
}

export function proposalProfile(p:Person,ids:string[]) {
  const byId=new Map(tastes(p));
  return ids.flatMap(id=>{
    const key=FETISH_BY_ID[id]?.id;
    if(!key || key==="none" || !byId.has(id))return [];
    return [id+" ("+FETISH_BY_ID[id].name+", "+(preferenceRole(id)==="player"?"player leads":"she leads")+
      ", strength "+byId.get(id)+"): "+motives[key]];
  }).join("\n");
}

export function pursuitReason(s:SaveState,p:Person) {
  const plan=activePlan(s,p);
  if(!plan?.ready)return;
  return "Personal initiative. "+steps[plan.stage];
}
export function signalPursuit(s:SaveState,p:Person,result:Signal,proposal?:string) {
  if(!eligible(p))return;
  const week=s.arcology.week, a=p.pursuit??=initial(week);
  if(a.stopped && result!=="resume")return;
  if(result==="resume" && !a.stopped)return;
  if (result==="encourage" && !activePlan(s,p)?.ready)return;
  if (result==="later" && a.last?.result==="later")result="stop";
  a.last={week,result,proposal:proposal?.slice(0,500)};
  a.week=week;
  if(result==="stop" || result==="resume" || result==="fulfilled" || result==="setback"){
    a.stopped=result==="stop";
    if (result==="fulfilled" && a.focus) {
      // Satisfying one interest need not erase the others.
      a.drives[a.focus]=0;
    } else a.drives={};
    a.stage=0;delete a.focus;delete a.intention; delete a.nextPhrase;delete a.blend;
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
  else if(id==="plan:yes" && (!q.blend || q.blend.every(k=>proposalBlend(s,p,q.focus).includes(k))) && plan?.ready && plan.focus===q.focus && plan.stage===q.stage) {
    signalPursuit(s,p,"encourage",q.invitation ?? e.seed);
    p.pursuit!.intention=q.intention;
    // Pre-update saves used a mandatory line of dialogue for the next event.
    delete p.pursuit!.nextPhrase;
    p.pursuit!.blend=q.blend;
    // A ready interest paid for the opportunity. A follow-up belongs to
    // what was actually proposed, even when a quieter interest led it.
    if(q.blend?.length && !q.blend.includes(q.focus)) {
      p.pursuit!.focus=q.blend[0];
      p.pursuit!.drives[q.blend[0]]=0;
    }
    return "You welcomed this step. Nothing further was agreed.";
  } else signalPursuit(s,p,"later",e.seed);
  return id==="plan:stop"?"You closed the subject.":"The proposal was set aside.";
}

// A scene objective expires when the player edits the underlying preferences.
export function motiveKey(p:Person) {
  return JSON.stringify([tastes(p),p.assignment,p.status,p.pursuit?.stage,p.pursuit?.last]);
}

function pulls(s:SaveState,p:Person,input:string) {
  if (p.age<18 || (!eligible(p) && s.player.owned_by!==p.id) || onHold(s,p) || cowed(p) || p.health.recovery_weeks ||
      p.health.illness>=3 || p.health.energy<25 || directBoundary(input)) return;
  const list=tastes(p,s);
  if (!list.length) return;
  return {list};
}

// These cues only establish priority for unambiguous opportunities. The
// writer sees the full profile, including interests with no literal match.
// Literal everyday uses of these labels do not establish an opportunity.
const ambiguous=new Set(["praise","boots","wax","spit","latex","goddess","pregnancy","furniture","denial","scat","watersports","tickling","musk","humiliation","disciplinarian","chastity","submissive","degradation","armpits","boobs"]);
function contextIds(list:[string,number][],text:string,prior=""){
  const ids=new Set<string>();
  const line=text.toLowerCase().replace(/’/g,"'");
  const words=" "+line.replace(/[^a-z]+/g," ")+" ";
  const explicit=/\b(?:fetish|kink|fantasy|orgasm denial|boot worship|roleplay|role play|turns? (?:me|you|her) on|worship|erotic|intimate|sex|bdsm|power exchange)\b/.test(line);
  for(const [id] of list){
    if(!explicit && ambiguous.has(id) && words.trim()!==id && words.trim()!==FETISH_BY_ID[id].name)continue;
    if(id==="dom" && /\b(?:mommy|mummy|maternal|nurturing) dom\b/.test(words))continue;
    const name=FETISH_BY_ID[id].name.toLowerCase();
    if(words.includes(" "+name+" ") || words.includes(" "+id+" "))ids.add(id);
  }
  const intimate=/\b(?:orgasm|climax|cum|aroused|denial play|intimacy|sex|making love)\b/i.test(prior+" "+line);
  const imminent=/\b(?:about to|going to|gonna|i'll(?: probably)?|might|may|almost|ready to|let me|can i|may i) (?:cum|climax|orgasm)\b/.test(line) ||
    intimate && /\b(?:i'm|i am|getting|i'll|can i|about to) (?:so |really |very |probably )?(?:close|finish)[.!?, "'”]*$/.test(line);
  const completed=/\bi (?:just |already )?(?:climaxed|orgasmed|cum)\b/.test(line) ||
    intimate && /\bi(?:'ve)? (?:just |already )?(?:came|finished|come)[.!?, "'”]*$/.test(line);
  if(imminent && !completed)for(const id of ["denial","chastity","keyholder"])ids.add(id);
  if(/\b(?:mommy|mummy|maternal|nurturing) (?:dom|domme|dominance|domination)\b/.test(line))ids.add("mommydom");
  if(/\b(?:coprophilia|scat play|fecal play|faecal play)\b/.test(line))ids.add("scat");
  if(/\b(?:urophilia|urine play|golden showers?)\b/.test(line))ids.add("watersports");
  if(/\b(?:worship|adore|kiss|revere)\b/.test(line) || explicit) {
    if(/\b(?:feet|soles|toes|foot)\b/.test(line))ids.add("footworship");
    if(/\b(?:boots|heels|boot)\b/.test(line))ids.add("boots");
  }
  if(/\b(?:make fun of my size|tease me about my size)\b/.test(line))ids.add("sph");
  return {ids,imminent:imminent && !completed,completed};
}

// The same definitions drive speech, narrated actions and events. Keep all
// entries available for combinations, including quiet and undiscovered ones.
function describe(list:[string,number][]) {
  return list.map(([id,n])=>{
    const def=FETISH_BY_ID[id];
    return def.id==="none" ? "" : def.name+" ("+n+"): "+motives[def.id];
  }).join("\n");
}

// A preference can shape a reaction before she is ready to make a proposal.
// Only real circumstances count as cues. Never match a profile against itself.
export function canRaisePrivateTopic(s:SaveState,p:Person) {
  return available(s,p) && !brief(p) && !onHold(s,p) && preferenceList(s,p).length > 0;
}

export function eventProfile(s:SaveState,p:Person,facts:string[]) {
  const list = !eligible(p) || onHold(s,p) || p.psyche.state==="broken" ? [] : tastes(p,s);
  const canInitiate = list.length > 0 && available(s,p) && !brief(p);
  const {ids} = contextIds(list,facts.join(" "));
  const plan = canInitiate && activePlan(s,p);
  const focus = list.filter(([id])=>ids.has(id)).map(([id])=>id);
  // A specific opportunity can bring a quieter preference forward.
  const preferred = focus[0] ?? (plan && plan.ready ? plan.focus : undefined);
  const priority = list.findIndex(([id]) => id === preferred);
  const options = list.map(([id,n])=>"Private preference: "+FETISH_BY_ID[id].name+" ("+n+")");
  const text = list.length ? [
    "Private motivation for "+p.name+". Weigh her sexual preferences alongside her ambitions, mood, trust and recent experiences. Even during a hobby, show how a compatible desire changes what she wants from this particular person, what she risks or where she draws a line.",
    "Respect the actual roles, privacy and boundaries. Keep undiscovered tastes implicit. Ordinary activities alone establish no sexual interest, consent or shared history. Never recite the profile.",
    describe(list),
    focus.length && "Check the current opportunity for "+focus.join(", ")+".",
    !canInitiate && "Let this affect her reaction only. No new approach or invitation.",
    plan && plan.ready && plan.stage>0 && p.pursuit?.intention && "Her private next goal (unagreed): "+p.pursuit.intention,
  ].filter(Boolean).join("\n") : "";
  return {options, text, priority};
}

export function eventPreferences(s:SaveState,p:Person,facts:string[]) {
  return eventProfile(s,p,facts).text;
}

// A directed action still gets an NPC decision. It may affect her reaction
// without changing who performed the act or the outcome already established.
export function actionPreferences(s:SaveState,p:Person,input:string,prior=""){
  const decision=personalFloor(s,p,input,{tokens:0,direction:"",mute:false,correction:false},0,false,prior);
  if(!decision.profile && !decision.direction)return "";
  return "For "+p.name+" only. Preserve actor roles and settled results. "+decision.direction;
}

export function personalFloor(s:SaveState,p:Person,input:string,f:Floor,_turn:string|number,ongoing=false,recentPlayer=""):Floor {
  if(f.mute || f.correction || brief(p) || directBoundary(input))return {...f,activePreferences:[]};
  if(/^(?:ok(?:ay)?|yes|no|sure|thanks?|got it|bye|goodbye|alright|fine)[.! ]*$/i.test(input.trim()) && !ongoing && !f.continuation)
    return {...f,activePreferences:[]};
  const state=pulls(s,p,input);
  if(!state)return {...f,activePreferences:[]};
  const {list}=state;
  const now=contextIds(list,input,recentPlayer);
  const cues=f.continuation && !now.completed && !directBoundary(recentPlayer) ? contextIds(list,recentPlayer) : now;
  if(cues.completed)return {...f,activePreferences:[],direction:f.direction+
    " The player described a completed action. Do not rewind it or treat it as an upcoming choice. Stay with the aftermath."};
  const d=disposition(p);
  const canStart=available(s,p) && d.pressure<.6;
  const profile=list.map(([id,n])=>FETISH_BY_ID[id].name+" ("+n+", "+
    (preferenceRole(id)==="player"?"player leads her":"she leads the player")+")").join(", ");
  const accepted=p.pursuit?.last?.result==="encourage" && p.pursuit.stage>0 && p.pursuit.focus &&
    !isBanned(s,p.pursuit.intention??"") && [p.pursuit.focus,...p.pursuit.blend??[]].every(id=>list.some(([k])=>id===k))
      ? p.pursuit : undefined;
  const welcomed=accepted ? p.pursuit?.blend ?? [accepted.focus] : [];
  const bodySize=playerBody(s).dick;
  const sizeQuestion=list.some(([id])=>id==="sph") && bodySize && bodySize>0 &&
    /\b(?:my size|size of (?:my|it)|my (?:dick|penis|cock) size|am i (?:too )?(?:small|big|tiny))\b/i.test(input) &&
    !/\b(?:clothes|clothing|wear|shoe|shirt|suit|dress|ring|glove|height|weight|pants|boots?|room)\b/i.test(input);
  if(sizeQuestion)cues.ids.add("sph");
  const direct=list.filter(([id])=>cues.ids.has(id));
  const priority=(id:string)=>cues.ids.has(id) ? 0 : welcomed.includes(id) ? 1 : 2;
  const ordered=list.slice().sort(([a],[b])=>priority(a)-priority(b));
  const activePreferences=ordered.map(([id])=>id);
  const timing=cues.imminent && direct.some(([id])=>id==="denial");
  const invited=/\b(?:(?:do|did|would) you (?:need|want|like)|something you (?:need|want)|what (?:do|did|would) you|what['’]s on your mind|tell me what|what for)\b/i.test(input);
  const smallTalk=!f.continuation && !direct.length && (
    /^(?:hi|hey|hello|good (?:morning|evening|afternoon))(?:[ ,]+[\p{L}'’-]+){0,2}[.!? ]*$/iu.test(input.trim()) ||
    /\b(?:how (?:was|is|has|did) (?:your|the) (?:day|week|shift)|how your (?:day|week|shift) (?:has been|went|was)|(?:a|new|another) (?:job|role)|work still ok|what (?:job|role|work))\b/i.test(input));
  const hot=!smallTalk && p.psyche.arousal>=70;
  const heat=p.psyche.arousal>=70 ? "High arousal." : p.psyche.arousal>=40 ? "Interested." : "Low arousal.";
  const direction=[
    f.continuation || !canStart || !invited && !direct.length && !hot ? f.direction : "Answer the player's actual question or action first.",
    heat,
    "Adult preferences in order of relevance, strength in parentheses. Show the specific source of attraction and who takes which role. Ordinary activity alone never expresses a kink. Never recite definitions. Let the scene decide which apply. Strength sets how much she wants it, never chance or permission.",
    describe(ordered),
    direct.length && "Immediate opportunity: "+direct.map(([id])=>FETISH_BY_ID[id].name).join(", ")+". Give this priority over unrelated wishes.",
    sizeQuestion && "The player's current size is "+dickWord(bodySize)+". Answer in her own voice using only what she can perceive or knows. No invented comparisons.",
    timing && "The player is warning of an imminent climax. Address timing NOW. Express her desire to pause or delay in character, before the moment passes. The player decides their own response.",
    !direct.length && accepted && p.pursuit?.intention && "Her next idea, still unagreed: "+p.pursuit.intention,
    smallTalk ? "Stay on the social or work topic. Arousal is background only. Give her own view or a real preference about the subject. No new physical approach or invented memories." :
    !canStart ? "React within her actual limits. No new proposition or assumed familiarity." :
      ongoing || f.continuation ? "Develop the exchange already underway. Never repeat an offer." :
      invited || hot ? "When there is room, let her initiate a specific next move of her own. Make what she wants clear in what she does or asks." :
      "Let her personality and the current subject lead. A preference need not surface when irrelevant.",
    "Make one choice shaped by the compatible interests that apply now. Show its effect in her words or actions. Never list labels, invent participants, speak for the player or assume permission. A refusal or change of subject ends the approach."
  ].filter(Boolean).join("\n");
  return {...f,profile,activePreferences,direction};
}

export function interactionBeat(s:SaveState,p:Person,input:string,_step=0):string {
  const state=pulls(s,p,input);
  if(!state || brief(p))return "";
  const {list}=state;
  return [
    "PRIVATE MOTIVE for "+p.name+". Read these as influences on a single choice. Keep the current subject, roles, boundaries and privacy.",
    describe(list),
    list[0][1]<40 && "A slight preference, only if directly relevant.",
    !available(s,p) && "No new approach. Respect speech restrictions and act only within the current situation.",
    "Let her do something specific for her own reasons when it fits. Never list interests or invent an encounter."
  ].filter(Boolean).join("\n");
}
