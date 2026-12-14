/**
 * CITIZENS WHO COME TO YOU — only once you've opened the door to them (s.citizen_access = "open").
 *
 * The arcology starts closed: the AI runs the government, the machines keep order, and nobody free
 * gets in front of the owner. Open it and, now and then, one of the real residents of the town comes
 * up with something drawn from the arcology as it actually stands: a law of yours they live under,
 * the crime on their street, what bread costs, the business they run. Never the same person inside a
 * season, never the same topic inside two months, and no more than one of them every three weeks,
 * because a stream of petitioners saying the same thing is the dullest thing a game can do.
 */
import type { PendingEvent, SaveState } from "./types";
import { registerEvents, type EventDef } from "./events";
import { residentsOf, around, residentById } from "./town/residents";
import { spotById } from "./town/spots";
import { lawsOf } from "./court";
import { LAW_BY_ID } from "../data/laws";
import { clamp } from "./psyche";
import { rng } from "./rng";
import type { Resident } from "./town/types";

const PERSON_GAP = 13;
const TOPIC_GAP = 8;

const log = (s: SaveState) => (s.event_log ??= {});
const first = (r: Resident) => r.name.split(" ")[0];
const pron = (r: Resident) => (r.sex === "woman" ? { they: "she", them: "her", their: "her" } : { they: "he", them: "him", their: "his" });
const whereWorks = (s: SaveState, r: Resident) => spotById(s, r.work)?.name ?? "the street";

/** Who could come this week: residents still in the city who haven't been up in a season. */
function askers(s: SaveState, ok: (r: Resident) => boolean = () => true): Resident[] {
  const week = s.arcology.week;
  return residentsOf(s).filter((r) => around(s, r.id) && week - (log(s)[`cz_person:${r.id}`] ?? -99) >= PERSON_GAP && ok(r));
}
/** The one resident this event is about, carried on the event. */
function who(s: SaveState, e: PendingEvent): Resident | undefined {
  return e.facility?.startsWith("resident:") ? residentById(s, e.facility.slice(9)) : undefined;
}
function topicOpen(s: SaveState, id: string): boolean {
  return s.arcology.week - (log(s)[`cz_topic:${id}`] ?? -99) >= TOPIC_GAP;
}
/** Up to three of them, so the weight of the whole topic doesn't grow with the size of the town. */
function some(s: SaveState, id: string, pool: Resident[]): { facility: string }[] {
  const r = rng(`cz:${id}:${s.arcology.week}`);
  return r.shuffle([...pool]).slice(0, 3).map((x) => ({ facility: `resident:${x.id}` }));
}
function mark(s: SaveState, id: string, e: PendingEvent): void {
  const x = who(s, e);
  if (x) log(s)[`cz_person:${x.id}`] = s.arcology.week;
  log(s)[`cz_topic:${id}`] = s.arcology.week;
}
const rep = (s: SaveState, by: number) => { s.arcology.rep = Math.max(0, s.arcology.rep + by); };
const std = (s: SaveState, by: number) => { s.arcology.public_standing = clamp(s.arcology.public_standing + by, -10, 10); };

/** One of your laws, the one this resident lives under most closely; the same pick on every call in a week. */
function lawFor(s: SaveState, r: Resident) {
  const laws = lawsOf(s).map((l) => LAW_BY_ID[l.id]).filter(Boolean);
  return laws.length ? rng(`cz-law:${r.id}:${s.arcology.week}`).pick(laws) : undefined;
}

function ask(id: string, def: Omit<EventDef, "id" | "endogenous" | "severity">): EventDef {
  return {
    id, severity: "minor", endogenous: true,
    candidates: (s) => (topicOpen(s, id) ? def.candidates(s) : []),
    weight: def.weight,
    seed: def.seed,
    options: def.options.map((o) => ({ ...o, resolve: (s, e, p) => { mark(s, id, e); return o.resolve(s, e, p); } })),
  };
}

export const CITIZEN_EVENTS: EventDef[] = [
  ask("cz_law", {
    candidates: (s) => (lawsOf(s).length ? some(s, "cz_law", askers(s)) : []),
    weight: () => 1.2,
    seed: (s, c) => {
      const r = residentById(s, c.facility!.slice(9))!;
      const l = lawFor(s, r)!;
      const p = pron(r);
      return `${r.name}, who ${r.job.replace(/\{v\}/g, whereWorks(s, r))}, has asked through the arcology's AI for a few minutes of your time about the ${l.name}, and you let ${p.them} up. ${cap(p.they)}'s ${r.age} and ${r.look}, and ${p.they} keeps to what the law has done to ${p.their} own week, which is plainly the only part of it ${p.they} knows anything about, and wants to know whether you'll keep it as it is.`;
    },
    options: [
      { id: "keep", label: "Tell them it stays", resolve: (s, e) => { const r = who(s, e); std(s, 0.3); return `You tell ${r ? first(r) : "them"} the law stays exactly as it is, and ${r ? pron(r).they : "they"} thanks you for the time and goes back down, no happier, but knowing where things stand.`; } },
      { id: "listen", label: "Hear it all out", resolve: (s, e) => { const r = who(s, e); rep(s, 60); return `You let ${r ? first(r) : "them"} say all of it, and promise nothing, and word goes round ${r ? whereWorks(s, r) : "the floor"} that the owner listens, which costs you nothing and is worth a little.`; } },
      { id: "dismiss", label: "Send them away", resolve: (s, e) => { const r = who(s, e); std(s, -0.3); return `You have ${r ? first(r) : "them"} shown out before the second sentence, and the AI marks the request closed.`; } },
    ],
  }),
  ask("cz_crime", {
    candidates: (s) => (s.arcology.crime > 30 ? some(s, "cz_crime", askers(s, (r) => r.cls !== "rich")) : []),
    weight: (s) => 0.6 + s.arcology.crime / 40,
    seed: (s, c) => {
      const r = residentById(s, c.facility!.slice(9))!;
      const p = pron(r);
      return `${r.name}, who ${r.job.replace(/\{v\}/g, whereWorks(s, r))}, comes up to ask for more security units on ${p.their} stretch of the street, because with crime at ${s.arcology.crime | 0} the place gets robbed often enough that ${p.they}'s started sleeping there.`;
    },
    options: [
      { id: "units", label: "Put units on the street", note: "¤3,000", resolve: (s, e) => { const r = who(s, e); s.arcology.cash -= 3000; s.arcology.security = clamp(s.arcology.security + 3, 0, 100); s.arcology.crime = clamp(s.arcology.crime - 3, 0, 100); return `Two more security units start walking the street outside ${r ? whereWorks(s, r) : "the place"} that night, and the AI reports the break-ins there falling off by the end of the week.`; } },
      { id: "no", label: "Tell them to look after their own", resolve: (s, e) => { const r = who(s, e); std(s, -0.2); return `You tell ${r ? first(r) : "them"} the street gets what every street gets, and ${r ? pron(r).they : "they"} goes back down to sleep on the floor of the shop again.`; } },
    ],
  }),
  ask("cz_prices", {
    candidates: (s) => (s.arcology.prosperity < 50 ? some(s, "cz_prices", askers(s, (r) => r.cls === "poor")) : []),
    weight: (s) => 0.6 + (50 - s.arcology.prosperity) / 30,
    seed: (s, c) => {
      const r = residentById(s, c.facility!.slice(9))!;
      const p = pron(r);
      return `${r.name}, who ${r.job.replace(/\{v\}/g, whereWorks(s, r))}, has come up to say that what ${p.they} earns doesn't buy a week's food any more, and that the people ${p.they} works beside are in the same place, and to ask whether you'd do something about the prices.`;
    },
    options: [
      { id: "subsidy", label: "Subsidise the food stalls for a month", note: "¤4,000", resolve: (s) => { s.arcology.cash -= 4000; s.arcology.prosperity = clamp(s.arcology.prosperity + 2, 0, 200); rep(s, 100); return "The AI puts the subsidy through that afternoon, and bread on the lower floors costs a little less for a month, which is noticed."; } },
      { id: "no", label: "Tell them prices are prices", resolve: (s, e) => { const r = who(s, e); std(s, -0.3); return `You tell ${r ? first(r) : "them"} the market sets prices, not you, and ${r ? pron(r).they : "they"} takes the lift back down without another word.`; } },
    ],
  }),
  ask("cz_venture", {
    candidates: (s) => (s.arcology.prosperity >= 40 ? some(s, "cz_venture", askers(s, (r) => r.cls !== "poor")) : []),
    weight: () => 0.8,
    seed: (s, c) => {
      const r = residentById(s, c.facility!.slice(9))!;
      const p = pron(r);
      return `${r.name}, who ${r.job.replace(/\{v\}/g, whereWorks(s, r))}, wants to take on the empty unit next to ${whereWorks(s, r)} and double the size of the business, and has come up with ${p.their} figures to ask you to put money in.`;
    },
    options: [
      { id: "back", label: "Put money in", note: "¤5,000", resolve: (s, e) => { const r = who(s, e); s.arcology.cash -= 5000; s.arcology.prosperity = clamp(s.arcology.prosperity + 3, 0, 200); return `You back ${r ? first(r) : "them"}, and the unit next to ${r ? whereWorks(s, r) : "the place"} opens a month later with your name on the lease.`; } },
      { id: "no", label: "Pass", resolve: (s, e) => { const r = who(s, e); return `You pass, and ${r ? first(r) : "they"} folds the figures up and thanks you for looking at them.`; } },
    ],
  }),
  ask("cz_thanks", {
    candidates: (s) => (s.arcology.prosperity >= 70 && s.arcology.crime < 30 ? some(s, "cz_thanks", askers(s)) : []),
    weight: () => 0.5,
    seed: (s, c) => {
      const r = residentById(s, c.facility!.slice(9))!;
      const p = pron(r);
      return `${r.name}, who ${r.job.replace(/\{v\}/g, whereWorks(s, r))}, has asked to come up for no reason except to say that business has never been better, and to invite you down to ${whereWorks(s, r)} whenever you like, where ${p.they}'ll see you're looked after.`;
    },
    options: [
      { id: "go", label: "Go down that evening", resolve: (s, e) => { const r = who(s, e); rep(s, 120); return `You go down to ${r ? whereWorks(s, r) : "the place"} that evening, and ${r ? first(r) : "they"} won't let you pay for anything, and half the street hears about it by morning.`; } },
      { id: "thank", label: "Thank them and leave it there", resolve: (s, e) => { const r = who(s, e); return `You thank ${r ? first(r) : "them"} for coming up and leave it there, and ${r ? pron(r).they : "they"} goes back down to ${r ? whereWorks(s, r) : "work"} pleased to have been let in at all.`; } },
    ],
  }),
];

function cap(x: string) { return x.charAt(0).toUpperCase() + x.slice(1); }

registerEvents(CITIZEN_EVENTS);
