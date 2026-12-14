import { check } from "./harness";
import { newGame } from "../src/engine/state";
import { contactOf, contactLine, rulesOf, rulesLine } from "../src/engine/houserules";
import { goingsCandidates, pickGoings } from "../src/engine/goings";
import { personCard } from "../src/engine/prompts";

const s = newGame({ seed: "contact", starting_slaves: 2 } as never);
const [a, b] = Object.values(s.people).filter((x) => x.status === "owned");
a.assignment = "house servant";
b.assignment = "whore";
check("by default nobody outside the household talks to or touches her", rulesOf(s).outsiders === "none" && contactOf(s, a) === "none");
check("a whore's work is being used, whatever the rule", contactOf(s, b) === "touch");
check("her card says so", /isn't allowed to talk to or touch anyone outside/.test(personCard(s, a)) && /with the owner, and nobody else/.test(contactLine(s, a)), contactLine(s, a));
check("the whore's card says the customers and nobody else", /the customers her work puts her with/.test(contactLine(s, b)) && /nobody else outside the household does/.test(contactLine(s, b)), contactLine(s, b));
check("the narrator's house rules say it", /doesn't talk to or touch anyone outside the household/.test(rulesLine(s)));
const own = goingsCandidates(s).find((g) => g.key === `own:${a.id}`);
check("her own-time event isn't somebody else getting involved", !own || (!own.facts.some((f) => /Someone else gets involved/.test(f)) && own.facts.some((f) => /isn't allowed to talk/.test(f))), own?.facts);
const out = goingsCandidates(s).find((g) => g.key === `out:${a.id}`);
check("her event at work is told the rule", !out || out.facts.some((f) => /isn't allowed to talk/.test(f)));
rulesOf(s).outsiders = "touch";
check("set to let others use them, it says so", contactOf(s, a) === "touch" && /lets others touch and use her/.test(contactLine(s, a)));
rulesOf(s).outsiders = "talk";
a.assignment = "be your secretary" as never;
check("talking allowed, still nobody touches her", contactOf(s, a) === "talk" && /nobody outside it touches her/.test(contactLine(s, a)));

// Her own rules, new women, fear, and what she has on.
{
  const s2 = newGame({ seed: "contact2", starting_slaves: 2 } as never);
  const [c, d] = Object.values(s2.people).filter((x) => x.status === "owned");
  c.assignment = "house servant"; d.assignment = "house servant";
  c.rules = { outsiders: "touch", speech: "spoken_to" };
  check("one slave's own rules win over the house's", contactOf(s2, c) === "touch" && contactOf(s2, d) === "none");
  check("and her card says she only speaks when spoken to", /only when he speaks to her/.test(personCard(s2, c)) && !/only when he speaks to her/.test(personCard(s2, d)));
  check("no event at work for a woman who may talk to nobody", !goingsCandidates(s2).some((g) => g.key === `out:${d.id}`) && goingsCandidates(s2).some((g) => g.key === `out:${c.id}`));
  c.clothes = "no clothing" as never;
  const own = goingsCandidates(s2).find((g) => g.main === c && g.kind === "pursuit");
  check("an event is told she's naked", !own || own.facts.some((f) => /is naked/.test(f)), own?.facts);
  c.psyche.relaxation = -5;
  check("frightened, she is slower to start things but still tries", /slower to start anything/.test(contactLine(s2, c)) && /she still tries/.test(contactLine(s2, c)));
  d.origin.acquired_week = s2.arcology.week;
  check("a woman new this week has no events yet", !pickGoings(s2).some((g) => g.main === d || g.other === d));
}
