import { check } from "./harness";
import { newGame } from "../src/engine/state";
import "../src/engine/week";
import { businessAllowed, fireEvent, EVENT_BY_ID, isCitizenAsk } from "../src/engine/events";
import { CITIZEN_EVENTS } from "../src/engine/citizenasks";
import { residentsOf } from "../src/engine/town/residents";
import { knownLine } from "../src/engine/fates";
import { personCard } from "../src/engine/prompts";
import { NATIONS } from "../src/data/people";
import { fromOf } from "../src/engine/origins";

/* The door to the owner starts shut to citizens. */
{
  const s = newGame({ seed: "door", starting_slaves: 1 } as never);
  check("the arcology starts closed to citizens", !businessAllowed(s, "dl_residential_screamer") && !businessAllowed(s, "cz_law") && !businessAllowed(s, "court_enact_x") && !businessAllowed(s, "citizen_wants_her"));
  check("and the narrator is told nobody gets in front of the owner", /No citizen gets in front of the owner/.test(knownLine(s)));
  check("the house's own events don't care", businessAllowed(s, "pregnancy_found"));
  s.citizen_access = "open";
  check("opened, they may come", businessAllowed(s, "cz_law") && /citizens may come to him/.test(knownLine(s)));
  s.arcology.crime = 60;
  const e = fireEvent(s, "cz_crime", CITIZEN_EVENTS.find((d) => d.id === "cz_crime")!.candidates(s)[0]);
  check("one comes, about a real resident", !!e && residentsOf(s).some((r) => e!.seed.startsWith(r.name)), e?.seed);
  check("and no other citizen comes for three weeks", !businessAllowed(s, "cz_law"));
  s.arcology.week += 3;
  check("after that they may", businessAllowed(s, "cz_law"));
  const who = e!.facility!.slice(9);
  EVENT_BY_ID["cz_crime"].options[1].resolve(s, e!);
  check("the same topic sits out for two months", !EVENT_BY_ID["cz_crime"].candidates(s).length);
  check("and the same person doesn't come back for a season", CITIZEN_EVENTS.every((d) => d.candidates(s).every((c) => c.facility !== `resident:${who}`)));
  check("every one of them is a citizen ask", CITIZEN_EVENTS.every((d) => isCitizenAsk(d.id)));
}

/* Nobody comes from a country that doesn't exist any more. */
{
  const s = newGame({ seed: "origins-gone", starting_slaves: 4 } as never);
  const names = NATIONS.map((n) => n.name);
  const mine = Object.values(s.people);
  check("everyone has somewhere they're from, rolled once", mine.every((p) => !!p.origin.from && fromOf(s, p) === p.origin.from && !!p.origin.how));
  check("which is an Old World region or a Free City, never a country", mine.every((p) => /in the Old World|Free City/.test(p.origin.from!) && !names.some((n) => p.origin.from!.includes(n))), mine.map((p) => p.origin.from));
  const card = personCard(s, mine[0]);
  check("her card doesn't name a country", !names.some((n) => new RegExp(`\\b${n}\\b`).test(card)), names.filter((n) => new RegExp(`\\b${n}\\b`).test(card)));
}

/* Citizens own slaves only if the owner allows it. */
{
  const s = newGame({ seed: "door-slaves", starting_slaves: 1 } as never);
  s.citizen_access = "open";
  check("no citizen owns a slave by default", residentsOf(s).every((r) => r.status === "citizen") && !businessAllowed(s, "civic_beating") && !businessAllowed(s, "dl_park_leashes"));
  check("and the narrator is told the only slaves are the owner's", /The only slaves in the whole arcology are the owner's own/.test(knownLine(s)));
  s.citizen_slaves = "yes";
  check("allowed, some residents are citizens' slaves", residentsOf(s).some((r) => r.status === "slave"));
  check("and the events about them can come", businessAllowed(s, "civic_beating") && businessAllowed(s, "dl_park_leashes") && /Citizens are allowed to own slaves/.test(knownLine(s)));
}
