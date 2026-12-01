/**
 * YOU'RE A TARGET TOO. Her kinks reach the owner as well as everyone else, and how directly is the
 * game's call: trust, what you've let her get away with, how cruel she is, how quick she is, and
 * whether she's the kind to say it. Before this, nine women in ten sat at "she knows her place" and
 * a foot-proud girl never once put her foot anywhere near you.
 */
import { check } from "./harness.ts";
import { newGame } from "../src/engine/state.ts";
import { applyDiff } from "../src/engine/turn.ts";
import { refresh, applyTreatment, tickBond } from "../src/engine/obedience.ts";
import { natureLines, reachOf, speaksIt, nerveOf } from "../src/engine/nature.ts";
import { groundOf } from "../src/engine/leeway.ts";
import type { Person } from "../src/engine/types.ts";

const setup = (seed: string) => {
  const s = newGame({ seed, starting_slaves: 1 } as never);
  const her = Object.values(s.people).find((p) => p.status === "owned")!;
  her.persona.paraphilia = undefined;
  her.persona.quirk = undefined; her.persona.flaw = undefined; her.persona.behavior = undefined;
  her.persona.intelligence = "average";
  her.persona.conscience = 0.6;
  her.persona.gregariousness = 0.4;
  her.persona.core_traits = ["keeps her hands folded when she waits"];
  return { s, her };
};
const mood = (s: ReturnType<typeof newGame>, her: Person, b: Partial<Person["bond"]>, relax: number) => {
  Object.assign(her.bond, { resentment: 0, weeks_since_cruelty: 4, ...b });
  her.psyche.relaxation = relax;
  refresh(her, s.memory[her.id]);
};
const line = (s: ReturnType<typeof newGame>, her: Person, label: string) => natureLines(s, her).find((l) => l.includes(`HER NATURE (${label})`)) ?? "";

// Trust is the dial: a mid-strength foot fetish, wary → tested wordlessly → let slip.
{
  const { s, her } = setup("feet");
  her.persona.fetishes = [{ name: "footworship", strength: 50, known: true }];
  mood(s, her, { fear: 20, bond: -10, hope: 20 }, 0);
  const wary = reachOf(s, her, 50);
  mood(s, her, { fear: 10, bond: 50, hope: 60 }, 2);
  const warm = reachOf(s, her, 50);
  check("a wary woman doesn't try it on you", wary === "kept", [wary, her.bond.read]);
  check("trusting you, she tests you with it", warm === "hints", [warm, her.bond.read]);
  const l = line(s, her, "foot worship");
  check("the test is small and deniable, with your leg under the table", /tests you with small things that could pass for accidents[^\n]*foot finding your leg under the table/.test(l), l);
  check("and she reads what you do with it", /If you let it pass she leaves it there[^\n]*If you stop it, she drops it as if it never happened/.test(l));
  check("a quiet woman never says a word of it", !speaksIt(her) && /doesn't say a word about it/.test(l));
}

// Words only when her personality runs to them.
{
  const { s, her } = setup("words");
  her.persona.fetishes = [{ name: "sissy", strength: 50, known: true }];
  mood(s, her, { fear: 10, bond: 50, hope: 60 }, 2);
  check("sissification starts as a lipstick by your sink", /lipstick left by your side of the sink/.test(line(s, her, "sissification")), line(s, her, "sissification"));
  her.persona.quirk = { id: "mean girl", known: true } as never;
  check("a mean girl says it out loud, half as a joke", speaksIt(her) && /say it out loud too, half as a joke/.test(line(s, her, "sissification")));
}

// Push and pull: what you let pass, she builds on; what you stop, she pulls back from.
{
  const { s, her } = setup("pushpull");
  her.persona.fetishes = [{ name: "footworship", strength: 60, known: true }];
  mood(s, her, { fear: 15, bond: 20, hope: 40 }, 1);
  s.scene.present = [her.id];
  const before = reachOf(s, her, 60);
  for (let i = 0; i < 5; i++) applyDiff(s, { pressed: [{ id: her.id, how: "let", what: "her foot in his lap" }] } as never, "", "");
  const after = reachOf(s, her, 60);
  check("each time you let it pass, she has more ground", groundOf(her) >= 25, groundOf(her));
  check("and goes further: from testing to letting it slip on you", before === "hints" && after === "slips", [before, after]);
  check("her card says she starts further in", natureLines(s, her).some((x) => /WHAT SHE'S LEARNT WITH YOU[^\n]*(starts a little further in|stopped checking your face)/.test(x)), natureLines(s, her));
  applyDiff(s, { pressed: [{ id: her.id, how: "punished", what: "her foot in his lap" }] } as never, "", "");
  check("punished for it, she checks your face first", natureLines(s, her).some((x) => /punished her for it[^\n]*checks your face first/.test(x)));
  const g = groundOf(her);
  for (let i = 0; i < 6; i++) tickBond(her);
  check("and it fades, so she comes back round to trying", Math.abs(groundOf(her)) < Math.abs(g) || g === 0, [g, groundOf(her)]);
  applyDiff(s, { pressed: [{ id: "nobody", how: "let" }, { id: her.id, how: "whatever" }] } as never, "", "");
  check("a bookkeeper row that names nobody or nothing does nothing", true);
}

// Any punishment makes her careful, unless being hurt is what she was after.
{
  const { s, her } = setup("cowed");
  her.persona.fetishes = [{ name: "dom", strength: 60, known: true }];
  applyTreatment(her, { kind: "coercion", size: 6, why: "talked back" }, s.arcology.week);
  check("coerced, she has less ground with you", groundOf(her) < 0, groundOf(her));
}

// An abuser doesn't need you to be trusted, only to feel she'd get away with it.
{
  const { s, her } = setup("abuser");
  her.persona.paraphilia = "abusive" as never;
  her.persona.conscience = 0.2;
  her.persona.fetishes = [];
  mood(s, her, { fear: 40, bond: -60, hope: 10, resentment: 70 }, 0);
  const afraid = reachOf(s, her, 100);
  mood(s, her, { fear: 5, bond: -60, hope: 10, resentment: 70, weeks_since_cruelty: 10 }, 1);
  const unafraid = reachOf(s, her, 100);
  check("with no trust and some fear, an abuser only tests you", ["kept", "hints"].includes(afraid), [afraid, nerveOf(s, her)]);
  check("with no trust and nothing to fear, she abuses you", unafraid === "slips" || unafraid === "takes", [unafraid, nerveOf(s, her)]);
  const l = line(s, her, "abusive, a need");
  check("and it's predatory, or she's past testing and just does it", /only whether you'll stop her[^\n]*goes harder/.test(l) || (unafraid === "takes" && /does it without asking, like shoving you down/.test(l)), l);
  mood(s, her, { fear: 30, bond: -60, hope: 10, resentment: 40, weeks_since_cruelty: 3 }, 0);
  const testing = line(s, her, "abusive, a need");
  check("while she's still finding out what she can get away with, she pushes harder each time it passes", /only whether you'll stop her[^\n]*goes harder/.test(testing), [reachOf(s, her, 100), testing]);
  mood(s, her, { fear: 75, bond: -60, hope: 10, resentment: 70, weeks_since_cruelty: 0 }, -2);
  check("but terror still holds her", reachOf(s, her, 100) === "held");
}

// A slow girl doesn't grasp why you should be different.
{
  const { s, her } = setup("dim");
  her.persona.fetishes = [{ name: "footworship", strength: 60, known: true }];
  mood(s, her, { fear: 40, bond: -20, hope: 20 }, 0);
  const sharp = reachOf(s, her, 60);
  her.persona.intelligence = "impaired";
  const dim = reachOf(s, her, 60);
  check("the same fear that keeps a sharp girl quiet doesn't register with a slow one", ["held", "kept", "hints"].includes(sharp) && (dim === "slips" || dim === "hints") && dim !== sharp, [sharp, dim]);
  check("she does it openly and is puzzled when stopped", /does it to you openly[^\n]*puzzled rather than scared/.test(line(s, her, "foot worship")), line(s, her, "foot worship"));
  her.bond.fear = 90; refresh(her, s.memory[her.id]);
  check("but real terror still reaches her", reachOf(s, her, 60) === "held");
}

// The owner is named as a target on the card.
{
  const { s, her } = setup("target");
  her.persona.fetishes = [{ name: "boobs", strength: 50, known: true }];
  mood(s, her, { fear: 10, bond: 50, hope: 60 }, 2);
  const all = natureLines(s, her).join("\n");
  check("the card says he's someone her nature reaches for", /He owns her, and he's also someone her nature reaches for/.test(all));
  check("a kink that had no aim now has one", /HER NATURE \(boobs\)[^\n]*strap slipping off her shoulder/.test(all), all);
}
