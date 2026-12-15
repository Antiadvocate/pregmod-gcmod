/**
 * THE SHARED HISTORY — what everybody in the arcology lived through before any of this, rolled once
 * per game and kept, so that every scene, event and conversation stands on the same past.
 *
 * Without it the narrator had nothing to stand on and made a world up fresh each time: a clerk who
 * talked about popping back to Lyon as if France still ran trains, a slave who didn't know whose
 * arcology she was in, a man asking a slave whether she meant to stay, as if that were hers to say.
 * Here the old world's end, the rise of the Free Cities, what this tower was before the owner took
 * it, what a slave is, and what became of each homeland are settled facts, the same in every prompt
 * and the same next week.
 */
import type { Person, SaveState } from "./types";
import { rng } from "./rng";
import { fromLine, tongueOf } from "./origins";

export interface Lore {
  /** Years since the old world came apart. */
  fell: number;
  /** What did it, as people say it. */
  causes: string[];
  /** Years since the first Free Cities went up. */
  rose: number;
  /** What the tower was before the owner took it. */
  before: string;
  /** What became of each homeland, by nationality, rolled the first time anyone from it comes up. */
  homes: Record<string, string>;
}

const CAUSES = [
  "the debt crash that took the banks down and then the currencies with them",
  "three failed harvests running and the famine after them",
  "the flood years, when the coasts went under and the coastal cities emptied inland",
  "the wars over water and fuel that nobody won",
  "the plague winters, when the hospitals filled and then shut their doors",
  "the grids failing region by region until the lights stayed off across most of the world",
];

const BEFORE = [
  "a half-finished tower that the consortium building it ran out of money on, standing empty on the water",
  "a tower whose last owner lost everything in a crash, run down by creditors who couldn't fill it",
  "a new tower, finished just before the owner took it, with its decks still smelling of fresh concrete",
  "a failing tower whose board sold out cheap, with half its decks dark and its people leaving",
];

const FATES = [
  "the government there fell in the collapse and never came back, so its cities are run by whoever has the guns and the big ones are half empty",
  "it went under in the flood years, so its coastal cities are drowned and its inland cities are camps",
  "a strongman holds what's left of it with soldiers and hunger, and the people who can get out leave on boats and never go back",
  "it burned in the wars, and what's left of it is ruins, militias and roads full of people walking somewhere else",
  "famine emptied it, so its cities still stand but most of the people who lived in them are dead, gone or sold",
];

/** The history of this game, rolled the first time it's asked for and kept on the save. */
export function loreOf(s: SaveState): Lore {
  if (s.lore) return s.lore;
  const r = rng(`lore:${s.arcology.name}`);
  const fell = r.int(12, 22);
  const causes = [...CAUSES].sort(() => r() - 0.5).slice(0, 2);
  const lore: Lore = { fell, causes, rose: fell - r.int(2, 6), before: r.pick(BEFORE), homes: {} };
  s.lore = lore;
  return lore;
}

/** What became of an Old World region, the same for everyone from there. */
export function homeFate(s: SaveState, nationality: string): string {
  const lore = loreOf(s);
  const key = nationality.trim();
  if (!key) return "";
  lore.homes[key] ??= rng(`lore:${s.arcology.name}:home:${key}`).pick(FATES);
  return lore.homes[key];
}

/** The history everyone shares, for every prompt that writes people. */
export function historyBrief(s: SaveState): string {
  const l = loreOf(s);
  const name = s.arcology.name;
  return [
    `## THE WORLD THEY ALL GREW UP IN`,
    `Everyone in ${name} lived through the same history, so they all know it and nobody needs it explained. About ${l.fell} years ago the old world came apart, through ${l.causes[0]} and ${l.causes[1]}, and the nations that were are gone or hollow now, their cities fallen, drowned, emptied or held by whoever has the guns, so nobody pops home for a visit and nobody talks about the old places as if they were still there; the only traffic between the Old World and here is refugees, convoys and slave ships. The Free Cities went up out of the wreck, the first of them about ${l.rose} years ago, built and owned by the people who still had money, and in them the law is whatever the owner says and slavery is legal and ordinary. ${name} stands in ${s.arcology.region}. Before the owner took it, it was ${l.before}, and it has been the owner's since week 1, so everything and everyone in it now came after that.`,
    `A slave here is property, owned outright by whoever bought her, with no money of her own, no papers, no vote and no say in where she goes, what she wears, who she talks to or whether she stays, so nobody asks a slave what she means to do with her life, because everybody knows it isn't hers to decide. People become slaves through debt, hunger, being sold by their families, being taken on the roads or signing themselves over for food and a bed, and every slave knows which of those it was for her. Anyone can tell a slave from a citizen at a glance, and everyone in the arcology knows the owner's slaves are the owner's, the same way everyone knows whose arcology it is, so a citizen who wants something to do with one of them knows exactly whom he'd have to ask.`,
  ].join("\n");
}

/** Where she comes from and what's left of it, for her card. Never a country: those are gone. */
export function homeLine(s: SaveState, p: Person): string {
  if (!p.origin) return "";
  const from = fromLine(s, p);
  const tongue = tongueOf(p);
  const lang = tongue ? ` Her first language is ${tongue}, which is most of what's left of where her people came from.` : "";
  if (/Free City/.test(from)) return `WHERE SHE COMES FROM: ${from}. It's still standing, a Free City like this one, and she won't be going back to it.${lang}`;
  const region = from.replace(/,.*$/, "");
  return `WHERE SHE COMES FROM: ${from}. What ${region} is like now is that ${homeFate(s, region)}. The countries that used to be there are gone, so she talks about where she's from by the name it has now, and any town she remembers from before is ruined, emptied or out of reach, with no going back to it.${lang}`;
}

/** What one of the owner's own knows about her place in it. */
export function placeLine(s: SaveState, p: Person): string {
  if (p.status !== "owned" && p.status !== "indentured") return "";
  const first = p.name.split(" ")[0];
  const weeks = Math.max(0, s.arcology.week - (p.origin?.acquired_week ?? s.arcology.week));
  const how = p.origin?.acquired_how && p.origin.acquired_how !== "conjured" ? ` (${p.origin.acquired_how})` : "";
  const long = weeks === 0 ? "since this week" : `for ${weeks} week${weeks === 1 ? "" : "s"}`;
  return `WHAT ${first.toUpperCase()} KNOWS OF HER PLACE: she's ${p.status === "indentured" ? "indentured to" : "the slave of"} the owner${how}, and has been ${long}, and she knows the owner owns ${s.arcology.name}, the tower she lives in and everyone's place in it, because that was the first thing anyone made sure she understood. Asked how long the owner has had her, the answer is ${weeks === 0 ? "that he bought her this week, so she's barely been here" : `${weeks} week${weeks === 1 ? "" : "s"}`}, whatever she knows about how old the arcology is or how long she wore a collar before him.`;
}
