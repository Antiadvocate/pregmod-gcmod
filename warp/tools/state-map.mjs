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
const question="What about your work, money, family, fertility, height and health?";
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
function run(edit) {
  return Object.values(paths).map(([,fn])=>{
    const s=structuredClone(save), x=s.people[p.id];
    if(edit) {
      const [key,value]=edit, keys=key.split("."), last=keys.pop();
      const target=keys.reduce((obj,k)=>obj[k]??={},x);
      target[last]=structuredClone(value);
    }
    return JSON.stringify(fn(s,x));
  });
}
const base=run();
if(JSON.stringify(base)!==JSON.stringify(run())) throw Error("Unstable baseline");
const rows=Object.entries(probes).map(edit=>[edit[0],run(edit).map((v,i)=>v!==base[i])]);
const names=Object.keys(paths);
const edges=names.map((name,i)=>'  save -->|'+rows.filter(([,hits])=>hits[i]).length+' changes| '+name+'['+name+']');
const report=[
  "# Warp character connections","",
  "Run `npm run state-map` from Warp. Each row edits one value on a fresh copy of the same adult character after the first mood read. Each column runs independently, offline. A filled circle means the output changed. A dash can indicate a threshold, an irrelevant topic or a missing connection. Counts measure this fixture only.","",
  "```mermaid","flowchart LR","  save[Character record]",...edges,
  "  Chat --> talk[Conversation]","  Cast --> talk","  Visit --> talk",
  "  Scene --> sceneText[Scene narration]","  Cast --> sceneText","  Voice --> Chat","  Voice --> Scene","  Mood --> Chat","  Mood --> Scene","  Mood --> Event","  Voice --> Event","  Wants --> requests[Requests]","  Scene --> requests","  Choice --> requests","  Scene --> household[Household events]","  Town --> household","  Choice --> household","  Choice --> eventText[Event generation]","  Event --> eventText","```","",
  "Voice measures voice, disposition and topics. Town measures day and evening event locations. Choice measures motive and trigger selection without external hints. Mood measures the weekly summary. Visit combines workplace and current whereabouts. Wants measures reasons to approach. Chat and Scene are the individual cards. Cast supplies the final shared facts for both. Event measures the generated event dossier. Chat, Scene and Event use the same topic about work, money, family, fertility, height and health. In play, events use their hint and open threads. The script discovers numeric speech, temperament and dealing controls from the fixture. The downstream arrows describe composition in [moments](../src/engine/moments.ts), [turn](../src/engine/turn.ts) and [dynamic](../src/engine/dynamic.ts).","",
  "| Saved field | "+names.map(k=>"["+k+"](../src/engine/"+paths[k][0]+".ts)").join(" | ")+" |",
  "|---|" + ":---:|".repeat(names.length),
  ...rows.map(([k,v])=>"| `"+k+"` | "+v.map(hit=>hit?"●":"–").join(" | ")+" |"),"",
  "## No change in this scenario","",rows.filter(([,v])=>!v.some(Boolean)).map(([k])=>"`"+k+"`").join(", ")||"None.",""
];
writeFileSync("docs/state-map.md",report.join("\n"));
