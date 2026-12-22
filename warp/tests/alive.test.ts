/**
 * ALIVE — the house going on around a scene.
 */
import { check } from "./harness.ts";
import "../src/data/story/index.ts";
import { newGame } from "../src/engine/state.ts";
import { today, walkIn, misreads } from "../src/engine/alive.ts";
import { personCard } from "../src/engine/prompts.ts";
import { remember } from "../src/engine/memory.ts";

const s = newGame({ seed: "alive", starting_slaves: 5, plot: false } as never);
const house = Object.values(s.people).filter((p) => p.status === "owned" && p.age >= 18);
const her = house[0];
remember(s.memory[her.id], { content: "the owner laughed at me in front of the kitchen girls", week: s.arcology.week, importance: 8, charge: "sharp" });
her.today = undefined;
check("she wakes up with what happened to her", /still stung by this: the owner laughed at me/.test(today(s, her)), today(s, her));
check("and every scene knows it", /ON HER MIND TODAY/.test(personCard(s, her)));
let came = 0, who = new Set<string>();
for (let i = 0; i < 200; i++) { const x = walkIn(s, [her.id], `t${i}`, 0.5); if (x) { came++; who.add(x.person.id); } }
check("now and then somebody walks in", came > 60 && came < 140, came);
check("never someone already there", !who.has(her.id) && who.size >= 2);
check("the same beat gets the same answer", JSON.stringify(walkIn(s, [her.id], "same", 0.5)?.person.id) === JSON.stringify(walkIn(s, [her.id], "same", 0.5)?.person.id));
her.persona.intelligence = "slow"; her.bond.fear = 80;
let wrong = 0;
for (let i = 0; i < 400; i++) if (misreads(s, her, "go and fetch the grey shirt from my room", `m${i}`)) wrong++;
check("a frightened, slow woman sometimes hears you wrong", wrong > 30 && wrong < 120, wrong);
check("but never twice running, and not a one-word order", !misreads(s, her, "go and fetch the grey shirt", "x", true) && !misreads(s, her, "kneel", "y"));

import { conversationCard } from "../src/engine/prompts.ts";
import { dossier } from "../src/engine/dynamic.ts";
import { whereFact } from "../src/engine/goings.ts";
import { whereIs, whoIsAt } from "../src/engine/town/schedule.ts";
import { roomOf } from "../src/engine/rooms.ts";
{
  const w = newGame({seed:"state-links", starting_slaves:3} as never);
  const a = Object.values(w.people).find(x=>x.status==="owned" && x.age>=18)!;
  a.assignment="guard you";
  delete a.facility;
  a.health.energy=5;
  a.psyche.arousal=0;
  a.today={week:w.arcology.week,text:"exhausted, running on nothing"};
  check("low energy reaches the weekly summary",today(w,a).includes("exhausted"));
  a.health.energy=95;
  check("rest clears a stale summary within the same week",![today(w,a),conversationCard(w,a),personCard(w,a),dossier(w,a)].some(x=>x.includes("exhausted, running")));
  a.body.appearance_now="wearing whatever she arrived in";
  a.clothes="blue linen coat";
  a.body.eyes="blind";
  a.body.ears="deaf";
  a.health.illness=2;
  a.health.health=90;
  a.purse=723;
  a.allowance=912;
  a.persona.signature="collects railway timetables";
  const clock={week:w.arcology.week,day:1,block:2 as const};
  whoIsAt(w,"room-her_room",clock);
  a.health.recovery_weeks=3;
  roomOf(a).levels.space=4;
  const resting=whereIs(w,a.id,clock);
  check("surgery moves both the schedule and cached occupancy out of work",resting?.spot==="room-her_room" && whoIsAt(w,resting.spot,clock).some(x=>x.id===a.id && x.doing.includes("recovering")));
  const place=whereFact(w,a,0,"state");
  check("the shared map node does not put other sleepers in a private suite",place.includes("spacious private suite") && place.includes("Nobody else is there"),place);
  for(const [name,packet] of Object.entries({chat:conversationCard(w,a),scene:personCard(w,a),event:dossier(w,a)})){
    check(name+" reads actual wardrobe and current sensory limits",["blue linen coat","BLIND","DEAF"].every(x=>packet.includes(x)) && !packet.includes("whatever she arrived in"));
    check(name+" uses current illness and recovery",packet.includes("fever") && packet.includes("recovering from surgery") && !packet.includes("glowing good health"));
    check(name+" sees funds and allowance separately",packet.includes("723") && packet.includes("912"));
  }
  check("event reads edited identity",dossier(w,a).includes(a.persona.signature));
}

import { eventChoice } from "../src/engine/eventChoice.ts";
import { aroundBrief, weekSnapshot } from "../src/engine/snapshot.ts";
import { changeRoom } from "../src/engine/rooms.ts";
{
  const w = newGame({seed:"receipt-paths",starting_slaves:2} as never);
  const a = Object.values(w.people).find(x=>x.status==="owned" && x.age>=18)!;
  w.arcology.cash=500000;
  changeRoom(w,a,{axis:"space",level:2});
  changeRoom(w,a,{axis:"space",level:4});
  const outputs=[aroundBrief(w),weekSnapshot(w),eventChoice(w,a,[]).brief,dossier(w,a)];
  check("chronicle keeps room history without making it an event trigger",!!w.chronicle?.some(e=>e.title==="her room") && outputs.every(x=>!x.includes("a small room of her own")));
  a.economics.income_last_week=8153;
  check("work hints retrieve the ledger only on topic",dossier(w,a,"work").includes("8153") && !dossier(w,a).includes("8153"));
}
