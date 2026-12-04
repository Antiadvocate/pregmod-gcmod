/**
 * WHY SHE'S HERE — a sulking slave sent up to the owner knows what she's sulking over, from her own
 * memory, and the conversation rules have her say it when asked rather than go round it.
 */
import { check } from "./harness.ts";
import "../src/data/story/index.ts";
import { newGame } from "../src/engine/state.ts";
import { EVENT_BY_ID } from "../src/engine/events.ts";
import { remember } from "../src/engine/memory.ts";
import { CONVERSATION } from "../src/engine/prompts.ts";
{
  const s = newGame({ seed: "sulk", starting_slaves: 1 } as never);
  const p = Object.values(s.people).find((x) => x.status === "owned")!;
  p.bond.bond = -90; p.bond.fear = 0; p.bond.resentment = 95; p.psyche.arousal = 0;
  remember(s.memory[p.id], { content: "The owner had me whipped in the atrium in front of the new girls, and I counted every stroke out loud because he told me to and I will never forgive him for making me coun", week: s.arcology.week, importance: 8, charge: "sharp" });
  const seed = EVENT_BY_ID["slave_checkin"].seed(s, { person: p } as never);
  check("the sulking slave knows what she's sulking over", /whipped in the atrium/.test(seed), seed);
  check("a clipped memory ends on a whole clause", !/coun\.?"/.test(seed) && /"[^"]+\."/.test(seed), seed);
  check("and she'll say it straight when asked", /tell you that, straight out/.test(seed));
}
check("a direct question gets the answer first", /the answer is the first thing out of her mouth/.test(CONVERSATION));
check("pushing her makes her plainer, not vaguer", /gets plainer and faster/.test(CONVERSATION));
