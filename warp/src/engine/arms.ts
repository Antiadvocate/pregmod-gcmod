/**
 * THE OWNER'S FORCES, as the writers see them.
 *
 * The arsenal, the defences, the security force, the mercenaries and the militia all count in the
 * game's arithmetic (battles, wars, governors, crime), but for a long time no writer was told about
 * any of it except the robot guards, so a player with six armoured brigades and eight drone
 * squadrons read about soldiers with bayonets. This is the one place that says, in prose, what the
 * owner actually has, so whoever writes a raid, an execution, a parade or a walk on the concourse
 * arms the people in it with the real thing.
 */
import type { SaveState } from "./types";
import { PROGRAMS, PROGRAM_BY_ID } from "../data/arsenal";
import { empireOf } from "./power";
import { defensesOf, sentinelsLine } from "./battles";
import { guardStrength } from "./managers";
import { cityOf } from "./city";

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const count = (n: number) => WORDS[n] ?? String(n);

/** What a program is called, counted, as a person would say it. */
const PLURAL: Record<string, string> = {
  special: "special forces teams",
  batteries: "missile batteries",
  subs: "attack submarines",
  cyber: "cyber warfare divisions",
  androids: "combat android legions",
  drones: "attack drone squadrons",
  armour: "armoured brigades",
  patrol: "patrol flotillas",
  frigates: "frigate squadrons",
  fighters: "fighter wings",
  bombers: "strategic bomber wings",
  stealth: "stealth wings",
};
const ONE: Record<string, string> = {
  airport: "an international airport", airline: "an airline of the owner's own", intel: "a private intelligence service",
  media: "a global media network", bank: "a sovereign debt desk", launch: "a launch complex",
  special: "one special forces team", batteries: "one missile battery", subs: "one attack submarine", cyber: "one cyber warfare division",
  androids: "one combat android legion", drones: "one attack drone squadron", armour: "one armoured brigade", patrol: "one patrol flotilla",
  frigates: "one frigate squadron", fighters: "one fighter wing", bombers: "one strategic bomber wing", stealth: "one stealth wing",
  carrier: "a carrier group", hypersonic: "one hypersonic arsenal", shield: "a missile shield", ai_net: "an AI command network",
  satellites: "a satellite constellation", orbital: "an orbital strike platform",
};
function counted(id: string, n: number): string {
  const p = PROGRAM_BY_ID[id];
  if (!p) return "";
  if (n <= 1 || p.max === 1) return ONE[id] ?? `one ${p.name.toLowerCase()}`;
  return `${count(n)} ${PLURAL[id] ?? `${p.name.toLowerCase()}s`}`;
}

function joined(xs: string[]): string {
  if (xs.length <= 1) return xs.join("");
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

/** Programs the owner has, and the ones being built, in one sentence each. Empty when there are none. */
export function arsenalLine(s: SaveState): string {
  const e = empireOf(s);
  const fighting = PROGRAMS.filter((p) => p.branch !== "grand" && (e.arsenal[p.id] ?? 0) > 0);
  const grand = PROGRAMS.filter((p) => p.branch === "grand" && (e.arsenal[p.id] ?? 0) > 0);
  const building = e.building.map((b) => PROGRAM_BY_ID[b.id]).filter(Boolean);
  if (!fighting.length && !grand.length && !building.length) return "";
  const out: string[] = [];
  if (fighting.length) {
    const items = fighting.map((p) => counted(p.id, e.arsenal[p.id]));
    const home = fighting.filter((p) => ["armour", "drones", "androids", "batteries", "patrol", "shield", "special"].includes(p.id));
    const seen = home.map((p) => ({
      armour: "tanks and fighting vehicles parked in rows in the barracks district, crews in coveralls smoking beside them",
      drones: "attack drones that go over the spire in loose formations and can be anywhere in the arcology inside a minute",
      androids: "combat androids that stand at their posts without blinking and don't need to be told twice",
      batteries: "missile trucks under netting with their radar turning",
      patrol: "fast gunboats tied up at the docks with their crews lounging on deck",
      shield: "interceptor batteries ringed round the top of the spire",
      special: "special forces operators in plain clothes who look like nobody in particular until they move",
    } as Record<string, string>)[p.id]).filter(Boolean);
    out.push(`The owner's arsenal is real and counted, and it holds ${joined(items)}, which is the kind of force a country would be proud of, so when the owner's people kill somebody or put something down they do it with these, with the guns and drones and vehicles of a modern army that has money to spend.${seen.length ? ` Some of it is right here at home where anyone can see it, ${joined(seen.slice(0, 3))}.` : ""}`);
  }
  if (grand.length) out.push(`Behind the guns the owner also has ${joined(grand.map((p) => `${counted(p.id, 1)}${p.id === "intel" ? ", whose people know a great deal about everyone in the arcology and are glad to be asked" : ""}`))}.`);
  if (building.length) out.push(`Still being built, and talked about: ${joined(building.map((p) => p!.name.toLowerCase()))}.`);
  return out.join(" ");
}

/** The defences and the people who keep order at home. */
export function homeGuardLine(s: SaveState): string {
  const a = s.arcology;
  const d = defensesOf(s);
  const f = s.story?.flags ?? {};
  const bits: string[] = [];
  const sec = a.security >= 80 ? "security machines so thick on the ground that there's an armed unit at every junction and a scanning gate at every lift, and they stop and search whoever the system flags"
    : a.security >= 55 ? "security machines everywhere it matters, armed units with automatic rifles at the gates, the lifts and the markets"
    : a.security >= 30 ? "security machines stretched thin enough that the units keep to the main concourses and leave the lower levels to look after themselves"
    : "security machines so few that most of the arcology hasn't seen a unit in weeks";
  bits.push(`At home the owner keeps order with ${sec}`);
  if (a.mercenaries?.hired) bits.push(`a leased company of heavy combat machines on contract, ${a.mercenaries.loyalty >= 60 ? "kept in good repair" : a.mercenaries.loyalty >= 30 ? "serviced when the lease says so" : "overdue for servicing, with a unit or two down at any time"}`);
  if (d.walls) bits.push(d.walls >= 3 ? "outer walls and blast gates that can seal every ring of the arcology in under a minute" : "walls and gates on the outer rings");
  if (d.drones || f["plot_drones"]) bits.push(`armed security drones ${d.drones >= 3 ? "racked along the ceiling of every concourse, so wherever anyone looks up there's one hanging there looking back" : "hanging over the main concourses"}`);
  if (d.armory) bits.push(`an armory with spare units and munitions for ${d.armory >= 3 ? "thousands" : "hundreds"} more machines`);
  if (f["plot_militia"]) bits.push("reserve security units racked in the parking levels, woken for drills on weekend mornings");
  if (f["plot_knights"]) bits.push("a bodyguard detail of heavy machines that walks two paces behind the owner in public");
  const wall = cityOf(s).districts.filter((x) => x.kind === "wall" && x.owner === "you").length;
  if (wall) bits.push("a border wall with towers out on the city's edge");
  const barracks = a.facilities["barracks"];
  if (barracks?.workers?.length) bits.push(`${barracks.upgrades?.["armory"] ? "armed and trained" : "trained"} slave guards in the barracks`);
  const guard = Object.values(s.people).find((p) => p.assignment === "guard you" && p.status === "owned");
  if (guard && guardStrength(s) > 0) bits.push(`and ${guard.name} at the owner's side as bodyguard`);
  const [head, ...rest] = bits;
  return `${head}${rest.length ? `, along with ${joined(rest.map((x) => x.replace(/^and /, "")))}` : ""}, and these are what turn up when the owner wants somebody arrested, beaten, dragged out of a room or shot, so a scene that needs force uses them. Every one of them is a machine, run by the arcology's AI, with no face, no name, no mood and no opinion, so they don't chat or joke or have a look on them; they acknowledge an order in a word or not at all and carry it out exactly, and only the owner's own slaves he has set to guarding are people.`;
}

/** Everything the owner can bring to bear, for any writer who might need force in a scene. */
export function forcesBrief(s: SaveState): string {
  const parts = [homeGuardLine(s), arsenalLine(s)].filter(Boolean).join(" ");
  const bots = sentinelsLine(s);
  return [`THE OWNER'S FORCES. ${parts}`, bots].filter(Boolean).join("\n");
}
