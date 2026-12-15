import { check } from "./harness";
import { newGame } from "../src/engine/state";
import { inventedSlips, humanForces, purgeInvented, visibleWorld } from "../src/engine/visible";
import { continuitySlips } from "../src/engine/continuity";

const s = newGame({ seed: "visible", starting_slaves: 1 } as never);
const [chloe] = Object.values(s.people).filter((p) => p.status === "owned");
const first = chloe.name.split(" ")[0];

// A week-3 save: the owner goes downstairs to see who's crying, and finds a slave the game hasn't got.
const crying = `You go down three decks, and the crying gets clearer before you see her. She's sitting on the bottom step of the Level Four service corridor with her knees up, a slave in a grey work smock, twenties, and she's got a rag in her fist.

When she hears your shoes she scrambles up. "Master," she says, "I got locked out on the wrong deck. I work the laundry on Six, and the supervisor's gone off shift."`;
const slips = inventedSlips(s, crying, "", [first]);
check("a slave nobody owns, who talks, is called made up", slips.some((x) => /slave in a grey work smock isn't anyone in this arcology/.test(x)), slips);
check("so are decks and levels the arcology hasn't got", slips.some((x) => /no Level Four or Six/.test(x)), slips);
check("his own slave talking is fine", !inventedSlips(s, `${first} looks up. "Yes, Master."`, "", [first]).length);
check("so is a comparison", !inventedSlips(s, `She takes you in like a man reading out a list.\n\n"Kind of a lot at once," she says.`, "", [first]).length);
check("a security unit that comes and says nothing is fine", !inventedSlips(s, `A security unit comes up the stairs and stops by the door.\n\n"Out," you tell ${first}.`, "", [first]).length);
check("a guard who talks is called a machine that can't", inventedSlips(s, `A guard comes up the stairs.\n\n"Sir," he says.`, "", [first]).some((x) => /security machines/.test(x)));
check("guards with faces and moods are caught", !!humanForces(`The guard at the lift grins at her and says something to the other guard about lunch.`));
check("machines doing their work aren't", !humanForces(`Two security units stand at the lift, and the guard drones overhead turn to follow her.`));
check("the residents on the streets are people the game has", visibleWorld(s).names.size > Object.keys(s.people).length);

// Every event the model wrote passes the gate before the player sees it.
chloe.clothes = "no clothing" as never;
s.events.push({ id: "fog", kind: "dynamic", person: chloe.id, seed: `You find ${first} in her doorway with her boots on and her silks creased.`, options: [], week: s.arcology.week, severity: "notable", written: { model: "m" } } as never);
s.events.push({ id: "fine", kind: "dynamic", person: chloe.id, seed: `You find ${first} in her doorway, naked, with her arms folded.`, options: [], week: s.arcology.week, severity: "notable", written: { model: "m" } } as never);
purgeInvented(s, (e) => continuitySlips(s, e.seed, [chloe]));
check("an event with a naked woman in silks doesn't come up", !s.events.some((e) => e.id === "fog"));
check("one that keeps to what's true does", s.events.some((e) => e.id === "fine"));

// How long he's had her is the time since he bought her, not the arcology's age.
{
  const { continuitySlips } = await import("../src/engine/continuity");
  const { placeLine } = await import("../src/engine/history");
  const t = newGame({ seed: "owned-time", starting_slaves: 1 } as never);
  const her = Object.values(t.people).find((x) => x.status === "owned")!;
  t.arcology.week = 30; her.origin.acquired_week = 30;
  check("her card says plainly he only just bought her", /Asked how long the owner has had her, the answer is that he bought her this week/.test(placeLine(t, her)));
  check("a woman bought this week who says twenty-five weeks is caught", continuitySlips(t, `"You've owned me twenty-five weeks, Master," she says.`, [her]).some((x) => /this very week/.test(x)));
  her.origin.acquired_week = 5;
  check("one who's been his twenty-five weeks may say so", !continuitySlips(t, `"You've owned me twenty-five weeks, Master," she says.`, [her]).length);
}
