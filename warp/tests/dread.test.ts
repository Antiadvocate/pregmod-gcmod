import { check } from "./harness";
import { newGame } from "../src/engine/state";
import { cityOf } from "../src/engine/city";
import { violenceDone, dreadOf, dreadLine, tickDread, isGroup } from "../src/engine/dread";
import { residentsOf, folkPeek } from "../src/engine/town/residents";
import { CONSEQUENCE_SYSTEM, tickDeeds } from "../src/engine/deeds";
import { NOT_PAPERWORK } from "../src/engine/prompts";
import type { SaveState } from "../src/engine/types";

function city(): SaveState {
  const s = newGame({ seed: "dread", starting_slaves: 3 } as never);
  const c = cityOf(s);
  const kinds = ["industrial", "commercial", "residential", "docks"] as const;
  let i = 0;
  for (const d of c.districts) if (d.kind === "vacant" && i < kinds.length) { d.kind = kinds[i++] as never; d.level = 3; d.condition = 90; }
  return s;
}

check("a group is a group, a person is a person", isGroup("the dockers") && isGroup("everyone at the docks") && !isGroup("Callum Whitlock"));

{
  const s = city();
  const pop = s.arcology.population, pros = s.arcology.prosperity;
  const lines = violenceDone(s, { name: "the dockers", fate: "dead", public: true, how: "You had the guards kill every man at the docks." });
  check("killing everyone at the docks takes people off the city", s.arcology.population < pop - 10, `${pop} -> ${s.arcology.population}`);
  check("and off its prosperity", s.arcology.prosperity < pros);
  check("and kills the named residents who lived there", residentsOf(s).some((r) => r.id.includes(cityOf(s).districts.find((d) => d.kind === "docks")!.id) && folkPeek(s, r.id)?.fate === "dead"));
  check("and frightens the city", dreadOf(s).level >= 40, String(dreadOf(s).level));
  check("and says so", lines.some((l) => /dead/.test(l)) && lines.some((l) => /afraid/.test(l)), lines);
  check("every prompt hears of it", /kill every man at the docks/.test(dreadLine(s)) && /nobody touches|careful/.test(dreadLine(s)), dreadOf(s).level);
  const lvl = dreadOf(s).level;
  s.arcology.security = 20; s.arcology.prosperity = 30; s.arcology.rep = 0;
  const weak = tickDread(s);
  check("a weak city loses people to fear", weak.arrive < 0.7 && weak.leave > 0, weak);
  dreadOf(s).level = lvl;
  s.arcology.security = 100; s.arcology.prosperity = 110; s.arcology.rep = 3000;
  const strong = tickDread(s);
  check("a rich, safe city still draws them, and they behave", strong.arrive > 0.9 && strong.leave < 0.005 && /still come/.test(strong.reason), strong);
  for (let i = 0; i < 40; i++) tickDread(s);
  check("and fades in time", dreadOf(s).level < 5 && dreadLine(s) === "");
}
{
  const s = city();
  violenceDone(s, { name: "Callum Whitlock", fate: "dead", public: false, how: "Callum Whitlock was shot in a back room." });
  check("one private killing doesn't empty the city", dreadOf(s).level === 0);
}
check("scenes no longer write their own sequels", !/follow_up/.test(CONSEQUENCE_SYSTEM) && !/porn game/.test(CONSEQUENCE_SYSTEM));
check("the narrator is told not to invent offices and forms", /complaint desk/.test(NOT_PAPERWORK));
{
  const s = city();
  (s.deeds ??= []).push({ id: "d1", week: 1, summary: "You did a thing.", tags: [], public: false, witnesses: [], effects: [], source: "event", follow: { due: 1, situation: "Someone comes in about boots.", options: [] } } as never);
  s.arcology.week = 3;
  tickDeeds(s);
  check("an old save's waiting sequel is retired, not played", s.deeds![0].follow!.fired === true && !s.events.some((e) => e.id === "echo-d1"));
}
