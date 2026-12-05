/**
 * THE 3D BODY'S CLOTHES AND SIZES — every outfit that covers her is drawn in garments that are
 * packed, and the body is drawn at the game's own numbers (her cock in its centimetres, her breasts
 * and belly by their cc), so a cheat that maxes something shows it maxed.
 */
import { check } from "./harness.ts";
import { WARDROBE } from "../src/data/wardrobe.ts";
import { OUTFITS, clothesFor } from "../src/lib/mhperson.ts";
import { dickCM } from "../src/engine/genitals.ts";

import assets from "../public/mh/assets.json";
import shipped from "../tools/makehuman/clothes.json";

const packed = new Set((assets as unknown as { proxies: { id: string }[] }).proxies.map((p) => p.id));
const covers = WARDROBE.filter((g) => (g.slot === undefined || g.slot === "clothes") && g.covers);
check("every outfit that covers her has garments", covers.every((g) => OUTFITS[g.id]?.length));
check("every garment an outfit names is packed", Object.values(OUTFITS).flat().every((n) => packed.has(`clothes-c-${n}`)));
check("nothing and oil are drawn bare", !clothesFor({ id: "none" }) && !clothesFor({ id: "oil" }));
check("stockings go on under the outfit and heels on top", (() => {
  const c = clothesFor({ id: "minidress", legwear: "legs_long", shoes: "shoes_heels" })!;
  return c[0] === "clothes-c-stockings01" && c.at(-1) === "clothes-c-high_heels";
})());
check("her own shoes replace an outfit's boots", !clothesFor({ id: "western", shoes: "shoes_heels" })!.includes("clothes-c-topboots"));
check("a huge cock is drawn at the game's length", dickCM(10) >= 50);
check("every garment an outfit names is credited", Object.values(OUTFITS).flat().every((n) => n in shipped));
