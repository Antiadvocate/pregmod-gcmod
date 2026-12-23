/**
 * FRONTS — the story grows out of the state: no written arcs by default, threats that open where
 * their causes are and escalate through their stages, the watch bringing you the city, and women
 * who like you still making trouble.
 */
import { check } from "./harness.ts";
import "../src/data/story/index.ts";
import { newGame } from "../src/engine/state.ts";
import { endWeek } from "../src/engine/week.ts";
import { frontsOf, openFronts, tickFronts } from "../src/engine/fronts.ts";
import { resolveEvent } from "../src/engine/events.ts";
import { misbehave } from "../src/engine/compliance.ts";
import { refresh } from "../src/engine/obedience.ts";
import { generatePerson } from "../src/engine/generate.ts";
import { FETISH_BY_ID, ACTS } from "../src/data/intimacy.ts";
import { empireOf, powers } from "../src/engine/power.ts";

/** Play on, always taking the first choice of whatever's waiting. */
function play(s: ReturnType<typeof newGame>, weeks: number, seen: Set<string>) {
  for (let w = 0; w < weeks; w++) {
    endWeek(s);
    for (const e of [...s.events]) { seen.add(e.kind); resolveEvent(s, e, e.options[0]?.id ?? ""); }
  }
}

{
  const s = newGame({ seed: "fronts-none", starting_slaves: 4 });
  const seen = new Set<string>();
  play(s, 30, seen);
  check("no written arc starts unless the game chose them", Object.keys(s.story!.arcs).length === 0 && !s.story!.pending, Object.keys(s.story!.arcs));
  check("no automatic watch cases or fixed chains in default play", ![...seen].some(k=>/^(watch_case|front_|reign_|cuck_)/.test(k)) && !s.asks?.length, [...seen]);
  s.story!.presets=true;
  play(s, 10, seen);
  check("the watch brings you the city in preset games", seen.has("watch_case"), [...seen]);
}

{
  // A city with nothing left to lose, and a household that hates you.
  const s = newGame({ seed: "fronts-unrest", presets: true, starting_slaves: 6 });
  for (let w = 0; w < 8; w++) endWeek(s);
  s.events = [];
  const seen = new Set<string>();
  for (let w = 0; w < 26; w++) {
    s.arcology.public_standing = -6;
    s.arcology.crime = 75;
    s.arcology.security = 10;
    for (const p of Object.values(s.people)) if (p.status === "owned") { p.bond.resentment = 80; p.bond.bond = -40; p.bond.hope = 10; refresh(p, s.memory[p.id]); }
    tickFronts(s);
    // Answer whatever the fronts put up by looking away, so they keep coming.
    for (const e of [...s.events]) { seen.add(e.kind); const o = e.options.find((x) => ["refuse", "follow", "search", "release"].includes(x.id)) ?? e.options[0]; resolveEvent(s, e, o.id); }
    s.arcology.week++;
  }
  const kinds = new Set(frontsOf(s).list.map((f) => f.kind));
  check("unrest and poverty grow an insurgency", kinds.has("insurgency"), [...kinds]);
  check("crime organises itself", kinds.has("syndicate"), [...kinds]);
  check("a hated owner's house grows a ringleader", kinds.has("ringleader"), [...kinds]);
  check("a front escalates through its stages to the desk", [...seen].some((k) => /^front_.*_[34]$/.test(k)), [...seen]);
}

{
  // Fix the cause and the front lapses on its own.
  const s = newGame({ seed: "fronts-lapse", starting_slaves: 4 });
  for (let w = 0; w < 8; w++) endWeek(s);
  for (let w = 0; w < 4; w++) { s.arcology.crime = 80; s.arcology.security = 5; tickFronts(s); s.events = []; s.arcology.week++; }
  const had = openFronts(s).some((f) => f.kind === "syndicate");
  for (let w = 0; w < 20; w++) { s.arcology.crime = 0; s.arcology.security = 90; tickFronts(s); s.events = []; s.arcology.week++; }
  check("a front whose cause is gone lapses", had && !openFronts(s).some((f) => f.kind === "syndicate"), openFronts(s).map((f) => `${f.kind}:${f.clock}`));
}

{
  // A rich, weak owner next to a strong, greedy neighbour ends up at war without starting one.
  const s = newGame({ seed: "fronts-war", presets: true, starting_slaves: 4 });
  for (let w = 0; w < 10; w++) endWeek(s);
  let war = false;
  for (let w = 0; w < 40 && !war; w++) {
    s.arcology.cash = 900_000;
    for (const p of powers(s)) { p.rec.known = 80; p.rec.attitude = -60; p.rec.grudge = 30; const n = s.arcology.neighbours.find((x) => x.id === p.id); if (n) n.attitude = -60; }
    tickFronts(s);
    for (const e of [...s.events]) { const o = e.options.find((x) => x.id === "refuse" || x.id === "protest") ?? e.options[0]; resolveEvent(s, e, o.id); }
    war = empireOf(s).wars.some((x) => x.by === "them");
    s.arcology.week++;
  }
  check("a power that wants what you have comes for it", war, frontsOf(s).list.map((f) => `${f.kind}:${f.stage}:${f.ended?.how ?? ""}`));
}

{
  // Devoted women still make trouble, for who they are.
  const s = newGame({ seed: "fronts-misdeeds", starting_slaves: 6 });
  let n = 0;
  for (let w = 0; w < 40; w++) {
    s.arcology.week++;
    for (const p of Object.values(s.people)) {
      if (p.status !== "owned") continue;
      p.bond.bond = 60; p.bond.fear = 5; p.bond.resentment = 5; p.bond.hope = 70;
      p.persona.fetishes = [{ name: "dom", strength: 80, known: true }];
      refresh(p, s.memory[p.id]);
      if (misbehave(s, p)) n++;
    }
  }
  check("women who love you still misbehave, now and then", n >= 6, n);
}

{
  const all = ["scat", "watersports", "trampling", "boots", "bondage", "rigger", "spanking", "disciplinarian", "exhibitionism", "freeuse", "sissy", "cei", "denial", "praise", "degradation", "ravishment", "lactation", "mommydom", "latex", "knifeplay", "wax", "gangbang", "footworship", "chastity"];
  check("the new fetishes are on the list", all.every((id) => FETISH_BY_ID[id]), all.filter((id) => !FETISH_BY_ID[id]));
  const fed = all.filter((id) => !ACTS.some((a) => a.tags.some((t) => FETISH_BY_ID[id].acts.includes(t)) || FETISH_BY_ID[id].acts.includes(a.id)));
  check("every new fetish has an act that feeds it", fed.length === 0, fed);
  const rolled = new Set<string>();
  for (let i = 0; i < 3000; i++) for (const f of generatePerson({ seed: `fet-${i}` }).persona.fetishes) rolled.add(f.name);
  check("the new fetishes turn up in the population", ["scat", "watersports", "bondage", "praise"].every((id) => rolled.has(id)), [...rolled].length);
}

{
  const { findContrast } = await import("../src/engine/turn.ts");
  const manon = `It's late, and Manon is in your bed, and she's been quiet for a long time. Then she says she loves you. Not the way a slave says it to an owner because it's expected. She says it like it's been sitting in her chest for weeks and she couldn't hold it any more.\n\nShe means it. Everything about her says so.`;
  check("the 'not X, Y' move is caught", !!findContrast(manon), findContrast(manon));
  check("so is vouching for a feeling", !!findContrast("She sits up. She means it."));
  check("plain narration passes", !findContrast(`Manon rolls onto her side and tells you she loves you. Then she asks, too fast, whether you'd say it back, and covers her face before you can.`));
  check("dialogue that starts with 'not' isn't narration", !findContrast(`"Not tonight," she says, and turns the light off.`));
}
