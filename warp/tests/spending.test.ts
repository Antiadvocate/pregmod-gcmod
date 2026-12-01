/**
 * WHAT HER MONEY DOES. An allowance used to be a number in and a line out: she "bought jewellery",
 * the jewellery never existed, and nothing about her changed. Now it stays, it fits her, and things
 * happen because she has it.
 */
import { check } from "./harness.ts";
import { newGame } from "../src/engine/state.ts";
import { endWeek } from "../src/engine/week.ts";
import { personCard } from "../src/engine/prompts.ts";
import { refresh } from "../src/engine/obedience.ts";
import { setAllowance } from "../src/engine/allowance.ts";
import { spendWeek, belongingsOf } from "../src/engine/spending.ts";
import { rng } from "../src/engine/rng.ts";

const house = (seed: string, n = 1) => {
  const s = newGame({ seed, starting_slaves: n } as never);
  s.arcology.cash = 50_000_000;
  const women = Object.values(s.people).filter((p) => p.status === "owned");
  return { s, women };
};

// What she buys stays, and it's hers.
{
  const { s, women: [her] } = house("stays");
  her.persona.fetishes = [{ name: "footworship", strength: 90, known: true }];
  Object.assign(her.bond, { fear: 10, bond: 30, hope: 40, resentment: 0 });
  refresh(her, s.memory[her.id]);
  setAllowance(her, 50_000);
  const hope = her.bond.hope;
  for (let i = 0; i < 16; i++) endWeek(s);
  const mine = belongingsOf(her).filter((b) => !b.for);
  check("over a few months she owns things she bought", mine.length >= 3, belongingsOf(her));
  check("and they fit her: a foot-proud girl buys for her feet", mine.some((b) => /pedicure|anklet|toe rings/.test(b.what)), mine.map((b) => b.what));
  check("her card knows what she has", /WHAT HER MONEY HAS DONE\. Things she's bought herself/.test(personCard(s, her, "")));
  check("weeks of her own money change how she carries herself", /like a woman with choices/.test(personCard(s, her, "")));
  check("and give her something to hope with", her.bond.hope > hope - 5 || her.bond.hope >= 50, [hope, her.bond.hope]);
  check("the report says what she bought", s.reports.some((r) => r.lines.some((l: { text: string }) => /of her allowance on/.test(l.text))));
}

// A woman who doesn't trust you saves it to get out, and stops when she trusts you.
{
  const { s, women: [her] } = house("saving");
  Object.assign(her.bond, { fear: 20, bond: -70, hope: 10, resentment: 60 });
  refresh(her, s.memory[her.id]);
  setAllowance(her, 10_000);
  her.purse = 0;
  const lines = spendWeek(s, her, rng("x"));
  check("she starts keeping it, and hides it", her.saving_for === "a way out" && lines.some((l) => /careful nobody sees/.test(l.text)), lines);
  check("her card says it's for getting out", /It's for getting out/.test(personCard(s, her, "")));
  Object.assign(her.bond, { fear: 5, bond: 90, hope: 90, resentment: 0, weeks_since_cruelty: 30 });
  refresh(her, s.memory[her.id]);
  const after = spendWeek(s, her, rng("y"));
  check("trusting you, she stops", !her.saving_for && after.some((l) => /stopped putting her allowance aside/.test(l.text)), after);
}

// A present for you says what she wants from you, as directly as she dares.
{
  const { s, women: [her] } = house("gift");
  her.persona.fetishes = [{ name: "sissy", strength: 70, known: true }];
  her.persona.intelligence = "average";
  Object.assign(her.bond, { fear: 5, bond: 80, hope: 80, resentment: 0 });
  refresh(her, s.memory[her.id]);
  setAllowance(her, 20_000);
  let gift: string | undefined;
  for (let i = 0; i < 80 && !gift; i++) { her.purse = 100_000; gift = spendWeek(s, her, rng(`g${i}`)).find((l) => /bought you something/.test(l.text))?.text; }
  check("trusting you, she buys you something", !!gift);
  check("and it's her kink aimed at you", /satin panties and a lipstick, in your size/.test(gift ?? ""), gift);
  check("it's on her card, for the next scene", /She bought the owner a pair of satin panties/.test(personCard(s, her, "")));
}

// The ones who aren't paid notice; a friend gets a present.
{
  const { s, women } = house("house", 4);
  const [her, ...rest] = women;
  for (const x of rest) { x.allowance = 0; x.bond.resentment = 60; }
  setAllowance(her, 20_000);
  her.persona.gregariousness = 0.9;
  const seen: string[] = [];
  for (let i = 0; i < 120; i++) { her.purse = 100_000; seen.push(...spendWeek(s, her, rng(`h${i}`)).map((l) => l.text)); }
  check("the unpaid notice who's paid", seen.some((t) => /gets paid and she doesn't/.test(t)));
  check("a sociable one treats the house", seen.some((t) => /for (the whole|everyone|every room)/.test(t)), seen.slice(0, 5));
}

// A slow girl gets taken.
{
  const { s, women: [her] } = house("dim");
  her.persona.intelligence = "impaired";
  setAllowance(her, 20_000);
  const seen: string[] = [];
  for (let i = 0; i < 60; i++) { her.purse = 100_000; seen.push(...spendWeek(s, her, rng(`d${i}`)).map((l) => l.text)); }
  check("a slow girl loses money to someone", seen.some((t) => /doesn't quite understand how/.test(t)));
}
