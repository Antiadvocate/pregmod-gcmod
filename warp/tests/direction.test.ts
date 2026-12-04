/**
 * WHERE THE WORLD IS GOING. One direction, given to the narrator. Welcomed, it spreads until it is
 * simply true; fought, it goes under and keeps growing out of sight; fought with enough will and
 * power, it is put down.
 */
import { check } from "./harness.ts";
import { newGame } from "../src/engine/state.ts";
import { applyDiff } from "../src/engine/turn.ts";
import { resolveAny } from "../src/engine/living.ts";
import { crackDown, directionBookLine, directionBrief, directionOf, reactToDirection, setDirection, stageOf, tickDirection } from "../src/engine/direction.ts";

const CULT = "Every woman in the arcology belongs to a cult sworn to kill the men.";
const fresh = (seed: string) => newGame({ seed, starting_slaves: 1 } as never);

{
  const s = fresh("dir-none");
  check("no direction, nothing said to anyone", directionBrief(s, "scene") === "" && directionBookLine(s) === "" && tickDirection(s).lines.length === 0);
}

{
  // Embraced: it runs, comes into the open, and comes true.
  const s = fresh("dir-embrace");
  setDirection(s, CULT);
  let weeks = 0;
  while (!directionOf(s)!.came_true && weeks < 80) { reactToDirection(s, 2, "joined in"); tickDirection(s); s.arcology.week++; weeks++; }
  const d = directionOf(s)!;
  check("embraced, it comes true inside half a year", !!d.came_true && weeks <= 26, { weeks, reach: d.reach });
  check("and it isn't hiding from you", d.cover < 20, d.cover);
  check("and it's canon now", s.canon.some((c) => c.includes("cult sworn to kill the men")));
  check("and every writer is told it's simply true", /come completely true/.test(directionBrief(s, "event")));
}

{
  // Left alone: it grows on its own, slowly.
  const s = fresh("dir-alone");
  setDirection(s, CULT);
  for (let i = 0; i < 20; i++) { tickDirection(s); s.arcology.week++; }
  const d = directionOf(s)!;
  check("left alone, it grows, but it takes its time", d.reach > 15 && d.reach < 60 && !d.came_true, d.reach);
}

{
  // Fought by an owner with little power: it goes under and keeps growing.
  const s = fresh("dir-weak");
  s.arcology.rep = 0; s.arcology.security = 0; s.arcology.cash = 0; s.arcology.public_standing = -10;
  setDirection(s, CULT);
  for (let i = 0; i < 12; i++) { tickDirection(s); s.arcology.week++; }
  const mid = directionOf(s)!.reach;
  for (let i = 0; i < 25; i++) { reactToDirection(s, -1, "told them to stop"); tickDirection(s); s.arcology.week++; }
  const d = directionOf(s)!;
  check("fought weakly, it goes under", d.cover >= 55, d.cover);
  check("and it keeps growing out of sight", d.reach > mid && !d.put_down, { mid, now: d.reach });
  check("and the narrator is told to keep it out of the owner's sight", /gone under/.test(directionBrief(s, "scene")));
}

{
  // Fought hard by a powerful owner: put down.
  const s = fresh("dir-power");
  s.arcology.rep = 18000; s.arcology.security = 90; s.arcology.cash = 400000; s.arcology.public_standing = 6;
  setDirection(s, CULT);
  for (let i = 0; i < 20; i++) { reactToDirection(s, 1, "let it be"); tickDirection(s); s.arcology.week++; }
  check("it took hold first", directionOf(s)!.reach > 20, directionOf(s)!.reach);
  let weeks = 0;
  while (!directionOf(s)!.put_down && weeks < 40) {
    reactToDirection(s, -2, "had them arrested"); reactToDirection(s, -2, "burned the meeting hall");
    if (weeks % 2 === 0) crackDown(s);
    tickDirection(s); s.arcology.week++; weeks++;
  }
  const d = directionOf(s)!;
  check("with will and power, it's put down", !!d.put_down, { weeks, reach: d.reach });
  check("and it's over in canon, and nobody's told to write it any more", s.canon.some((c) => /put down/.test(c)) && directionBrief(s, "scene") === "");
}

{
  // The scene's bookkeeper and an answered event both move it.
  const s = fresh("dir-hooks");
  setDirection(s, CULT);
  check("the bookkeeper is asked to score it", /"direction"/.test(directionBookLine(s)));
  applyDiff(s, { summary: "You joined the women's circle.", direction: 2, direction_sign: "the women wear a thread of red at the wrist" }, "", "");
  const d = directionOf(s)!;
  check("a scene that embraced it counts", d.pending === 2 && d.log.length === 1, d);
  check("and what it showed is kept for the next writer", d.signs.length === 1 && /thread of red/.test(directionBrief(s, "beat")));
  s.events.push({ id: "e-dir", kind: "dynamic", seed: "Two women are burying a knife under the garden.", options: [{ id: "d0:nothing:", label: "Leave them" }, { id: "d1:cruelty:", label: "Have them flogged" }], week: s.arcology.week, severity: "notable", leans: { "d1:cruelty:": -1 } } as never);
  resolveAny(s, s.events.find((e) => e.id === "e-dir")!, "d1:cruelty:");
  check("an answered event that fought it counts", directionOf(s)!.pending === 1 && directionOf(s)!.log.at(-1)!.n === -1, directionOf(s)!.log);
  check("early on, it's seeds", stageOf(directionOf(s)!) === 0 && /first brick/.test(directionBrief(s, "beat")));
}
