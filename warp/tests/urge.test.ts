import { check } from "./harness";
import { newGame } from "../src/engine/state";
import { rulesOf, urgeOf, urgeLine } from "../src/engine/houserules";
import { goingsCandidates, whereFact } from "../src/engine/goings";
import { knownLine, weightBrief } from "../src/engine/fates";
import { continuitySlips } from "../src/engine/continuity";

const s = newGame({ seed: "urge", starting_slaves: 2 } as never);
const [a, b] = Object.values(s.people).filter((x) => x.status === "owned");
a.assignment = "house servant"; b.assignment = "house servant";

// Her body decides, not the writer.
a.psyche.arousal = 10; a.psyche.relaxation = 3;
const cold = urgeOf(s, a);
a.psyche.arousal = 90;
const hot = urgeOf(s, a);
check("a turned-on woman is far likelier to make a move than a cold one", hot > 0.5 && cold < 0.25, { hot, cold });
rulesOf(s).release = "you";
const confined = urgeOf(s, a);
rulesOf(s).release = "free" as never; rulesOf(s).outsiders = "touch";
const loose = urgeOf(s, a);
rulesOf(s).outsiders = "none"; rulesOf(s).release = "you";
check("kept to the owner alone, it goes to him harder", confined > loose, { confined, loose });
a.psyche.relaxation = -6;
const scaredHot = urgeOf(s, a);
check("frightened but wound up, she still tries, less often", scaredHot > 0.2 && scaredHot < confined, scaredHot);
a.psyche.arousal = 20;
check("frightened and cold, hardly ever", urgeOf(s, a) < 0.1);
a.psyche.arousal = 90;
check("the line has her make the move herself, nervously when scared", /makes a move on the owner herself/.test(urgeLine(s, a)) && /nervous/.test(urgeLine(s, a)));
a.psyche.relaxation = 3;
a.rules = { speech: "silent" };
check("under a speech rule the move is in what she does", /what she does more than in what she says/.test(urgeLine(s, a)));
check("and her own time has it in it", goingsCandidates(s).some((g) => g.main === a && g.kind === "pursuit" && g.facts.some((f) => /wound up/.test(f))));

// What everyone knows.
s.arcology.week = 5;
const k = knownLine(s);
check("the arcology's age is known, in weeks", /is 5 weeks old/.test(k) && /has been here 5 weeks at the very most/.test(k), k);
check("everyone knows the owner owns it, his slaves best of all", /owns it and runs it/.test(k) && /owns the arcology too/.test(k));
check("guards keep to their posts and away from his slaves", /keep to their posts and have nothing to do with the owner's slaves/.test(k));
check("it goes in everywhere the weight of things does", weightBrief(s).includes("WHAT EVERYONE IN"));

// Eleven years on these decks, in week five.
const slips = (t: string) => continuitySlips(s, t, []);
check("years on these decks is caught", slips(`"I've been on these decks eleven years," Bruno says.`).some((x) => /only 5 weeks old/.test(x)));
check("so is years here and decades in the city", slips(`He's worked here for years, she thinks.`).length > 0 && slips(`"Two decades in this city, and I've never seen it."`).some((x) => /weeks old/.test(x)));
check("years somewhere else isn't", !slips(`"I spent eleven years on the boats before I came."`).some((x) => /weeks old/.test(x)));
s.arcology.week = 60;
check("once the arcology is old enough, it isn't caught", !slips(`"I've been on these decks a few years," Bruno says.`).some((x) => /weeks old/.test(x)));
s.arcology.week = 5;

// The walls around an event.
rulesOf(s).mobility = "kept";
const w = whereFact(s, a, 4, "t");
check("kept to her room, the event is in her room", /kept to her room and can't leave it/.test(w), w);
check("nobody gets conjured to fill the scene", /no guard, drone or passer-by turns up/.test(w));
rulesOf(s).mobility = "free";
const w2 = whereFact(s, a, 2, "t2");
check("free, she's wherever her day puts her", !!w2 && !/kept to her room/.test(w2), w2);
