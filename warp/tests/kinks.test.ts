/**
 * KINKS — every fetish turns up, fitted to who she is, and a woman with several gets all of them.
 */
import { check } from "./harness.ts";
import { generatePerson } from "../src/engine/generate.ts";
import { newGame } from "../src/engine/state.ts";
import { fit, tickAwakening, leaningOf, FETISH_BASE } from "../src/engine/kinks.ts";
import { FETISHES } from "../src/data/intimacy.ts";
import { DOMINANT } from "../src/engine/nature.ts";
import { desireLines } from "../src/engine/sexlife.ts";

{
  const seen = new Set<string>();
  for (let i = 0; i < 3000; i++) for (const f of generatePerson({ seed: `k-${i}` }).persona.fetishes) seen.add(f.name);
  const missing = FETISHES.filter((f) => f.id !== "none" && !seen.has(f.id)).map((f) => f.id);
  check("every fetish turns up in the population", missing.length === 0, missing);
  check("and every one has odds", FETISHES.every((f) => f.id === "none" || FETISH_BASE[f.id]), FETISHES.filter((f) => f.id !== "none" && !FETISH_BASE[f.id]).map((f) => f.id));
}

{
  const dominant = (career: string) => {
    let n = 0;
    for (let i = 0; i < 1500; i++) n += generatePerson({ seed: `${career}-${i}`, career }).persona.fetishes.filter((f) => DOMINANT.has(f.name)).length;
    return n;
  };
  const dom = dominant("dominatrix"), nun = dominant("nun");
  check("a dominatrix is far likelier to be into being on top than a nun", dom > nun * 1.7, { dom, nun });
  const base = { career: "office worker", traits: [], conscience: 0.6, education: 40, intelligence: "average", attachment: "secure", attracted_to: "men", gregariousness: 0.5 };
  check("a fastidious woman is almost never into scat", fit("scat", { ...base, flaw: "fastidious" }) < 0.1);
  check("a perverted one is", fit("scat", { ...base, quirk: "perverted" }) > 2);
  check("a shamefast one doesn't want the window", fit("exhibitionism", { ...base, flaw: "shamefast" }) < 0.2);
}

{
  // A house of women with nothing in particular finds things, and different things.
  const s = newGame({ seed: "awaken", starting_slaves: 8 });
  const house = Object.values(s.people).filter((p) => p.status === "owned");
  for (const p of house) p.persona.fetishes = [{ name: "none", strength: 0, known: false }];
  for (let w = 0; w < 160; w++) { s.arcology.week++; tickAwakening(s); }
  const kinds = new Set(house.flatMap((p) => p.persona.fetishes.map((f) => f.name)).filter((x) => x !== "none"));
  check("women find tastes they didn't arrive with", house.filter((p) => p.persona.fetishes.some((f) => f.name !== "none")).length >= 6, house.map((p) => p.persona.fetishes.length));
  check("and the house doesn't all find the same one", kinds.size >= 8, [...kinds]);
}

{
  const p = generatePerson({ seed: "lean" });
  p.persona.fetishes = [{ name: "buttslut", strength: 80, known: true }, { name: "bondage", strength: 50, known: true }];
  p.acts = { anal: 12 };
  check("a scene leans to the taste that's had least done about it", leaningOf(p, 0) === "bondage", leaningOf(p, 0));
  check("and the card says she's into more than one thing", desireLines(p).some((l) => /MORE THAN ONE THING/.test(l) && /rigger \(inverted\)/.test(l)));
}
