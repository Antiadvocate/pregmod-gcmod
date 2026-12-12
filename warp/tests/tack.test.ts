/**
 * HOW SHE PLAYS IT — the dice that decide whether she answers straight, lies, leaves half out,
 * works him, drifts or doesn't know (engine/tack), the lies she has to keep straight, and the neat
 * last line taken off what she says.
 */
import { check } from "./harness.ts";

const { newGame } = await import("../src/engine/state.ts");
const { dealingOf, dealingLine, rollTack, tackLine, recordLie, liesLine, liesOut, unbutton } = await import("../src/engine/tack.ts");
const { takePlan, agendaBrief } = await import("../src/engine/agenda.ts");
const { personCard } = await import("../src/engine/prompts.ts");
type TackKind = import("../src/engine/tack.ts").TackKind;

const s = newGame({ seed: "tack", starting_slaves: 12 } as never);
const women = Object.values(s.people).filter((p) => p.status === "owned" && p.age >= 18);
const her = women[0];

/* ── her nature ────────────────────────────────────────────────────────────────────────────── */

const d = dealingOf(her);
check("her dealing is rolled once and kept", dealingOf(her) === d && her.persona.dealing === d && d.ploys.length === 2 && d.ploys[0] !== d.ploys[1], d);
check("a household doesn't share one way with the truth", new Set(women.map((p) => dealingOf(p).bent)).size >= 3 && Math.max(...women.map((p) => dealingOf(p).guile)) - Math.min(...women.map((p) => dealingOf(p).guile)) > 0.4, women.map((p) => dealingOf(p)));
check("it's on her card as prose", /HOW SHE IS WITH THE TRUTH/.test(personCard(s, her)) && dealingLine(her).length > 300);

/* ── the roll ──────────────────────────────────────────────────────────────────────────────── */

const count = (p: typeof her, n = 400) => {
  const c: Partial<Record<TackKind, number>> = {};
  for (let i = 0; i < n; i++) { const k = rollTack(p, `t${i}`); c[k] = (c[k] ?? 0) + 1; }
  return c;
};
const liar = women[1], honest = women[2];
liar.persona.dealing = { ...dealingOf(liar), guile: 0.95 }; liar.bond.resentment = 60; liar.bond.bond = -20; liar.bond.fear = 20; liar.psyche.relaxation = 0;
honest.persona.dealing = { ...dealingOf(honest), guile: 0.05, sureness: 0.9 }; honest.bond.bond = 80; honest.bond.fear = 0; honest.bond.resentment = 0; honest.psyche.relaxation = 2;
const cl = count(liar), ch = count(honest);
check("a resentful woman with guile lies and works him far more than a devoted one without", (cl.lie ?? 0) > 3 * (ch.lie ?? 0) + 20 && (cl.works ?? 0) > (ch.works ?? 0), [cl, ch]);
check("nobody lies every time, and everyone sometimes just answers", (cl.plain ?? 0) > 40 && (cl.lie ?? 0) < 200, cl);
check("the same turn rolls the same way twice", rollTack(liar, "same") === rollTack(liar, "same"));
check("she doesn't play two turns running the same way, unless it's plain", Array.from({ length: 200 }, (_, i) => rollTack(liar, `r${i}`, "lie")).every((k) => k !== "lie"));
const scared = women[3];
scared.bond.fear = 90; scared.psyche.relaxation = -6;
check("a terrified woman just answers", count(scared, 50).plain === 50);
check("a good liar's lie isn't flagged in the narration and a poor one's is", /nothing in the narration gives her away/.test(tackLine(liar, "lie", "x")) && /doesn't quite go along/.test(tackLine(honest, "lie", "x")));

/* ── the plan carries it, and the lie is kept ──────────────────────────────────────────────── */

const brief = agendaBrief(s, { id: "m", log: [], tack: { [liar.id]: "lie" } }, [liar]);
check("the plan is told how she plays it, and asks for the lie", /How she plays it this time: This time she lies to him/.test(brief) && /LIE: what she tells him => what's really so/.test(brief));
const first = liar.name.split(" ")[0];
const planned = takePlan(`<plan>\n${first} | WANTS: an afternoon off | KEEPING BACK: where she was | NOTICED: he's tired | LIE: she was in the laundry all morning => she was asleep in the store room\n</plan>\n\n"In the laundry, Master."`, [liar]);
check("the lie comes off the plan", planned.lies[liar.id]?.said.includes("laundry") && planned.lies[liar.id]?.truth.includes("store room") && !planned.prose.includes("store room"), planned);
check("an empty lie slot is not a lie", !takePlan(`<plan>\n${first} | WANTS: food | KEEPING BACK: nothing | NOTICED: rain | LIE: none => none\n</plan>\nHi.`, [liar]).lies[liar.id]);
recordLie(s, liar, planned.lies[liar.id].said, planned.lies[liar.id].truth);
recordLie(s, liar, planned.lies[liar.id].said, planned.lies[liar.id].truth);
check("it's kept once, and goes on her card to be told the same way", liar.lies?.length === 1 && /AREN'T SO/.test(liesLine(liar)) && /store room/.test(personCard(s, liar)));
// A poor liar's story falls apart within a few weeks.
const poor = women[4];
poor.persona.dealing = { ...dealingOf(poor), guile: 0 };
recordLie(s, poor, "she ate with the others", "she gave her dinner to the new girl");
const week0 = s.arcology.week;
let found: { person: string; text: string }[] = [];
for (let w = 1; w <= 30 && !found.some((x) => x.person === poor.id); w++) { s.arcology.week = week0 + w; found = liesOut(s); }
check("a lie comes out in the week's report, and her card then says he knows", found.some((x) => x.person === poor.id && /gave her dinner/.test(x.text)) && /FOUND OUT/.test(liesLine(poor)) && !!poor.lies?.[0].out, found);
s.arcology.week = week0;

/* ── the button ────────────────────────────────────────────────────────────────────────────── */

const many = (text: string, p?: typeof her) => Array.from({ length: 40 }, (_, i) => unbutton(text, p, `b${i}`));
const quip = `She shrugs. "You had the car and I didn't make it all the way here on a bike. It's a ride."`;
const cutN = many(quip).filter((x) => !x.includes("It's a ride")).length;
check("the neat last line comes off about half the time", cutN >= 10 && cutN <= 30 && many(quip).every((x) => x.includes("It's a ride") || x.endsWith("on a bike.\"")), cutN);
check("an answer, a plea, a title or a question is never cut", many(`"I was in the kitchen all morning with the others. Yes, Master."`).every((x) => x.includes("Yes, Master.")) && many(`"I don't know where she went after the bell rang. Do you?"`).every((x) => x.includes("Do you?")));
check("the comma before 'she says' survives the cut", many(`"I had the keys the whole time I was down there in the dark. Nobody asked," she says.`).some((x) => x.includes(`in the dark," she says.`)));
check("a one-sentence line, the narration and the options are left alone", unbutton(`He nods. It's done.\n\n"Fine."\n\nOPTIONS:\n- "Good. Go."`, undefined, "z") === `He nods. It's done.\n\n"Fine."\n\nOPTIONS:\n- "Good. Go."`);
const talker = women[5];
talker.persona.speech = { ...(await import("../src/engine/speech.ts")).dialsOf(talker), sentence: 16 };
const joined = unbutton(`"Lagos. Flat over a tailor's. Small. We had one window and my mother kept a goat."`, talker, "j");
check("a run of fragments from a woman who talks in long sentences is joined up", /Lagos, flat over a tailor's, small\./.test(joined), joined);
talker.persona.speech = { ...talker.persona.speech!, sentence: 5 };
check("and left alone in the mouth of one who really talks that way", unbutton(`"Lagos. Flat over a tailor's. Small. We had one window and my mother kept a goat."`, talker, "j").includes("Lagos. Flat"));

/* ── the film cut ──────────────────────────────────────────────────────────────────────────── */

const { unbeat, plainer } = await import("../src/engine/tack.ts");
const { theirBusiness, openMoment, noteMoment, momentsOf } = await import("../src/engine/moments.ts");
const film = `She looks at the desk.\n\n"I was in the kitchen."\n\nA beat.\n\n"Practising."\n\nShe rubs her arm. That's not all of it and you can both tell. Her toes curl.\n\n"Afraid? A little." A breath. "You own me."\n\nOPTIONS:\n- Hold her`;
const flat = unbeat(film);
check("a bare pause goes, and the speech it cut in two is one run of talk again", flat.includes(`"I was in the kitchen. Practising."`) && flat.includes(`"Afraid? A little. You own me."`) && !/A beat|A breath/.test(flat), flat);
check("the narrator explaining her goes, with the narration after it, and what she did before it stays", flat.includes("She rubs her arm.") && !/you can both tell|toes curl/.test(flat), flat);
check("the options are left as they were", flat.endsWith("OPTIONS:\n- Hold her"));
check("a tell with her line still to come in the paragraph loses only its own sentence", unbeat(`She shrugs, and you can see her deciding. She sits. "Fine," she says.`) === `She sits. "Fine," she says.`, unbeat(`She shrugs, and you can see her deciding. She sits. "Fine," she says.`));
const two = `"Where were you?"\n\n"The laundry."\n\nA pause.\n\n"All morning?"`;
check("with two people talking the pause goes but nobody's lines are joined", plainer(two, "p") === `"Where were you?"\n\n"The laundry."\n\n"All morning?"`, plainer(two, "p"));
check("prose with nothing wrong in it comes back as it went in", unbeat(`She sits down and eats.\n\n"It's good," she says.`) === `She sits down and eats.\n\n"It's good," she says.`);

// What two of the other women have both been doing is named as the house's, not hers.
const [a, b, c] = women.slice(6, 9);
for (const x of [a, b]) {
  const id = openMoment(s, { person: x.id, title: "With her", source: "encounter", happened: `You send for her.`, ready: true });
  noteMoment(s, id, [{ role: "scene", text: `She stands with her arms crossed over her tits and looks at the corner of your desk. "Yes," she says.` }]);
}
const mine = momentsOf(s).find((x) => x.id === openMoment(s, { person: c.id, title: "With her", source: "encounter", happened: "You send for her.", ready: true }))!;
check("staging two other women already share is named as theirs", /WHAT THE OTHER WOMEN DO/.test(theirBusiness(s, c, mine)) && /arms crossed/.test(theirBusiness(s, c, mine)), theirBusiness(s, c, mine));
check("the narrator's own closing line goes too", unbeat(`"Yokohama, Master. A flat over a laundry."\n\nShe stops there. That's it. She looks at the window.`) === `"Yokohama, Master. A flat over a laundry."\n\nShe looks at the window.`, unbeat(`"Yokohama, Master. A flat over a laundry."\n\nShe stops there. That's it. She looks at the window.`));

/* ── her own summing-up ────────────────────────────────────────────────────────────────────── */

const day = `"I'd eat something sitting down. Then I'd find a bench in the sun and stay there. That's it. That's the whole day, Master. I'm not complicated."`;
check("a line summing herself up goes every time, wherever it falls", many(day).every((x) => x === `"I'd eat something sitting down. Then I'd find a bench in the sun and stay there."`), many(day)[0]);
check("the ones the model reaches for most all go", ["That's all I'm asking.", "Nothing to tell.", "That's the short version.", "That's who I miss.", "So yeah.", "That's the confession, no charge.", "You asked straight, so I'm telling you straight, no bullshit.", "That was the week.", "Is that what you wanted to hear?"]
  .every((c) => unbutton(`"I counted the sheets twice and came up one short again. ${c}"`, undefined, "c") === `"I counted the sheets twice and came up one short again."`));
check("but never when it's all she said, or what she said first", unbutton(`"That's it."`, undefined, "c") === `"That's it."` && unbutton(`"That's the one. The grey one with the torn ear, by the door."`, undefined, "c").startsWith(`"That's the one.`));
check("a real sentence that only starts the same way stays", unbutton(`"The club was on the corner by the tailor's shop. That's where I learned the pole, the year I turned nineteen."`, undefined, "c").includes("learned the pole") && unbutton(`"I asked about the van and the price. That's not what I wanted to ask."`, undefined, "c").includes("not what I wanted"));
const alone = unbutton(`"I woke up late and missed the bell."\n\nShe shrugs. "That's all it was."\n\nShe looks at the floor.`, undefined, "c");
check("a quote that's nothing else goes, and the paragraph keeps what she did", alone === `"I woke up late and missed the bell."\n\nShe shrugs.\n\nShe looks at the floor.`, alone);
check("unless a 'she says' hangs off it", unbutton(`"I woke up late."\n\n"That's all," she says.`, undefined, "c").includes(`"That's all," she says.`));

/* ── how long she's been a slave ───────────────────────────────────────────────────────────── */

const { yearsOf, seasonedLine } = await import("../src/engine/seasoned.ts");
const big = newGame({ seed: "seasoned", starting_slaves: 12 } as never);
const all = Object.values(big.people).filter((p) => p.status === "owned" && p.age >= 18);
const ys = all.map((p) => yearsOf(p));
check("most of a household has been owned for years, and it's rolled once", ys.filter((y) => y >= 2 || y < 0).length >= all.length / 3 && all.every((p, i) => yearsOf(p) === ys[i] && p.origin.slave_years === ys[i]), ys);
check("nobody was a slave before she was old enough to have had her old job", all.every((p) => yearsOf(p) <= Math.max(0, p.age - 18)), all.map((p) => [p.age, yearsOf(p)]));
const old = all[0]; old.origin.slave_years = 8;
const fresh = all[1]; fresh.origin.slave_years = 0; fresh.origin.acquired_week = big.arcology.week;
const born = all[2]; born.origin.slave_years = -1;
check("her card says what the years have made of her", /about eight years/.test(personCard(big, old)) && /old hand/.test(seasonedLine(big, old)) && /free woman until a few months ago/.test(seasonedLine(big, fresh)) && /all her life/.test(seasonedLine(big, born)));
check("the past is hers to give a little at a time, and the place is ordinary to the people in it", /a little at a time/.test(personCard(big, old)) && /HER PAST COMES OUT A LITTLE AT A TIME/.test((await import("../src/engine/prompts.ts")).CONVERSATION) && /ORDINARY PLACE/.test((await import("../src/engine/prompts.ts")).HOUSE_STYLE));
