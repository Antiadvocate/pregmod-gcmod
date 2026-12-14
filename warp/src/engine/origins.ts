/**
 * WHERE SHE'S FROM, AS THE WORLD IS NOW — never a country that no longer exists.
 *
 * Every person is still drawn from an old nation behind the scenes, because that's where her name,
 * her face and her first language come from. But France and Mexico and the rest are gone, so what
 * the narrator and the player see is where she actually came from in the world as it stands: one of
 * the Old World regions the arcology trades with, or a neighbouring Free City, and how she came out
 * of it, taken in the fighting, caught running, or sold off a refugee boat. Rolled once per woman and
 * kept on her.
 */
import type { Person, SaveState } from "./types";
import { REGIONS } from "../data/districts";
import { rng } from "./rng";
import { LANGUAGE } from "./speech";

export type HowCame = "war" | "escapee" | "refugee";

export const HOW_CAME: Record<HowCame, string> = {
  war: "taken in the fighting there",
  escapee: "caught running from it",
  refugee: "sold off a refugee boat when she came across the water",
};

/** The Old World regions by the names the game uses, "the Steppe" and so on. */
export function oldWorldPlaces(): { id: string; name: string }[] {
  return REGIONS.map((r) => ({ id: r.id, name: r.name.replace(/^The /, "the ") }));
}

/** Roll where she's from and how she came out of it, once, and keep it on her. */
export function fromOf(s: SaveState | undefined, p: Person): string {
  if (p.origin.from) return p.origin.from;
  const r = rng(`from:${p.id}`);
  const near = s?.arcology?.neighbours ?? [];
  const born = /born/i.test(p.origin.acquired_how ?? "");
  const city = near.length && (born || r() < 0.2);
  const how: HowCame = r.pick(["war", "escapee", "refugee"] as HowCame[]);
  if (city) {
    const n = r.pick(near);
    p.origin.from = `${n.name}, a Free City`;
    p.origin.how = born ? undefined : how === "refugee" ? "escapee" : how;
  } else {
    p.origin.from = `${r.pick(oldWorldPlaces()).name}, in the Old World`;
    p.origin.how = how;
  }
  return p.origin.from;
}

/** Where she's from and how she came out of it, as one phrase: "the Steppe, in the Old World, taken in the fighting there". */
export function fromLine(s: SaveState | undefined, p: Person): string {
  const where = fromOf(s, p);
  const how = p.origin.how as HowCame | undefined;
  if (!how) return where;
  if (/Free City/.test(where)) return `${where}, ${how === "war" ? "taken when it fought its neighbours" : "caught running from it"}`;
  return `${where}, ${HOW_CAME[how]}`;
}

/** Her first language, which is what's left of the old nation that anyone hears. */
export function tongueOf(p: Person): string {
  return LANGUAGE[p.origin.nationality] ?? "";
}
