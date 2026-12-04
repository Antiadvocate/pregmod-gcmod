/**
 * WHY SHE'S HERE — a sulking slave sent up to the owner knows what she's sulking over, from her own
 * memory, and the conversation rules have her say it when asked rather than go round it.
 */
import { check } from "./harness.ts";
import "../src/data/story/index.ts";
import { newGame } from "../src/engine/state.ts";
import { EVENT_BY_ID } from "../src/engine/events.ts";
import { remember } from "../src/engine/memory.ts";
import { CONVERSATION } from "../src/engine/prompts.ts";
{
  const s = newGame({ seed: "sulk", starting_slaves: 1 } as never);
  const p = Object.values(s.people).find((x) => x.status === "owned")!;
  p.bond.bond = -90; p.bond.fear = 0; p.bond.resentment = 95; p.psyche.arousal = 0;
  remember(s.memory[p.id], { content: "The owner had me whipped in the atrium in front of the new girls, and I counted every stroke out loud because he told me to and I will never forgive him for making me coun", week: s.arcology.week, importance: 8, charge: "sharp" });
  const seed = EVENT_BY_ID["slave_checkin"].seed(s, { person: p } as never);
  check("the sulking slave knows what she's sulking over", /whipped in the atrium/.test(seed), seed);
  check("a clipped memory ends on a whole clause", !/coun\.?"/.test(seed) && /"[^"]+\."/.test(seed), seed);
  check("and she'll say it straight when asked", /tell you that, straight out/.test(seed));
}
check("a direct question gets the answer first", /the answer is the first thing out of her mouth/.test(CONVERSATION));
check("pushing her makes her plainer, not vaguer", /gets plainer and faster/.test(CONVERSATION));

// THE OTHER HALF OF THE HOUSE: the women who like it, sell it well, or have learned to spend it.
import { CLASSICS } from "../src/engine/classics.ts";
import { reasonsOf, WANT_SYSTEM } from "../src/engine/wants.ts";
{
  const s = newGame({ seed: "good-night", starting_slaves: 2 } as never);
  const [pro, scared] = Object.values(s.people).filter((x) => x.status === "owned");
  pro.origin.career = "prostitute"; pro.assignment = "whore"; pro.persona.behavior = { flaw: "none", worn: 0 } as never;
  pro.bond.bond = -40; pro.bond.resentment = 60; pro.bond.fear = 10;
  scared.origin.career = "librarian"; scared.skills.oral = 5; scared.skills.vaginal = 5; scared.skills.anal = 0; scared.skills.whoring = 0;
  scared.bond.fear = 70; scared.bond.bond = -10; scared.persona.behavior = { flaw: "none", worn: 0 } as never;
  const fits = (id: string, who: typeof pro) => CLASSICS.find((d) => d.id === id)!.candidates(s).some((c) => c.person?.id === who.id);
  check("a whore who knows her trade comes home pleased with her night", fits("cl_good_night", pro));
  check("and shows off what she's good at", fits("cl_shows_off", pro));
  check("and doesn't cover herself in the shower or turn clients away out of pride", !fits("cl_shower", pro) && !fits("cl_whore_refuses", pro));
  check("a frightened slave angles for the owner's favour", fits("cl_angling", scared));
  check("which is a reason she wants something this week", reasonsOf(s, scared).some((r) => r.tag === "angle"));
  check("and the pro's trade is one too", reasonsOf(s, pro).some((r) => r.tag === "pleasure"));
  check("the want writer knows frightened slaves curry favour and wants can be filthy", /curries favour/.test(WANT_SYSTEM) && /filthy as sad/.test(WANT_SYSTEM));
}

// EVERY WOMAN SOUNDS LIKE HERSELF: her voice is in every line, and the shared slave-speech block
// hands nobody stock lines to repeat.
import { SLAVE_SPEECH } from "../src/engine/self.ts";
check("the narrator is told every woman sounds like herself, in every line", /EVERY WOMAN SOUNDS LIKE HERSELF/.test(CONVERSATION) && /in every line she says/.test(CONVERSATION));
check("and her small habits of speech aren't rationed to once a scene", !/once in a scene at most/.test(CONVERSATION));
check("the slave-speech block quotes no stock lines", !/"/.test(SLAVE_SPEECH), SLAVE_SPEECH);

// NOBODY TALKS FOR PAGES: an ordinary answer is capped, stumbling is rarer and her own, a reply far
// past her length is rewritten, and an owner who says he hates long talk gets short answers.
import { readInstructions, captureInstructions, brief } from "../src/engine/agreements.ts";
import { liveDials, speechLine, voiceMiss, driftLine } from "../src/engine/speech.ts";
{
  const s = newGame({ seed: "talky", starting_slaves: 1 } as never);
  const p = Object.values(s.people).find((x) => x.status === "owned")!;
  p.persona.speech = { ...p.persona.speech!, words: 89, sentence: 6, fumble: 0.32 };
  p.psyche.relaxation = 0;
  check("nobody's ordinary answer runs to ninety words", liveDials(p).words <= 45, liveDials(p).words);
  const long = Array.from({ length: 8 }, () => "So I figured I'd ask first, seeing as how you're the one paying for all of this, Master.").map((x) => x);
  check("a reply three times her length gets rewritten", /cut her down/.test(voiceMiss(p, long)), voiceMiss(p, long));
  check("and named next time", /she said \d+ words/.test(driftLine(p, long)));
  check("a reply with no stumbles isn't sent back for more", !/fumble/.test(driftLine(p, ["Yes, Master.", "I will.", "Right away."])));
  check("'I hate talking endlessly' is heard as an order", readInstructions("I hate talking endlessly. I like having meaning and emotion when I speak.").rules.some((r) => /keeps it short/.test(r)));
  captureInstructions(s, "I hate talking endlessly. Come closer.", [p]);
  check("and she keeps to it", brief(p) && liveDials(p).words <= 22 && /a line or two and stops/.test(speechLine(p)), liveDials(p).words);
}
