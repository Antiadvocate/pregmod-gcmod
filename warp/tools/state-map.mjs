import {FEATURES} from "../src/engine/features.ts";import {OWN_SLOTS} from "../src/engine/likeness.ts";
import { newGame } from "../src/engine/state.ts";
import { editablePerson } from "../src/engine/editorPreview.ts";
import { conversationCard, personCard, currentCast } from "../src/engine/prompts.ts";
import { dossier } from "../src/engine/dynamic.ts";
import { workplaceOf, whereabouts } from "../src/engine/whereabouts.ts";
import { reasonsOf } from "../src/engine/wants.ts";
import { roomOf } from "../src/engine/rooms.ts";
import { whereFact } from "../src/engine/goings.ts";
import { eventChoice } from "../src/engine/eventChoice.ts";
import { disposition, subjects, characterVoice } from "../src/engine/dialogue.ts";
import { today } from "../src/engine/alive.ts";
import { writeFileSync } from "node:fs";

const save = newGame({seed:"connections",starting_slaves:3,plot:false});
const p = editablePerson(Object.values(save.people).find(x=>x.status==="owned" && x.age>=18));
save.people[p.id]=p;
p.assignment="rest";
delete p.facility;
p.allowance=0;
p.purse=0;
roomOf(p);
p.today={week:save.arcology.week,text:today(save,p)};
const question="What about your work, money, family, fertility, height, health, anatomy, feet, cycle, belly and work?";
const paths = {
  Voice: ["dialogue", (s,x)=>[characterVoice(x),disposition(x),subjects(x,question)]],
  Mood: ["alive", today],
  Visit: ["whereabouts", (s,x)=>[workplaceOf(s,x),whereabouts(s,x)]],
  Town: ["goings",(s,x)=>[whereFact(s,x,2,"day"),whereFact(s,x,4,"evening")]],
  Choice: ["eventChoice",(s,x)=>eventChoice(s,x,[]).brief],
  Wants: ["wants",reasonsOf],
  Chat: ["prompts",(s,x)=>conversationCard(s,x,question)],
  Scene: ["prompts",(s,x)=>personCard(s,x,question)],
  Cast: ["prompts",(s,x)=>currentCast(s,[x])],
  Event: ["dynamic",(s,x)=>dossier(s,x,question)],
};
const probes={
  "name":"Tessa", "age":48, "origin.career":"pilot", "origin.acquired_how":"conjured",
  "counters.talks":4, "assignment":"guard you", "facility":"master_suite",
  "room.levels.space":4,"room.levels.bed":3,"room.levels.view":3,"room.levels.bath":2,"room.levels.climate":2,
  "room.extras":["lock"],"room.touches":[{text:"blue vase",week:1}],
  "allowance":912,"purse":723,"clothes":"green coat","shoes":"blue boots","collar":"silver","legwear":"leggings",
  "body.eyes":"blind","body.ears":"deaf","body.voice":0,"body.hair_color":"teal",
  "health.energy":5,"health.illness":2,"health.recovery_weeks":3,"health.diet":"fattening",
  "health.injuries":[{what:"sprained wrist",week:save.arcology.week,severity:"notable"}],
  "psyche.arousal":95,"psyche.mood":"angry","bond.fear":96,"bond.resentment":95,
  "persona.gregariousness":1,"persona.interests":["plays the violin"],"persona.background":"grew up in a port",
  "persona.signature":"uses nautical terms","persona.life_history":"trained with a shipwright",
  "skills.combat":91,"romance.standing":"wife","rules.mobility":"kept","rules.outsiders":"touch","rules.speech":"silent",
  "skills.management.school":87,"fame.prestige":3,"economics.income_last_week":861,
  "economics.upkeep_last_week":48,"economics.customers_last_week":7,"economics.price_paid":9450,
  "persona.values":["independence"],"persona.goals":["study architecture"],"persona.talents":["plays piano"],
  "persona.texture":["likes fog"],"persona.core_traits":["checks receipts"],"persona.voice.agenda":"learn to sail",
  "persona.voice.syntax":"short fragments","persona.voice.diction":"technical","persona.speech_pattern":"dry wit",
  "persona.attachment.under_threat":"gets quiet","persona.attachment.soothed_by":"rain",
  "persona.behavior.quirk":"counts steps","persona.education":93,"persona.intelligence":"brilliant",
  "health.addiction":72,"health.curatives":2,"health.attrition":60,"body.height_cm":197,"body.weight_kg":83,
  "body.hair_length":72,"body.muscle":90,"body.eye_color":"green","body.hair_style":"braids",
  "womb.contraceptives":true,"womb.births":2,"womb.sterile":true,
  "agreements":[{rule:"Use the library",by:"you",week:save.arcology.week}],
};
// Sweep the actual numeric controls, including future unit-interval dials.
for (const group of ["temperament","speech","dealing"]) {
  for (const [key,value] of Object.entries(p.persona[group])) {
    if(typeof value!=="number" || key==="v") continue;
    const high=({sentence:35,words:90,swearing:6})[key] ?? 1;
    probes["persona."+group+"."+key]=value>high/2 ? (high===1 ? 0 : 1) : high;
  }
}
probes["persona.conscience"]=p.persona.conscience>.5?0:1;
import {entriesOf, stringList, keyOf, OPTIONAL, TEMPLATES, ENUMS, UNIT, NULLABLE, writeField} from "../src/engine/editorFields.ts";
import {tickRoom} from "../src/engine/rooms.ts";
import {tickPsyche} from "../src/engine/psyche.ts";
import {refresh} from "../src/engine/obedience.ts";
import {weeklyMoney, valuePerson} from "../src/engine/economy.ts";
import {nextRung} from "../src/engine/romance.ts";
import {read} from "../src/engine/obedience.ts";
import {comfort,roomUpkeep} from "../src/engine/rooms.ts";
Object.assign(paths,{
  Income:["economy",weeklyMoney], Value:["economy",valuePerson],
  Bond:["obedience",(s,x)=>read(x,s.memory[x.id])], Standing:["romance",nextRung],
  Housing:["rooms",(s,x)=>[comfort(x),roomUpkeep(x),tickRoom(s,x,2),x.psyche.relaxation,x.room.used_to]],
  Stress:["psyche",(s,x)=>{tickPsyche(x.psyche);return [x.psyche.relaxation,x.psyche.state,x.psyche.mood]}]
});
const fields=new Map();
function visit(x,path=[]){
  const k=keyOf(path);
  if(x==null) x=OPTIONAL[k]?.() ?? NULLABLE[k] ?? ENUMS[k]?.[0];
  if(x==null)return;
  if(Array.isArray(x)&&!x.length&&TEMPLATES[k]) x.push(TEMPLATES[k]());
  if(Array.isArray(x)&&stringList(k,x)) fields.set(k,path);
  else if(typeof x==="object"){
    for(const [name,val] of entriesOf(x,path)) x[name]=visit(val,[...path,name]);
  } else fields.set(k,path);
  return x;
}
visit(p);
import {say} from "../src/engine/voice.ts";
import {rng} from "../src/engine/rng.ts";
import {visualSignature} from "../src/engine/portrait.ts";
import {contactWeeks} from "../src/engine/acquaintance.ts";
import {seedAttraction} from "../src/engine/social.ts";
import {genesOf,conceive,giveBirth,tickChild,tickAge} from "../src/engine/pregnancy.ts";
import {DEFAULT_RULES} from "../src/engine/houserules.ts";
Object.assign(paths,{
  Contact:["acquaintance",(s,x)=>{
    const normal=contactWeeks(s,x);
    // The legacy talks counter only matters when the dated records are absent.
    delete x.counters.firstContactWeek; delete x.counters.lastContactWeek;
    return [normal,contactWeeks(s,x)];
  }],
  Attraction:["social",(s,x)=>{
    const viewer=Object.values(s.people).find(y=>y.id!==x.id && y.age>=18);
    viewer.persona.attracted_to="anyone";
    viewer.persona.taste="alternate";
    return seedAttraction(viewer,x);
  }],
  Offline:["voice",(s,x)=>Object.keys(OWN_SLOTS).map(k=>say(s,x,k,rng("audit")))],
  Portrait:["portrait",(s,x)=>visualSignature(x,"natural")],
  Genes:["pregnancy",(s,x)=>genesOf(x)],
  Birthday:["pregnancy",(s,x)=>{tickAge(s,x);return x.age}],
  Family:["pregnancy",(s,x)=>{
    const {born}=giveBirth(s,x,{safe:true});
    return born.map(child=>{
      child.age=17; child.physical_age=17; s.arcology.week=child.birth_week+52;
      tickChild(s,child);
      return [child.parents,child.name,child.surname,child.pronouns,genesOf(child),child.inherited];
    });
  }]
});
Object.assign(p,{rules:{...DEFAULT_RULES},facility:"",agreements:[{by:"you",rule:"Use the library",week:1}],ways:[{text:"plays piano",week:1}],look:{glasses:true},counters:{talks:0,firstContactWeek:1,lastContactWeek:1}});
p.room.touches=[{week:1,text:"blue vase"}];
p.room.levels.space=2;
p.room.spaceSince={level:2,week:1};
p.health.sore={arm:2};
p.body.features=[{id:Object.keys(FEATURES)[0],seed:3,detail:"thin scar",where:"arm"}];
p.health.injuries[0].severity="notable";
p.origin.slave_years=2;
p.womb.uterus="natal";
p.womb.sterile=false;
conceive(save,p,{byOwner:true});
visit(p);
save.arcology.week=8;p.health.sore.arm=10;p.health.injuries[0].week=8;p.persona.behavior.flaw="forgetful";p.psyche.relaxation=-6;p.psyche.state="fracturing";p.persona.speech.fumble=0;p.persona.speech.second.language="";p.psyche.prev_relaxation=-6;p.body.lactation=1;p.psyche.discharge_lift=0;p.fame.prestige=2;p.fame.porn_fame=20;p.womb.fertile_known=true;const names=Object.keys(paths);
const readAt=path=>path.reduce((x,k)=>x[k],p);
function alternate(key,val){
  if(["body.marks.*.week","room.touches.*.week","agreements.*.week","counters.firstContactWeek","counters.lastContactWeek"].includes(key))return 4;
  if(key==="birth_week")return save.arcology.week-52*25;
  if(key==="womb.fetuses.*.genes.hips")return val===2?-1:2;
  if(key==="health.health")return -60;
  if(key==="romance.since_week")return 8;
  if(key==="psyche.prev_relaxation")return 2;
  if(key==="health.sore.arm")return 1;
  if(key==="health.injuries.*.week")return 1;
  if(key==="bond.weeks_since_cruelty"||key==="bond.weeks_since_kindness")return 5;
  if(key==="persona.speech.fumble")return 1;
  if(key==="persona.dealing.ploys")return val.length?[]:["flattery"];
  if(key==="fame.porn_fame")return 0;
  if(key==="womb.weeks"||key==="womb.fetuses.*.week")return 12;

  if(key==="room.levels.space")return 4;
  const choices=ENUMS[key];
  if(choices)return choices.find(x=>x!==val);
  if(key in probes && probes[key]!==val)return probes[key];



  if(key==="room.touches.*.text")return "glass bowl";




  if(typeof val==="number")return UNIT.has(key)||key.includes("temperament.")?1-Number(val>=.5):val<45?85:2;
  if(typeof val==="boolean")return !val;
  return Array.isArray(val)?["test phrase"]:"alternate";
}
function measure(path,value){
  const x=structuredClone(p);
  writeField(x,path,structuredClone(value));
  refresh(x,save.memory[x.id]);
  const copy={...save,people:{...save.people,[x.id]:x}};
  return Object.values(paths).map(([,fn])=>{
    const s=structuredClone(copy);
    return JSON.stringify(fn(s,s.people[x.id]));
  });
}
const rows=[];
for(const [key,path] of fields){
  const val=readAt(path),other=alternate(key,val);
  try{
    const before=measure(path,val), after=measure(path,other);
    rows.push([key,after.map((x,i)=>x!==before[i])]);
  }catch(e){console.error(key,e.message);process.exitCode=1}
}
// Set expectations independently from measured outputs. The final cast record is
// appended to both chat and scene cards in production.
const contracts = {
  Contact:"counters.talks counters.firstContactWeek counters.lastContactWeek", Attraction:"body.appearance_facts",
  Visit:"assignment facility health.recovery_weeks room.levels.space",
  Town:"assignment facility health.recovery_weeks room.levels.space rules.mobility",
  Housing:"room.levels.space room.levels.bed room.levels.view room.levels.climate room.levels.bath room.extras room.used_to",
  Income:"assignment facility health.diet health.drugs health.curatives health.aphrodisiacs health.recovery_weeks",
  Mood:"health.energy health.injuries.*.what bond.fear psyche.arousal",
  Stress:"psyche.capacity psyche.recovery psyche.discharge_lift psyche.relaxation",
  Bond:"bond.bond bond.fear bond.resentment bond.hope economics.weeks_owned",
  Standing:"romance.standing romance.since_week bond.fear bond.resentment",
  Wants:"bond.fear bond.resentment health.energy health.addiction psyche.arousal",
  Choice:"assignment persona.values persona.interests persona.goals persona.talents persona.core_traits persona.voice.agenda persona.gregariousness",
  Portrait:"body.skin body.eye_color body.hair_color body.hair_length physical_age",
  Genes:"body.height_cm body.skin body.eye_color body.hair_color body.face persona.intelligence womb.fertility",
  Birthday:"birth_week", Family:"womb.fetuses.*.viable womb.fetuses.*.sex womb.fetuses.*.by_owner",
  Value:"physical_age body.face health.health persona.education bond.fear",
  Cast:"name surname origin.career origin.from age assignment status facility clothes psyche.mood room.levels.space",
};
const deferred = new Set("body.appearance_facts persona.grain persona.own_v persona.own_lines.reg womb.exposures rules_applied central body.features.*.seed counters.firstContactWeek counters.lastContactWeek counters.talks ".split(" "));
function expected(k){
  const out=Object.keys(contracts).filter(n=>contracts[n].split(" ").includes(k));
  if (k.startsWith("persona.own_lines.lines.")) return ["Offline"];
  if (k.startsWith("womb.fetuses.*.genes.")) return ["Family"];
  if (/^persona\.(speech[._]|temperament\.|dealing\.|exchanges\.|gregariousness|voice\.(?!agenda))/.test(k)) out.push("Voice");
  if (!deferred.has(k) && !["birth_week","room.used_to","psyche.capacity_born","womb.fetuses.*.viable","womb.fetuses.*.sex"].includes(k)) out.push("Conversation","Narration","Event");
  return out;
}
const missing=[];
let checks=0;
for(const [k,hits] of rows){
  const hit=n=>hits[names.indexOf(n)];
  for(const n of expected(k)){
    checks++;
    const ok=n==="Conversation" ? hit("Chat")||hit("Cast") : n==="Narration" ? hit("Scene")||hit("Cast") : hit(n);
    if(!ok)missing.push(k+" → "+n);
  }
}
for(const [n,keys] of Object.entries(contracts))for(const key of keys.split(" "))if(!fields.has(key)) missing.push(key+" missing from "+n);
if(missing.length){console.error(missing);process.exitCode=1}
const report=[
  "# Warp character connections","",
  "Run `npm run state-map` in Warp. The audit uses [the same field walker and edit operation as Cheats](../src/engine/editorFields.ts). It compares two independent writes to each field, then reads a fresh copy for each consumer. No model or player save is used.","",
  rows.length+" paths · "+names.length+" consumers · "+checks+" required routes · "+missing.length+" failed checks.","",
  "The fixture is an adult household member with optional records, a room, a job, a pregnancy and established contact. Arrays use a representative element. Other saves may expose additional paths. The multi-topic query deliberately activates contextual details. A changed result alone cannot verify wording, thresholds or every combination of states.","",
  "```mermaid","flowchart LR","  Cheats --> Record","  Record --> Voice","  Record --> Mood","  Record --> Cast","  Record --> Simulation","  Simulation --> Housing","  Simulation --> Economy","  Simulation --> Family","  Voice --> Chat","  Mood --> Chat","  Chat --> Conversation","  Cast --> Conversation","  Cast --> Narration","  Scene --> Narration","  Record --> Scene","  Record --> Event","  Event --> Events","  Choice --> Events","  Record --> Choice","  Record --> Visit","  Visit --> Conversation","```","",
  "## Review separately","",
  "These fields need separate checks. Generation flags, rendering seeds and report history do not belong in character speech. The audit does not establish their effects in other systems.","",
  rows.filter(([,v])=>!v.some(Boolean)).map(([k])=>"`"+k+"`").join(", ")||"None.","",
  "## Measured changes","",
  "A dot marks a change. A dash means no difference in this fixture. Conversation uses Chat plus Cast. Narration uses Scene plus Cast. Event is the dynamic dossier. Family simulates a safe delivery and maturation on a disposable copy. Required routes are enforced independently of the dots.",""
];
for(const group of [names.slice(0,10),names.slice(10,16),names.slice(16)]){
  report.push("| Field | "+group.map(n=>"["+n+"](../src/engine/"+paths[n][0]+".ts)").join(" | ")+" | Required here |","|---|"+":---:|".repeat(group.length)+"---|");
  for(const [k,v] of rows)report.push("| `"+k+"` | "+group.map(n=>v[names.indexOf(n)]?"●":"–").join(" | ")+" | "+expected(k).filter(n=>group.includes(n)||group.includes("Cast")&&["Conversation","Narration"].includes(n)).join(", ")+" |");
  report.push("");
}
writeFileSync("docs/state-map.md",report.join("\n"));
