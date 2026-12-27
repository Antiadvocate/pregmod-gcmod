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
check("under a speech rule the move is in what she does", /in what she does and how she does it rather than in anything she says/.test(urgeLine(s, a)));
check("and her own time has it in it", goingsCandidates(s).some((g) => g.main === a && g.kind === "pursuit" && g.facts.some((f) => /wound up/.test(f))));

// What everyone knows.
s.arcology.week = 5;
const k = knownLine(s);
check("the arcology's age is known, in weeks", /is 5 weeks old/.test(k) && /has been here 5 weeks at the very most/.test(k), k);
check("everyone knows the owner owns it, his slaves best of all", /owns it and runs it/.test(k) && /owns the arcology too/.test(k));
check("guards keep to their posts and away from his slaves", /security machines keep to their posts, have nothing to do with the owner's slaves/.test(k));
check("it goes in everywhere the weight of things does", weightBrief(s).includes("WHAT EVERYONE IN"));

// Eleven years on these decks, in week five.
const slips = (t: string) => continuitySlips(s, t, []);
check("years on these decks is caught", slips(`"I've been on these decks eleven years," Bruno says.`).some((x) => /only 5 weeks old/.test(x)));
check("so is years here and decades in the city", slips(`He's worked here for years, she thinks.`).length > 0 && slips(`"Two decades in this city, and I've never seen it."`).some((x) => /weeks old/.test(x)));
check("years somewhere else isn't", !slips(`"I spent eleven years on the boats before I came."`).some((x) => /weeks old/.test(x)));
s.arcology.week = 60;
check("once the arcology is old enough, it isn't caught", !slips(`"I've been on these decks a year," Bruno says.`).some((x) => /weeks old/.test(x)));
s.arcology.week = 5;

// The walls around an event.
rulesOf(s).mobility = "kept";
const w = whereFact(s, a, 4, "t");
check("kept to her room, the event is in her room", /kept to her room and can't leave it/.test(w), w);
check("nobody gets conjured to fill the scene", /no guard, drone or passer-by turns up/.test(w));
rulesOf(s).mobility = "free";
const w2 = whereFact(s, a, 2, "t2");
check("free, she's wherever her day puts her", !!w2 && !/kept to her room/.test(w2), w2);

// Her fetish, when it's strong, sends her to him for it, sideways, harder the stronger it is.
{
  const s3 = newGame({ seed: "kink", starting_slaves: 1 } as never);
  const [k] = Object.values(s3.people).filter((x) => x.status === "owned");
  k.assignment = "house servant";
  k.psyche.arousal = 10; k.psyche.relaxation = 3;
  k.persona.fetishes = [{ name: "masochist", strength: 30, known: false }];
  const mild = urgeOf(s3, k);
  k.persona.fetishes = [{ name: "masochist", strength: 75, known: false }];
  const strong = urgeOf(s3, k);
  k.persona.fetishes = [{ name: "masochist", strength: 105, known: false }];
  const para = urgeOf(s3, k);
  check("a fetish over 50 sends her after it even when she isn't aroused, and harder the stronger it is", mild < 0.2 && strong > mild + 0.15 && para > strong, { mild, strong, para });
  const line = urgeLine(s3, k);
  check("she angles for it subtly, by name, with no one else to get it from", /masochist/.test(line) && /subtly and without seeming too eager or too direct/.test(line) && /hardly leave it alone/.test(line), line);
  k.persona.fetishes = [{ name: "masochist", strength: 60, known: false }];
  check("at 60 it's one sideways move", /one sideways move/.test(urgeLine(s3, k)));
  check("and her own time has it in it", goingsCandidates(s3).some((g) => g.main === k && g.kind === "pursuit" && g.background?.some((f) => /masochist 60/.test(f))));
  k.persona.interests=[];k.persona.goals=[];
  k.persona.fetishes.push({name:"praise",strength:10,known:false},{name:"denial",strength:65,known:true});
  check("a complete preference profile can motivate an event without a hobby or existing goal", goingsCandidates(s3).some(g=>g.main===k && g.kind==="pursuit" && ["denial 65","masochist 60","praise 10"].every(x=>g.background?.join(" ").includes(x))));
}
