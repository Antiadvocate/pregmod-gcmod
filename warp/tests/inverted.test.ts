/**
 * WHICH WAY IT POINTS. A fetish is what she does to others, the owner included, whatever their body.
 * Pointed at her, it says so: "foot worship (inverted)" is her wanting to worship feet.
 */
import { check } from "./harness.ts";
import { newGame } from "../src/engine/state.ts";
import { generatePerson } from "../src/engine/generate.ts";
import { refresh } from "../src/engine/obedience.ts";
import { natureLines, dominantStrength, reachOf } from "../src/engine/nature.ts";
import { desireLines } from "../src/engine/sexlife.ts";
import { fetishDef, FETISH_BY_ID } from "../src/data/intimacy.ts";
import { INVERTED } from "../src/data/inverted.ts";
import { spendWeek } from "../src/engine/spending.ts";
import { setAllowance } from "../src/engine/allowance.ts";
import { rng } from "../src/engine/rng.ts";

check("a receiver reads as her giving twin, inverted", FETISH_BY_ID.masochist.name === "sadist (inverted)" && FETISH_BY_ID.submissive.name === "dom (inverted)" && FETISH_BY_ID.bondage.name === "rigger (inverted)");
check("a giving one reads plain", FETISH_BY_ID.footworship.name === "foot worship" && FETISH_BY_ID.sissy.name === "sissification");
check("turned round, it says so", fetishDef({ name: "footworship", inverted: true })?.name === "foot worship (inverted)" && /worship feet/.test(fetishDef({ name: "footworship", inverted: true })!.note));
check("and it doesn't become her giving paraphilia", !fetishDef({ name: "footworship", inverted: true })!.becomes);
check("every inversion is written in full", Object.entries(INVERTED).every(([id, v]) => FETISH_BY_ID[id] && v.note && v.shows && v.is && v.aim && v.hint && v.gift));
check("no fetish text assumes a man on the other end", !Object.values(FETISH_BY_ID).some((f) => /\b(his cock|a man to|a man up|balls with|good boy)\b/.test(f.note)));

{
  const s = newGame({ seed: "inv", starting_slaves: 1 } as never);
  const her = Object.values(s.people).find((p) => p.status === "owned")!;
  her.persona.paraphilia = undefined; her.persona.quirk = undefined; her.persona.flaw = undefined;
  her.persona.intelligence = "average";
  Object.assign(her.bond, { fear: 10, bond: 50, hope: 60, resentment: 0 });
  her.psyche.relaxation = 2;
  refresh(her, s.memory[her.id]);
  her.persona.fetishes = [{ name: "footworship", strength: 50, known: true, inverted: true }];
  const nature = natureLines(s, her).join("\n");
  check("inverted foot worship: she's at your feet, not putting hers in your lap", /HER NATURE \(foot worship \(inverted\)\)[^\n]*offering to take your shoes off/.test(nature) && !/feet in your lap/.test(nature), nature);
  check("in bed it's her worshipping feet", desireLines(her, s).some((l) => /HER FETISH: foot worship \(inverted\)[^\n]*at someone's feet/.test(l)));
  check("and it doesn't make her dominant", dominantStrength(her) === 0);
  her.persona.fetishes = [{ name: "sissy", strength: 50, known: true, inverted: true }];
  check("inverted sissification: she wants to be made the sissy", /frills and pigtails|bow in her hair/.test(natureLines(s, her).join("\n")));

  her.persona.fetishes = [{ name: "findom", strength: 70, known: true, inverted: true }];
  setAllowance(her, 10_000);
  const cash = s.arcology.cash;
  let paid = "";
  for (let i = 0; i < 40 && !paid; i++) { her.purse = 50_000; paid = spendWeek(s, her, rng(`p${i}`)).find((l) => /envelope|into your hand/.test(l.text))?.text ?? ""; }
  check("inverted findom: she pays you", !!paid && s.arcology.cash > cash, [paid, reachOf(s, her, 70)]);
}

{
  let inverted = 0, invertible = 0;
  for (let i = 0; i < 400; i++) for (const f of generatePerson({ seed: `roll${i}` }).persona.fetishes) if (INVERTED[f.name]) { invertible++; if (f.inverted) inverted++; }
  check("some women's giving tastes point at them, most don't", invertible > 20 && inverted > invertible * 0.08 && inverted < invertible * 0.5, [inverted, invertible]);
}
