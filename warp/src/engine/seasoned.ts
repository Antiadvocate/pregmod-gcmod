/**
 * HOW LONG SHE'S BEEN A SLAVE — because the game never said, and so everybody arrived yesterday.
 *
 * Her card had what she did before and how she was taken, and nothing about when. A model reading
 * "was a housewife, grieving the husband and home she lost" writes a woman a week into the worst
 * thing that ever happened to her, and it wrote every woman in the house that way: cold, raw,
 * talking about her mother and the life she lost, treating the collar as a fresh catastrophe. In a
 * world where slavery has been ordinary for a generation that's the rare case. Most women on the
 * market have been owned for years, by other people before this owner, and being owned is the
 * settled background of their lives, the way a job or a marriage is; what they have feelings about
 * is this house, these people, today.
 *
 * So each woman gets a number of years, rolled once from her id and bounded by her age and what
 * she did before, and her card says what that has made of her. Somebody really new to it is still
 * possible, and is now the exception she ought to be.
 */
import type { Person, SaveState } from "./types";
import { rng } from "./rng";

/** Years a slave before the owner bought her. −1 is born to it; 0 is this year. */
export function yearsOf(p: Person): number {
  const o = p.origin;
  if (typeof o.slave_years === "number") return o.slave_years;
  let y: number;
  if (o.acquired_how === "born to it") y = -1;
  else {
    const r = rng(`${p.id}:seasoned`);
    // What she did before takes an adult to have done, so there's a limit to how far back it goes.
    const most = Math.max(0, p.age - (o.career === "student" ? 18 : 21));
    const x = r();
    y = x < 0.15 ? 0 : x < 0.35 ? 1 : x < 0.65 ? 2 + Math.floor(r() * 3) : x < 0.9 ? 5 + Math.floor(r() * 6) : 11 + Math.floor(r() * 8);
    y = Math.min(y, most);
  }
  o.slave_years = y;
  return y;
}

const num = (n: number) => ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"][n] ?? String(n);

/** For her card, and for whoever writes her portrait: what those years have made of her. */
export function seasonedLine(s: SaveState, p: Person): string {
  if (p.status !== "owned" && p.status !== "indentured") return "";
  const before = yearsOf(p);
  const here = Math.max(0, s.arcology.week - (p.origin.acquired_week ?? s.arcology.week));
  const today = "So what she's got on her mind on an ordinary day is the ordinary day: who in the house is getting on her nerves and who she likes, what she's hoping to get out of this week, what she's good at and whether anyone's noticed, her body and what's being done with it, the gossip, the food, and where she stands with the owner, and that's what she talks about when she talks, the way anybody talks about the life they're in the middle of.";
  if (before < 0) return `HOW LONG SHE'S BEEN A SLAVE: all her life, since she was born to it in an arcology, so the collar and the title and people being bought and sold are simply how the world is arranged, about as remarkable to her as rent is to a free woman, and she's never spent a minute grieving a freedom she never had. What her card calls her old trade is the work her previous owners trained her up for. ${today}`;
  if (before >= 5) return `HOW LONG SHE'S BEEN A SLAVE: about ${num(before)} years, under other owners before this one, so the shock of it wore off a long time ago and she's an old hand at being owned, who knows how a house works and how to get comfortable in one and what's worth making a fuss over. Her life before is a long way behind her now, a fact about her like where she went to school, which she'll mention if it happens to come up and otherwise doesn't carry around with her. ${today}`;
  if (before >= 2) return `HOW LONG SHE'S BEEN A SLAVE: about ${num(before)} years, and she had another owner or two before this one, so she's well past the stage of being stunned by it and has got on with working out how to live decently inside it, the way people do with anything that isn't going to change. She remembers her old life perfectly well and has mostly stopped measuring things against it. ${today}`;
  if (before === 1 || here >= 30) return `HOW LONG SHE'S BEEN A SLAVE: a bit over a year, which is long enough that the worst of the shock is behind her and she knows the routines and the unwritten rules, though she still has the odd day when it catches her sideways and she thinks about how things used to be. Most days she doesn't, because there's too much going on right here. ${today}`;
  return `HOW LONG SHE'S BEEN A SLAVE: hardly any time at all, because she was a free woman until a few months ago, which makes her the unusual one in a city where nearly everybody wearing a collar has worn it for years. It's all still new to her and it shows, in what she doesn't know how to do yet and in how often her old life is the thing she compares everything to, and the women who've been at it longer find her a bit much.`;
}
