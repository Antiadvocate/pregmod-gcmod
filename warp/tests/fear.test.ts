/**
 * A WOMAN WHO JUST WATCHED YOU KILL A MAN DOESN'T CHATTER. Week 5 of a real save: Sierra, at −9
 * relaxation and fear 79, ordered to say "yes" and be quiet, said "Yes. Master." The voice check
 * called that a miss ("her sentences came out at 4.2 words; hers run about 10"), her agenda told
 * her to keep after doing her job, and the next turn she was back to explaining her shoes.
 */
import { check } from "./harness.ts";
import { newGame } from "../src/engine/state.ts";
import { driftLine } from "../src/engine/speech.ts";
import { agendaBrief } from "../src/engine/agenda.ts";
import { agreementsBrief, cowed, silenced } from "../src/engine/agreements.ts";
import { fearLine } from "../src/engine/prompts.ts";

const s = newGame({ seed: "fear", starting_slaves: 1 } as never);
const her = Object.values(s.people).find((p) => p.status === "owned")!;
const talky = ["Master, I was just going to ask, I mean, I wasn't trying to, I just wanted to know whether you'd want me at the desk or back here with you, because I'd rather know than guess and get it wrong again."];
const clipped = ["Yes.", "Master."];

check("calm, a one-word answer from a talker is still caught", driftLine(her, clipped) !== "", driftLine(her, clipped));
check("calm, she isn't cowed and nothing says the room is afraid", !cowed(her) && fearLine(s, [her]) === "");

her.agreements = [{ rule: "Says only 'yes' and stays silent until the owner speaks to her directly", week: s.arcology.week, by: "you" }];
check("an order to keep quiet is recognised as one", !!silenced(her));
check("and once she's been told to shut up, coming out short isn't a miss", !/came out at|said \d+ words; she'd say/.test(driftLine(her, clipped)), driftLine(her, clipped));
check("her card says the silence wins over her voice", /keep her mouth shut[^]*question you didn.t really want answered/.test(agreementsBrief(s, her)));

her.agreements = [];
her.psyche.relaxation = -9; her.bond.fear = 79;
check("terrified, she's cowed", cowed(her));
const plan = agendaBrief(s, { id: "m", log: [], agenda: { [her.id]: "to get back to her desk" } }, [her]);
check("and what she's after is getting through it, not what she wanted before", /get through it in one piece/.test(plan) && !/Last time she was after/.test(plan), plan);
check("and the scene is told what fear does to people", /FEAR OF THE OWNER[^]*go quiet and they make themselves small/.test(fearLine(s, [her])));
check("a talker pouring it out in terror isn't told to say less", !/she'd say about/.test(driftLine({ ...her, persona: { ...her.persona, speech: { ...(her.persona as { speech?: object }).speech, stress: "babbles" } } } as never, talky)), driftLine({ ...her, persona: { ...her.persona, speech: { ...(her.persona as { speech?: object }).speech, stress: "babbles" } } } as never, talky));

s.deeds = [{ id: "d", week: s.arcology.week, summary: "You shot Idris in the head in the corridor.", tags: ["cruelty"], public: true, effects: [] } as never];
her.psyche.relaxation = 0; her.bond.fear = 10;
check("after a killing, even someone who wasn't scared before is told the room is", /with good reason, because you shot Idris/.test(fearLine(s, [her])));
