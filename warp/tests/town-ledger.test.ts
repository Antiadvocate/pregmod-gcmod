/** THE LEDGER — what was written down stays findable, spreads without duplicating, and settles. */
import { check } from "./harness.ts";
import { newGame } from "../src/engine/state.ts";
import {
  townOf, record, eventById, eventsAt, eventsAbout, knows, knownBy, tell,
  spreadAndSettle, stateOf, nudge, moodOf, shut, isShut,
} from "../src/engine/town/ledger.ts";

const mk = () => newGame({ seed: "ledger", starting_slaves: 4 } as never);
const base = { week: 1, day: 2, block: 3 as const, spot: "d-1-3", kind: "fight" as const, who: ["r-d-1-0-3"], text: "Ana hit Bo.", weight: 5 };

{
  const s = mk();
  const t = townOf(s);
  check("townOf creates once", townOf(s) === t && t.at === "room-penthouse" && t.n === 0);
  const a = record(s, { ...base, seen: ["r-d-1-0-4"] });
  const b = record(s, { ...base, seen: [] });
  check("record ids increase", a.id === "e-0" && b.id === "e-1" && t.n === 2);
  check("who included in seen", a.seen.includes("r-d-1-0-3") && a.seen.includes("r-d-1-0-4") && b.seen.includes("r-d-1-0-3"));
  check("heard starts empty", a.heard.length === 0);
  check("eventById", eventById(s, "e-1") === b && eventById(s, "nope") === undefined);
}
{
  const s = mk();
  for (let i = 0; i < 405; i++) record(s, { ...base, kind: "rumour", seen: [] });
  const t = townOf(s);
  check("400 cap drops oldest", t.events.length === 400 && t.events[0].id === "e-5" && !eventById(s, "e-0"));
}
{
  const s = mk();
  record(s, { ...base, spot: "A", who: ["x"], kind: "rumour", seen: [] });
  record(s, { ...base, spot: "B", who: ["x"], kind: "rumour", seen: [] });
  record(s, { ...base, spot: "A", who: ["y"], kind: "rumour", seen: [] });
  check("eventsAt newest first, filtered", eventsAt(s, "A").map((e) => e.id).join() === "e-2,e-0");
  check("eventsAt limit", eventsAt(s, "A", 1).length === 1);
  check("eventsAbout newest first, filtered", eventsAbout(s, "x").map((e) => e.id).join() === "e-1,e-0");
  check("eventsAbout none", eventsAbout(s, "z").length === 0);
}
{
  const s = mk();
  const e = record(s, { ...base, seen: ["p1"], who: ["w"] });
  check("knows seen", knows(s, "p1", e.id));
  check("knows who", knows(s, "w", e.id));
  check("knows neither", !knows(s, "p2", e.id));
  check("you do not know by default", !knows(s, "you", e.id));
  tell(s, "p2", e.id); tell(s, "p2", e.id);
  check("knows heard", knows(s, "p2", e.id));
  check("tell idempotent", e.heard.filter((x) => x === "p2").length === 1);
  tell(s, "p1", e.id);
  check("tell skips those who saw", e.heard.length === 1);
  tell(s, "you", e.id);
  check("you know once told", knows(s, "you", e.id));
  const y = record(s, { ...base, who: ["you"], seen: [] });
  check("you know what you did", knows(s, "you", y.id));
  const light = record(s, { ...base, weight: 1, seen: ["p2"] });
  const heavy = record(s, { ...base, weight: 9, seen: ["p2"] });
  check("knownBy heaviest first", knownBy(s, "p2").map((x) => x.id)[0] === heavy.id && knownBy(s, "p2").some((x) => x.id === light.id));
}
{
  const s = mk();
  nudge(s, "a", { unrest: 500, cheer: -500 });
  const st = stateOf(s, "a");
  check("nudge clamps", st.unrest === 100 && st.cheer === 0);
  check("stateOf rest without storing", stateOf(s, "zz").cheer === 40 && !("zz" in townOf(s).spots));
}
{
  const s = mk();
  check("moodOf empty at rest", moodOf(s, "d-1-3") === "");
  record(s, { ...base, weight: 10, seen: [] });
  record(s, { ...base, weight: 10, seen: [] });
  check("fight raises unrest", stateOf(s, "d-1-3").unrest > 20);
  const m = moodOf(s, "d-1-3");
  check("moodOf after heavy fight", m.length > 0 && !m.includes(";"), m);
  for (let i = 0; i < 25; i++) spreadAndSettle(s);
  check("settles back, entry removed", !("d-1-3" in townOf(s).spots) && stateOf(s, "d-1-3").unrest === 20);
  check("mood gone after settling", moodOf(s, "d-1-3") === "");
}
{
  const s = mk();
  shut(s, "v-x", 2, "fire");
  check("shut now", isShut(s, "v-x") && stateOf(s, "v-x").shut?.why === "fire");
  shut(s, "v-x", 99, "fire");
  check("shut far", isShut(s, "v-x"));
  shut(s, "v-y", 1, "fire");
  spreadAndSettle(s);
  check("shut expires", !isShut(s, "v-y") && !("v-y" in townOf(s).spots));
  check("unexpired stays", isShut(s, "v-x"));
}
{
  const s = mk();
  const e = record(s, { ...base, weight: 9, seen: ["p1"] });
  let threw = false;
  try { for (let i = 0; i < 5; i++) spreadAndSettle(s); } catch { threw = true; }
  const all = [...e.seen, ...e.heard];
  check("spread does not throw with empty ties", !threw);
  check("no duplicates, no you", new Set(all).size === all.length && !e.heard.includes("you"));
}
