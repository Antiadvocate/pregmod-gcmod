import { check } from "./harness";
import { newGame } from "../src/engine/state";
import { unhedge, untic, unrepeat } from "../src/engine/unfuss";
import { dialsOf } from "../src/engine/speech";

// Check-ins go; the thing she actually said stays.
{
  const a = unhedge(`"The door. I can't sleep with it open. I just don't want to get it wrong."`);
  check("a check-in is cut from what she says", a === `"The door. I can't sleep with it open."`, a);
  const b = unhedge(`"So is that it? You just look at them?" She waits. "My feet are just feet."`);
  check("'is that it?' goes", !/is that it/i.test(b) && /just feet/.test(b), b);
  const c = unhedge(`"You want my feet." She sits. "I'm not being clever at you. I just don't want to get it wrong."`);
  check("a quote that's only checking in goes whole when she said something else", c === `"You want my feet." She sits.`, c);
  const d = unhedge(`"Are you sure?"`);
  check("but never all she said", d === `"Are you sure?"`, d);
}

// Her tics, at a human rate.
{
  const s = newGame({ seed: "unfuss", starting_slaves: 1 } as never);
  const p = Object.values(s.people).find((x) => x.status === "owned")!;
  p.origin.nationality = "German";
  p.persona.speech = undefined;
  const d = dialsOf(p);
  d.opener = "See,"; d.fillers = ["like"]; d.second = { language: "German", fluency: 0.4 };
  let kept = 0;
  for (let i = 0; i < 40; i++) if (/"See,/.test(untic(`"See, Sir, it's fine."`, p, `t${i}`))) kept++;
  check("her opener comes out in about one reply in four", kept > 3 && kept < 18, kept);
  check("and never two replies running", !/"See,/.test(untic(`"See, Sir, it's fine."`, p, "x", `"See, I told you."`)));
  const a = untic(`"Ach. It's cold. Ach, no, the other one."`, p, "y");
  check("a word of her own language once a reply", (a.match(/Ach/g) ?? []).length === 1 && /No, the other one/.test(a), a);
  check("and not two replies running", !/Ach/.test(untic(`"Ach, no, the other one."`, p, "z", `"Ach. Fine."`)));
  const f = untic(`"It's, like, cold, like, all night, like, every night."`, p, "w");
  check("a filler once a reply", (f.match(/\blike\b/g) ?? []).length === 1, f);
}

// The same gesture again.
{
  const prior = [`She tucks her hair behind her ear. "Sir."`];
  const a = unrepeat(`She tucks her hair behind her ear. "The door," she says.`, prior);
  check("a gesture she made last reply is cut", a === `"The door," she says.`, a);
  const b = unrepeat(`She's back in the doorway, holding a small tin in one hand and a towel in the other, and she's put her hair behind her ears. "Sir."`, prior);
  check("from a long sentence, only that clause", /small tin/.test(b) && !/hair/.test(b), b);
  const c = unrepeat(`Her hands are in her lap. She waits. Her hands are folded.`, []);
  check("the same gesture twice in one reply keeps the first", c === `Her hands are in her lap. She waits.`, c);
  const e = unrepeat(`"Sir." Her eyes are on the blanket. "You leave it open."`, [`Her eyes drop to the floor.`]);
  check("her quotes either side of a cut gesture become one", e === `"Sir. You leave it open."`, e);
  check("speech with a gesture in it is hers, and stays", unrepeat(`"Fine," she says, tucking her hair behind her ear.`, prior) === `"Fine," she says, tucking her hair behind her ear.`);
}
