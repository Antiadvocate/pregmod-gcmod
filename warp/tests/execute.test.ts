/**
 * EXECUTE — she's yours, and so is ending her.
 */
import { check } from "./harness.ts";
import "../src/data/story/index.ts";
import { newGame } from "../src/engine/state.ts";
import { endWeek } from "../src/engine/week.ts";
import { killHer } from "../src/engine/execute.ts";
import { inHousehold } from "../src/engine/romance.ts";

{
  const s = newGame({ seed: "execute", starting_slaves: 3 } as never);
  const [a, b, c] = Object.values(s.people).filter((p) => p.status === "owned");
  const fear = c.bond.fear;
  const r = killHer(s, a.id, "private");
  check("she can be killed", r.ok && a.status === "dead" && a.exit_week === s.arcology.week, r);
  check("she's off the roster", !inHousehold(s, a));
  check("and in no facility", Object.values(s.arcology.facilities).every((f) => !f.workers.includes(a.id)));
  check("the household is more afraid", c.bond.fear > fear, { before: fear, after: c.bond.fear });
  check("the dead can't be killed twice", !killHer(s, a.id, "private").ok);

  const before = c.bond.fear;
  check("in front of the household works too", killHer(s, b.id, "public").ok && b.status === "dead");
  check("and frightens them more", c.bond.fear - before > 8, { before, after: c.bond.fear });

  for (let w = 0; w < 2; w++) endWeek(s);
  check("the week runs on afterwards", a.status === "dead" && b.status === "dead" && c.status === "owned");
}

{
  // An event about her that was still on the table when she died ended up resolved as "you did
  // nothing" the next week.
  const s = newGame({ seed: "execute-events", starting_slaves: 2 } as never);
  const [a] = Object.values(s.people).filter((p) => p.status === "owned");
  s.events.push({ id: "echo-test", kind: "dynamic", person: a.id, seed: "She's waiting for you.", options: [], week: s.arcology.week, severity: "notable" } as never);
  killHer(s, a.id, "private");
  check("events about her go with her", !s.events.some((e) => e.person === a.id));
}

// A shot in a scene or an event is a death, not just a line in the record.
{
  const { deathsFrom } = await import("../src/engine/deaths.ts");
  const { applyDiff } = await import("../src/engine/turn.ts");
  const { applyOrders } = await import("../src/engine/ownwords.ts");
  const { othersInScene } = await import("../src/engine/deeds.ts");
  const s = newGame({ seed: "shot-in-scene", starting_slaves: 4 } as never);
  const [a, b, c, d] = Object.values(s.people).filter((p) => p.status === "owned");
  s.scene.present = [a.id, b.id];
  applyDiff(s, { summary: "You shot her in the hall.", died: [{ who: a.id, how: "you shot her in the hall" }] }, "You shoot her.");
  check("a servant the prose killed is dead", a.status === "dead" && !s.scene.present.includes(a.id), a.status);
  check("and the house remembers it", (s.memory[b.id]?.episodic ?? []).some((e) => /is dead/.test(e.content)));
  applyOrders(s, [{ name: b.name, fate: "dead", how: "shot him where he stood" }]);
  check("one of yours shot in a typed event answer is dead too", b.status === "dead", b.status);
  othersInScene(s, { id: "x", week: s.arcology.week, summary: "You shot her.", tags: [], public: false, witnesses: [], effects: [] } as never, { killed: [c.name.split(" ")[0]] });
  check("and so is one the scene's write-up says died", c.status === "dead", c.status);
  deathsFrom(s, [{ who: "Marco Vell", how: "you shot him in the market" }]);
  check("anybody else the prose killed is settled as dead", Object.values(s.faces ?? {}).some((f) => f.name === "Marco Vell" && f.fate?.fate === "dead"));
  check("and the living are left alone", d.status === "owned");
}
