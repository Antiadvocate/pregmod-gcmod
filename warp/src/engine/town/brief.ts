/**
 * THE TOWN, TOLD TO THE NARRATOR — and the scene you open by stopping somewhere.
 *
 * A walk used to be a mood board: the narrator was told what kind of district it was and made up
 * whoever was in it, so nobody you spoke to was there the week after. Here it is told exactly
 * which spot, which named people are standing in it at this hour and what each is doing, what has
 * happened there lately, and, for the one you stop to talk to, who they are, how they feel about
 * you, who they're tied to and what they know. All of it comes from the town's own tables, so the
 * same woman is behind the same counter next Tuesday and remembers.
 */
import type { SaveState } from "../types";
import type { Resident, TownEvent } from "./types";
import { DISTRICT_BY_KIND } from "../../data/districts";
import { meet } from "../faces";
import { openMoment } from "../moments";
import { WALK_OPTIONS } from "../walk";
import { spotById } from "./spots";
import { knownBy, townOf } from "./ledger";
import { clockOf } from "./schedule";
import { folkOf, folkPeek, nameOf, residentById, tiesOf } from "./residents";
import { hereSpot, lookAround } from "./presence";

const ago = (s: SaveState, e: TownEvent) => {
  const w = clockOf(s).week - e.week;
  return w <= 0 ? "this week" : w === 1 ? "last week" : `${w} weeks ago`;
};
const pron = (r: Resident) => (r.sex === "man" ? { she: "he", her: "his", herself: "himself", him: "him" } : { she: "she", her: "her", herself: "herself", him: "her" });

function standing(r: Resident): string {
  return r.status === "slave" ? "somebody else's slave" : r.cls === "rich" ? "a citizen with money" : r.cls === "poor" ? "a citizen without much" : "a citizen";
}

const TIE: Record<string, (n: string, g: ReturnType<typeof pron>) => string> = {
  kin: (n) => `${n} is family`,
  spouse: (n, g) => `${n} is married to ${g.him}`,
  lover: (n, g) => `${n} is the one ${g.she}'s sleeping with`,
  friend: (n) => `${n} is a friend`,
  rival: (n, g) => `${n} is someone ${g.she} can't stand and would like to see come off worse`,
  owes: (n, g) => `there's money owed between ${g.him} and ${n}`,
  workmate: (n, g) => `${n} works alongside ${g.him}`,
  neighbour: (n) => `${n} lives next door`,
};

/** How one resident is, in a paragraph the narrator can play from. */
export function residentCard(s: SaveState, r: Resident): string {
  const g = pron(r);
  const f = folkPeek(s, r.id);
  const home = spotById(s, r.home)?.name, work = spotById(s, r.work)?.name, haunt = spotById(s, r.haunt)?.name;
  const temper = r.temper > 0.66 ? `${g.she} has a short temper and it shows quickly when ${g.she}'s pushed` : r.temper < 0.33 ? `${g.she}'s slow to anger and would rather let a thing go than have a row about it` : `${g.she} keeps ${g.her} temper most of the time, though not when ${g.she} thinks ${g.she}'s being made a fool of`;
  const nosy = r.nosy > 0.66 ? `${g.she} knows everybody's business on this street and enjoys passing it on` : r.nosy < 0.33 ? `${g.she} minds ${g.her} own business and expects other people to mind theirs` : `${g.she} hears most of what goes on round here without going looking for it`;
  const honest = r.honest > 0.66 ? `what ${g.she} tells you is generally how it was` : r.honest < 0.33 ? `${g.she} tells a thing the way that suits ${g.herself}, and leaves out whatever doesn't` : `${g.she} tells the truth when there's nothing to lose by it`;
  const toward = f?.toward == null ? "" : f.toward >= 30 ? ` ${g.she[0].toUpperCase() + g.she.slice(1)} thinks well of the player from the last time they spoke, and is glad to be stopped.` : f.toward <= -30 ? ` ${g.she[0].toUpperCase() + g.she.slice(1)} has no reason to like the player after the last time, and is careful and unwilling because of it.` : "";
  const met = f?.met != null && f.met < clockOf(s).week ? `The player has spoken to ${g.her === "his" ? "him" : "her"} before, in week ${f.met}, and ${g.she} remembers it.` : `The player has never spoken to ${g.her === "his" ? "him" : "her"} before, and ${g.she} knows who the player is the way everyone in the arcology does, by sight and by what's said.`;
  const ties = tiesOf(s, r.id).slice(0, 5).map((t) => (TIE[t.kind] ?? TIE.friend)(nameOf(s, t.to), g)).join("; ");
  const notes = (f?.notes ?? []).map((n) => `· ${n}`).join("\n");
  const knows = knownBy(s, r.id, 4).map((e) => `· ${e.text} (${ago(s, e)}${e.who.includes(r.id) ? `, and ${g.she} was part of it` : e.seen.includes(r.id) ? `, and ${g.she} saw it happen` : `, which ${g.she} was told about`})`).join("\n");
  return [
    `${r.name} is a ${r.sex} of ${r.age}, ${standing(r)}, ${r.job}, and you'd know ${g.her === "his" ? "him" : "her"} as ${r.look}.`,
    `${g.she[0].toUpperCase() + g.she.slice(1)} lives at ${home ?? "the place where " + g.she + " works"}${work && work !== home ? `, works at ${work}` : ""}${haunt && haunt !== home && haunt !== work ? ` and is usually to be found at ${haunt} when ${g.she}'s doing neither` : ""}.`,
    `As a person, ${temper}, ${nosy}, and ${honest}.${toward}`,
    met,
    ties ? `The people in ${g.her} life, who ${g.she} will mention by name when they come up because they are on ${g.her} mind most days: ${ties}.` : "",
    notes ? `What's already been learned about ${g.her === "his" ? "him" : "her"}:\n${notes}` : "",
    knows ? `What ${g.she} knows about that's happened lately, and might bring up or be got to tell in ${g.her} own way and with ${g.her} own slant on it:\n${knows}` : "",
  ].filter(Boolean).join("\n");
}

/** What the narrator is told about the exact place a walk is standing in. */
export function townBrief(s: SaveState, spotId: string, withId?: string): string {
  const spot = spotById(s, spotId);
  if (!spot) return "";
  const a = lookAround(s);
  const here = a && a.spot.id === spot.id ? a : null;
  const district = DISTRICT_BY_KIND[spot.district_kind]?.name ?? "the arcology";
  const st = townOf(s).spots[spot.id];
  const out: string[] = [];
  out.push(`## EXACTLY WHERE THIS IS\n${spot.name}, in ${/^the /i.test(district) ? district.replace(/^The /, "the ") : `the ${district.toLowerCase()}`}: ${spot.look}${/[.!?]$/.test(spot.look) ? "" : "."} It's ${here?.when ?? "the middle of the day"}.${here?.mood ? ` The place is ${here.mood}, and anyone walking in can tell.` : ""}${st?.shut && st.shut.until > clockOf(s).week ? ` It's shut at the moment: ${st.shut.why}.` : ""}`);
  const others = (here?.here ?? []).filter((p) => p.id !== withId).slice(0, 7);
  if (others.length) {
    out.push(`## WHO IS HERE RIGHT NOW\nThese are real people of this city with names and homes and jobs, and the same ones will be here at the same hour next week, so when the scene needs somebody in the background or somebody to speak, use one of these by name and keep them doing what it says they're doing until the player gives them a reason to stop.\n${others.map((p) => {
      const r = residentById(s, p.id);
      return r ? `· ${r.name}, ${r.age}, ${r.look}, ${r.job}${r.status === "slave" ? " (a slave)" : ""}: ${p.doing}.${p.known ? " The player has talked to them before." : ""}` : `· ${p.name}, one of the player's own household: ${p.doing}.`;
    }).join("\n")}`);
  } else if (here) {
    out.push(`## WHO IS HERE RIGHT NOW\nThere's nobody here at this hour that the player would know by name, only whoever is passing through on their way to somewhere else.`);
  }
  const recent = (here?.recent ?? []).slice(0, 3);
  if (recent.length) {
    out.push(`## WHAT HAS HAPPENED HERE LATELY\nThe people who use this place know about these things and it still shows in how they talk and where they look, so let it be part of the scene without anyone having to announce it.\n${recent.map((e) => `· ${e.text} (${ago(s, e)})`).join("\n")}`);
  }
  const r = withId ? residentById(s, withId) : undefined;
  if (r) {
    out.push(`## THE ONE THE PLAYER HAS STOPPED TO TALK TO\nThis is who the scene is with, and ${pron(r).she} talks like a person with a day of ${pron(r).her} own going on who has been interrupted in the middle of it, which means ${pron(r).she} answers what ${pron(r).she}'s asked and then goes on to whatever is actually on ${pron(r).her} mind.\n${residentCard(s, r)}`);
  }
  return out.join("\n\n");
}

/** Stop where you are and start a scene: with one resident, or just with the place. Returns the moment id. */
export function startTownScene(s: SaveState, withId?: string, escortId?: string): string | null {
  const spot = hereSpot(s);
  if (!spot) return null;
  const a = lookAround(s);
  const r = withId ? residentById(s, withId) : undefined;
  const escort = escortId ? s.people[escortId] : undefined;
  const whoIsHere = withId && a ? a.here.find((p) => p.id === withId) : undefined;
  if (withId && (!r || !whoIsHere)) return null;
  if (r) {
    const f = folkOf(s, r.id);
    if (f.met == null) f.met = clockOf(s).week;
    // On the game's file of outsiders too, so every other scene knows the same face.
    meet(s, { name: r.name, pronoun: r.sex === "man" ? "he" : "she", age: r.age, detail: r.look });
  }
  const others = (a?.here ?? []).filter((p) => p.id !== withId).slice(0, 3).map((p) => `${p.known ? p.name : residentById(s, p.id)?.look ?? p.name} is ${p.doing}`);
  const happened = r
    ? `${r.name} is ${whoIsHere!.doing} when you stop in front of ${r.sex === "man" ? "him" : "her"}.${others.length ? ` Around you, ${others.join(", and ")}.` : ""}`
    : `${spot.look}${/[.!?]$/.test(spot.look) ? "" : "."}${others.length ? ` ${others.join(", and ")}.` : " There's nobody about that you know."}`;
  const id = openMoment(s, {
    person: escort?.id,
    title: r ? `${r.name}, at ${spot.name.replace(/^The /, "the ")}` : `At ${spot.name.replace(/^The /, "the ")}`,
    source: "walk",
    you: r ? `You stop to talk to ${r.name}.` : `You stop at ${spot.name.replace(/^The /, "the ")} and look around.`,
    happened,
  });
  const m = s.moments!.find((x) => x.id === id)!;
  m.walk = spot.district === "d-core" ? "concourse" : spot.district_kind;
  m.spot = spot.id;
  if (r) m.with = r.id;
  m.options = r ? ["Ask how things are round here", "Ask about someone", "Ask what happened", "Leave them to it"] : WALK_OPTIONS;
  return id;
}
