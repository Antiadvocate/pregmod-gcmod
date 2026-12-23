import { dickWord } from "./genitals";
import { playerBody } from "./you";
import { rng } from "./rng";
import type { Person, SaveState, PendingEvent } from "./types";
import { preferenceRole, FETISH_BY_ID, type FetishId } from "../data/intimacy";
import { contactWeeks, hasSharedScene } from "./acquaintance";
import type { Floor } from "./speaking";
import { brief, cowed } from "./agreements";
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
const styles:Record<string,string> = {
  mommydom:"enjoy taking care of the player on her own terms",
  dom:"enjoy deciding what the player does for her within her actual authority",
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
  "Let her make one small move toward the reaction she wants from the player. Leave the response up to them.",
  "Develop the specific opening the player welcomed. Offer one optional shared activity with a clear immediate purpose.",
  "If there is mutual interest, let her explain what she actually wants in her own idiom and check limits.",
  "She can propose a specific next step within agreed limits. Let the player decide. Never narrate acceptance or completion in advance."
];
function tastes(p:Person) {
  const values=new Map<string,number>();
  for(const f of p.persona.fetishes ?? []) if(f.name!=="none" && Object.hasOwn(FETISH_BY_ID,f.name) && Number.isFinite(f.strength) && f.strength>0)
    values.set(f.name,Math.max(values.get(f.name)??0,f.strength));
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
  if(a.blend?.some(id=>!tastes(p).some(([k,n])=>k===id && n>=20) || isBanned(s,FETISH_BY_ID[id]?.name ?? id)))return;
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
  if(a && a.until>s.arcology.week)return "The previous approach is closed for now. Give it space. Do not bring it up.";
  const list=tastes(p).filter(([id])=>!isBanned(s,FETISH_BY_ID[id].name));
  if(!list.length)return "";
  const plan=activePlan(s,p);
  const cues=list.filter(([id,n])=>n>=40 && styles[id]).map(([id])=>styles[id]);
  return [
    cues.length && "Private inclinations, subordinate to her actual role and confidence: "+cues.join(", ")+". Blend compatible impulses into one decision, never recite them.",
    !plan && "Respond to what was said. Show her disposition now without assuming familiarity or proposing intimacy.",
    plan && !plan.ready && "The longer-term proposal is still forming. She can act on attraction in this exchange.",
    plan?.ready && "Private aim: "+FETISH_BY_ID[plan.focus].name+". "+steps[plan.stage],
    plan?.ready && a?.intention && "Her own unfinished intention (not an event): "+a.intention,
    plan?.ready && a?.last?.proposal && "Earlier proposal, week "+a.last.week+": "+a.last.proposal+" / response: "+a.last.result,
    plan && "Use subtext when it fits. Neither a preference nor a polite answer establishes permission. Respect a refusal immediately. Don't keep asking what the player wants."
  ].filter(Boolean).join("\n");
}
// Pick a partner preference once for this proposal. A welcomed pairing
// survives future weekly rolls, but an edit or ban retires the old idea.
export function proposalBlend(s:SaveState,p:Person,focus:string) {
  const list=tastes(p).filter(([id,n])=>n>=20 && !isBanned(s,FETISH_BY_ID[id].name));
  if(!list.some(([id])=>id===focus))return [];
  if(p.pursuit?.blend?.includes(focus) && p.pursuit.blend.every(id=>list.some(([k])=>k===id)))
    return p.pursuit.blend;
  const rest=list.filter(([id])=>id!==focus);
  if(!rest.length)return [focus];
  const roll=rng(JSON.stringify([s.story?.seed??s.id,p.id,s.arcology.week,focus]));
  const partner=roll.weighted(rest,([id,n])=>n*(affinity(id,focus)?3:1))[0];
  const others=rest.filter(([id])=>id!==partner && (affinity(id,focus)||affinity(id,partner)));
  const third=preferenceDraw(others,JSON.stringify([p.id,s.arcology.week,focus,partner]))[0];
  return third ? [focus,partner,third[0]] : [focus,partner];
}

export function proposalProfile(p:Person,ids:string[]) {
  return ids.map(id=>{
    const key=FETISH_BY_ID[id].id;
    if(key==="none")return "";
    return id+" ("+FETISH_BY_ID[id].name+", "+(preferenceRole(id)==="player"?"player leads":"she leads")+
      ", strength "+tastes(p).find(([k])=>k===id)?.[1]+"): "+(aims[key]??motives[key]);
  }).join("\n");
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
  else if(id==="plan:yes" && (!q.blend || q.blend.every(k=>tastes(p).some(([id,n])=>id===k && n>=20) && !isBanned(s,FETISH_BY_ID[k].name))) && plan?.ready && plan.focus===q.focus && plan.stage===q.stage) {
    signalPursuit(s,p,"encourage",q.invitation ?? e.seed);
    p.pursuit!.intention=q.intention;
    // Only new proposals supply reusable dialogue. Legacy saves contain prose summaries.
    p.pursuit!.nextPhrase=q.invitation ? q.intention : undefined;
    p.pursuit!.blend=q.blend;
    return "You welcomed this step. Nothing further was agreed.";
  } else signalPursuit(s,p,"later",e.seed);
  return id==="plan:stop"?"You closed the subject.":"The proposal was set aside.";
}

// The weekly plan controls proposals. Temperament is visible even on a first meeting.
// Give the writer an immediate objective and a way to pursue it, never dialogue.
const motives: Record<Exclude<FetishId,"none">,string> = {
  boobs: "enjoy being admired and decide how to present herself",
  buttslut: "express a specific physical preference when intimacy is already on the table",
  cumslut: "prefer the player to lead and enjoy receiving attention",
  humiliation: FETISH_BY_ID.humiliation.note,
  masochist: "want the player to set a demanding challenge within her limits",
  sadist: "enjoy setting a tough challenge and watching the effort it takes",
  pregnancy: "give particular weight to future family plans without assuming a pregnancy",
  armpits: "notice how close she can comfortably get and whether her scent is welcome",
  musk: "prefer her natural scent and take an interest in the response to it",
  facesitting: "prefer the upper position and control of physical distance",
  assworship: "enjoy drawing attention to her figure and decide who gets a better view",
  spit: "enjoy testing reactions to deliberately impolite manners",
  ballbusting: "enjoy a contest of nerve and judging a boast",
  breathplay: FETISH_BY_ID.breathplay.note,
  tickling: FETISH_BY_ID.tickling.note,
  scat: FETISH_BY_ID.scat.note,
  watersports: FETISH_BY_ID.watersports.note,
  trampling: "enjoy the height difference and taking the higher position",
  bondage: FETISH_BY_ID.bondage.note,
  spanking: FETISH_BY_ID.spanking.note,
  freeuse: FETISH_BY_ID.freeuse.note,
  sissy: "want a say in the player's styling and enjoy choosing something feminine",
  cei: "like holding the player responsible for finishing what they started",
  degradation: FETISH_BY_ID.degradation.note,
  ravishment: FETISH_BY_ID.ravishment.note,
  lactation: "seek a practical way to nurture someone without inventing a bodily state",
  latex: FETISH_BY_ID.latex.note,
  knifeplay: FETISH_BY_ID.knifeplay.note,
  wax: FETISH_BY_ID.wax.note,
  gangbang: FETISH_BY_ID.gangbang.note,
  chastity: FETISH_BY_ID.chastity.note,
  mommydom: "take a small decision off the player's hands and give them something manageable to do in return",
  dom: "set the pace between them because she enjoys seeing the player follow her lead",
  disciplinarian: "pick one concrete standard, correct a slip or reward getting it right",
  cuckoldress: "want the player to notice her attraction to someone else and see how they react. Never invent a rival or an affair",
  sph: "enjoy a pointed size comparison if teasing is welcome. Never presume insecurity or measurements",
  submissive: "seek a precise direction and take pride in carrying it out",
  footworship: "notice what the player notices about her feet and decide whether to invite attention",
  boots: "take particular interest in footwear, its condition and who tends it",
  findom: "take the lead in choosing how a real indulgence gets paid for",
  goddess: "expect a small courtesy and visibly enjoy receiving it",
  keyholder: "want to be the one entrusted with a decision about timing",
  praise: FETISH_BY_ID.praise.note,
  denial: "She wants to decide together whether she can delay the player’s climax during intimacy. Waiting for an ordinary task or permission to move does not express this preference.",
  rigger: "take charge of practical preparation and check comfort",
  exhibitionism: "choose to be seen doing something she takes pride in",
  voyeur: FETISH_BY_ID.voyeur.note,
  petplay: FETISH_BY_ID.petplay.note,
  furniture: "take pleasure in deciding where someone can be useful",
  pegging: "prefer leading physically and choosing the position herself, regardless of the player's gender",
};

// A scene objective expires when the player edits the underlying preferences.
export function motiveKey(p:Person) {
  return JSON.stringify([tastes(p),p.assignment,p.status,p.pursuit?.stage,p.pursuit?.last]);
}

function pulls(s:SaveState,p:Person,input:string) {
  if (p.age<18 || (!eligible(p) && s.player.owned_by!==p.id) || onHold(s,p) || cowed(p) || p.health.recovery_weeks ||
      p.health.illness>=3 || p.health.energy<25 || directBoundary(input)) return;
  const list=tastes(p).filter(([id])=>!isBanned(s,FETISH_BY_ID[id].name));
  if (!list.length) return;
  const plan=activePlan(s,p);
  // Only a step the player welcomed outranks current preferences. An old unstarted
  // proposal can still have the alphabetical tie-break from a pre-update save.
  const lead=list.find(([id])=>plan?.ready && plan.stage>0 && plan.focus===id) ?? list[0];
  return {list,lead,plan};
}

// A way of relating can be stronger than every concrete wish. It shapes how
// she asks, but shouldn't crowd out what she wants to ask about.
const aims:Partial<Record<FetishId,string>>={
  cuckoldress:"You like the idea of the player watching you flirt. Find out how they would feel seeing you attracted to someone else. No actual third person unless on record.",
  sph:"Find out whether the player would welcome private teasing about intimate size comparisons. No judgments or measurements.",
  mommydom:"Offer to look after the player on your terms. Pick one small comfort they could accept right here and decide exactly how you would provide it.",
  disciplinarian:"Make one playful offer. State exactly what to do and the specific forfeit for skipping it. Nothing has been agreed yet.",
  dom:"Choose a specific decision you want the player to let you make for them.",
};

// Independent streams keep unrelated edits from rerolling every preference.
// At 150 strength a preference joins half the turns. There is no winner,
// minimum strength, forced fallback, or saturation at 100.
export function preferenceDraw(list:readonly [string,number][], seed:string) {
  return list.filter(([id,n])=>n>0 && rng(seed+":"+id).chance(n/(n+150)));
}

// A scene has stable background interests. A live opportunity takes precedence
// over that draw. Never treat a preference as permission or a past event.
const related:string[][]=[
  ["denial","chastity","keyholder","dom","disciplinarian"],
  ["sph","humiliation","degradation","cuckoldress"],
  ["cuckoldress","gangbang","voyeur","exhibitionism"],
  ["footworship","boots","goddess","trampling"],
  ["disciplinarian","praise","mommydom","spanking"],
  ["bondage","rigger","dom","petplay"],
  ["submissive","masochist","cumslut"],
];
const affinity=(a:string,b:string)=>related.some(g=>g.includes(a)&&g.includes(b));
function contextIds(list:[string,number][],text:string,prior=""){
  const ids=new Set<string>();
  const line=text.toLowerCase().replace(/’/g,"'");
  const words=" "+line.replace(/[^a-z]+/g," ")+" ";
  for(const [id] of list){
    const name=FETISH_BY_ID[id].name.toLowerCase();
    if(words.includes(" "+name+" ") || words.includes(" "+id+" "))ids.add(id);
  }
  const intimate=/\b(?:orgasm|climax|cum|aroused|denial play|intimacy|sex|making love)\b/i.test(prior+" "+line);
  const imminent=/\b(?:about to|going to|gonna|i'll(?: probably)?|might|may|almost|ready to|let me|can i|may i) (?:cum|climax|orgasm)\b/.test(line) ||
    intimate && /\b(?:i'm|i am|getting|i'll|can i|about to) (?:so |really |very |probably )?(?:close|finish)[.!?, "'”]*$/.test(line);
  const completed=/\bi (?:just |already )?(?:climaxed|orgasmed|cum)\b/.test(line) ||
    intimate && /\bi(?:'ve)? (?:just |already )?(?:came|finished|come)[.!?, "'”]*$/.test(line);
  if(imminent && !completed)for(const id of ["denial","chastity","keyholder"])ids.add(id);
  if(/\b(?:her|your) (?:feet|soles|toes|boots)\b/.test(line))ids.add("footworship");
  if(/\b(?:tease me|make fun of my size)\b/.test(line))ids.add("sph");
  return {ids,imminent:imminent && !completed,completed};
}

// Ordinary events can reflect her priorities without inventing an incident
// or revealing private interests to other people in the scene.
export function eventPreferences(s:SaveState,p:Person,facts:string[]) {
  if(!available(s,p) || onHold(s,p) || brief(p))return "";
  const list=tastes(p).filter(([id])=>!isBanned(s,FETISH_BY_ID[id].name));
  const {ids}=contextIds(list,facts.join(" "));
  const plan=activePlan(s,p);
  const focus=list.find(([id])=>ids.has(id))?.[0] ?? (plan?.ready ? plan.focus : undefined);
  if(!focus)return "";
  const blend=plan?.ready && plan.focus===focus ? proposalBlend(s,p,focus) :
    [focus,...list.filter(([id])=>id!==focus && (ids.has(id)||affinity(id,focus))).slice(0,2).map(([id])=>id)];
  return "Private motives for "+p.name+" only. When relevant to the actual event, combine these in one decision. Keep unrelated business on topic. No new incident, agreement, witness or implied completion.\n"+
    proposalProfile(p,blend)+(plan?.ready && plan.stage && p.pursuit?.intention ? "\nStill only a possibility: "+p.pursuit.intention : "");
}

// Reuse the conversational priorities for visible actions without asking
// the narrator to write dialogue or overwriting the explicit actor roles.
export function actionPreferences(s:SaveState,p:Person,input:string,prior=""){
  if(!available(s,p) || onHold(s,p) || directBoundary(input))return "";
  const cues=contextIds(tastes(p),input,prior);
  if(!cues.ids.size && !cues.completed)return "";
  const decision=personalFloor(s,p,input,{tokens:0,direction:"",mute:false,correction:false},
    `say:${s.arcology.week}:${s.scene.location}`,false,prior);
  return decision.activePreferences?.length || cues.completed ? decision.direction : "";
}

export function personalFloor(s:SaveState,p:Person,input:string,f:Floor,turn:string|number,ongoing=false,recentPlayer=""):Floor {

  if(f.mute || f.correction || !available(s,p))return f;
  if(brief(p) ||
    /^(?:ok(?:ay)?|yes|no|sure|thanks?|got it|bye|goodbye|alright|fine|go ahead)[.! ]*$/i.test(input.trim()))return {...f,activePreferences:[]};
  const state=pulls(s,p,input);
  if(!state)return f;
  const {list,plan}=state;
  const d=disposition(p);
  if(d.pressure>=.6)return {...f,activePreferences:[]};
  const profile=list.map(([id,n])=>{
    const role=preferenceRole(id)==="player" ? "player leads her" : "she leads the player";
    return FETISH_BY_ID[id].name+" ("+n+", "+role+")";
  }).join(", ");
  const draws=preferenceDraw(list,JSON.stringify([s.story?.seed ?? s.id,p.id,turn]));
  const now=contextIds(list,input,recentPlayer);
  const cues=f.continuation && !now.completed && !directBoundary(recentPlayer) ? contextIds(list,recentPlayer) : now;
  const relevant=list.filter(([id])=>cues.ids.has(id));
  if(cues.completed)draws.splice(0,draws.length);
  const leading=relevant[0]?.[0];
  if(leading && !cues.completed){
    const companion=list.find(([id])=>!cues.ids.has(id) && affinity(leading,id));
    // Focus on the opportunity rather than injecting unrelated topics.
    draws.splice(0,draws.length,...relevant,...(companion ? [companion] : []));
  }
  // A direct question makes an existing preference relevant even on a
  // missed roll. The player's anatomy is a scene fact, not automatic knowledge.
  const size=list.find(([id])=>id==="sph");
  const bodySize=playerBody(s).dick;
  const sizeQuestion=size && bodySize && bodySize>0 &&
    /\b(?:my size|size of (?:my|it)|my (?:dick|penis|cock) size|am i (?:too )?(?:small|big|tiny))\b/i.test(input) &&
    !/\b(?:clothes|clothing|wear|shoe|shirt|suit|dress|ring|glove|height|weight|pants|boots?|room)\b/i.test(input);
  if(!cues.completed && sizeQuestion && !draws.some(([id])=>id==="sph"))draws.unshift(size);
  const accepted=plan?.ready && plan.stage>0 ? plan : undefined;
  // A welcomed plan survives a new draw. Other interests can still join it.
  if(accepted && !cues.completed)for(const id of p.pursuit?.blend ?? [accepted.focus]){
    const item=list.find(([k])=>k===id);
    if(item && !draws.some(([k])=>k===id))draws.push(item);
  }
  const activePreferences=draws.map(([id])=>id);
  const mix=draws.flatMap(([id])=>{
    const key=FETISH_BY_ID[id].id;
    if(key==="none")return [];
    if(key==="gangbang")return ["She wants to choose the player’s role in a possible group encounter. Never assume others are present, willing or already invited."];
    if(key==="sph" && sizeQuestion && bodySize)
      return ["If the question concerns intimate size, the player's current size is "+dickWord(bodySize)+". Only use what she can see or already knows. Answer the question in her own voice. Her enjoyment of size comparisons shapes her honest reaction. Never assume permission to tease or invent a comparison partner."];
    if(key==="dom" && draws.length>1)return ["You choose the terms. Keep control implicit."];
    return [aims[key] ?? motives[key]];
  });
  if(!mix.length && !accepted && !cues.completed)return {...f,profile,activePreferences,...(ongoing && !f.continuation ? {direction:"Answer the open question or wish in the conversation. Leave the choice with the player."} : {})};
  const invited=/\b(?:(?:do|did|would) you (?:need|want|like)|something you (?:need|want)|what (?:do|did|would) you|what['’]s on your mind|tell me what|what for)\b/i.test(input);
  const hot=p.psyche.arousal>=70;
  const heat=hot ? "High arousal." : p.psyche.arousal>=40 ? "Interested." : "Low arousal.";
  const strong=draws.some(([,n])=>n>=90);
  const thread=accepted && !cues.completed ? "Follow the agreed step for "+FETISH_BY_ID[accepted.focus].name+" within its limits. "+steps[accepted.stage]+
    (p.pursuit?.intention ? " Her next idea, still unagreed: "+p.pursuit.intention : "") : "";
  const timing=cues.imminent && relevant.some(([id])=>id==="denial")
    ? "The player is warning of an imminent climax. Address timing NOW, before moving on. Express her preference to pause or delay in character. Respect their choice. Never decide the player's outcome."
    : cues.completed ? "The player described a completed action. Do not rewind it or treat it as an upcoming choice." : "";
  const aim=[timing,thread,...mix].filter(Boolean).join(" ");
  const pace=cues.completed ? "Stay with the aftermath. No new invitation." : ongoing ? "Continue only the part they engaged with. Answer questions about it directly. Never repeat a proposal." :
    invited || (hot && (strong || d.initiative>.55)) ? "Make the wish recognizable in one candid remark or optional invitation." :
    "Keep it subtle. Let it color the response only where relevant.";
  if(f.continuation)return {...f,profile,activePreferences,direction:f.direction+" Let these preferences shape how she continues only where relevant. Stay with what is underway. "+aim};
  if(sizeQuestion && !timing)return {...f,profile,activePreferences,direction:mix.join(" ")+" Keep narrating the ongoing physical action and any change of position. Keep the answer on the current subject."};
  return {...f,profile,activePreferences,
    direction:"Answer the player first. "+heat+" Current emphasis: "+aim+" "+pace+
    " These are influences on one intention, never separate assignments. No need for an offer on every turn. Honor the ongoing conversation before adding anything new. Skip anything that clashes. Never recite a list or reset an unfinished exchange." +
    " Use everyday words. Keep the planning language private. No setup, abstract metaphors, either-or quiz or speech about power. Generic orders alone miss the point. If they change subjects, decline or need care, let the aim wait. Privacy matters. In public be discreet and never invent witnesses, objects or prior arrangements. A wish grants no permission. Leave the choice with them."};
}

export function interactionBeat(s:SaveState,p:Person,input:string,step=0):string {
  const state=pulls(s,p,input);
  if(!state)return "";
  const {list,lead}=state;
  const rest=list.filter(([id,n])=>id!==lead[0] && n>=40);
  const strong=rest.filter(([,n])=>n>=70);
  const accents=strong.slice(0,2);
  const remaining=rest.filter(x=>!accents.includes(x));
  if (remaining.length) accents.push(remaining[Math.abs(step)%remaining.length]);
  const cue=([id,n]:[string,number])=>{
    const def=FETISH_BY_ID[id];
    return def.id==="none" ? "" : def.name+" ("+n+"): "+motives[def.id];
  };
  const quiet=p.body.voice===0 || (p.rules?.speech ?? s.slave_rules?.speech ?? "free")!=="free";
  const heat=p.psyche.arousal;
  const d=disposition(p);
  const immediate=heat>=70 || (heat>=40 && lead[1]>=90) || lead[1]>100;
  const drive=heat>=70 ? "High arousal. Give her a specific attraction or frustration right now. In public, show what she risks letting the player notice." :
    heat>=40 ? "Interested. Let her test for reciprocation." : "Low arousal. Let her enjoy the dynamic without inventing physical excitement.";
  return [
    "PRIVATE MOTIVE for "+p.name+". Strongest pull: "+cue(lead),
    accents.length && "Compatible influences, strongest first: "+accents.map(cue).join(" / "),
    drive,
    lead[1]<40 ? "A slight preference, only if directly relevant." :
    immediate ? "What reaction does she want from the player personally? Let her try to get it through one choice in her answer. The subject is a way to connect with them. Leave background tasks in the background." :
    "Let one personal preference color her answer if there's room.",
    quiet ? "Keep speech restrictions. Use a permitted nonverbal choice." :
    d.initiative>.6 ? "She can take the lead within her role." : "Let her confidence and trust determine how much she risks showing.",
    "When the player raises a subject, follow it. Blend what fits. Never list tastes, assume attraction is mutual or invent another person. Respect privacy, limits and refusals. If the player accepts, show the next action. If they move on, let it go."
  ].filter(Boolean).join("\n");
}
