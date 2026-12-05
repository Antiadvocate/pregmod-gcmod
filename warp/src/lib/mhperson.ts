/**
 * HER, AS NUMBERS FOR THE 3D BODY. Turns a Person into the MakeHuman shape and look (lib/mh,
 * views/HumanView): her height, weight, muscle, breasts, hips, belly and genitals from her body;
 * her colouring from her race, skin, hair and eyes; her face from her id (the same face every time,
 * hers alone) with her `face` score as beauty on top (lib/beauty). Pure: no rendering here.
 */
import type { Person } from "../engine/types";
import { rng } from "../engine/rng";
import { ballsCM, dickCM, feetOf } from "../engine/genitals";
import { DEFAULT_SHAPE, type HumanShape } from "./mh";
import { randomFace, type Face } from "./beauty";
import { manly } from "./vectorart";

/** What HumanView draws on the surface of her. Matches views/HumanView's Look. */
export interface FigureLook {
  hair?: string;
  hairColor?: string;
  eyebrows?: string;
  eyelashes?: string;
  eyes?: string;
  body?: string;
  genitals?: string[];
  /** Multiplies the skin texture (linear RGB), to bring a texture to her exact tone. */
  skinTint?: [number, number, number];
  /** The skin texture id. */
  skin?: string;
  clothes?: string[];
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// ── ancestry: which of MakeHuman's three skin and face families, in what shares ────────────────
type Mix = { caucasian: number; african: number; asian: number };
const RACE: Record<string, Mix> = {
  white: { caucasian: 1, african: 0, asian: 0 },
  asian: { caucasian: 0, african: 0, asian: 1 },
  black: { caucasian: 0, african: 1, asian: 0 },
  latina: { caucasian: 0.6, african: 0.15, asian: 0.25 },
  "middle eastern": { caucasian: 0.85, african: 0.05, asian: 0.1 },
  "indo-aryan": { caucasian: 0.6, african: 0.2, asian: 0.2 },
  "pacific islander": { caucasian: 0.2, african: 0.3, asian: 0.5 },
  amerindian: { caucasian: 0.15, african: 0, asian: 0.85 },
};

// ── skin: the tone she's described with, as sRGB; the texture is tinted to it ──────────────────
const TONES: [RegExp, [number, number, number]][] = [
  [/\b(albino|porcelain|snow)/, [242, 214, 200]],
  [/\bpale/, [236, 204, 184]],
  [/\bfair/, [228, 190, 165]],
  [/\blight brown/, [176, 128, 94]],
  [/\b(light|white)/, [220, 180, 150]],
  [/\bolive/, [198, 158, 120]],
  [/\b(tan|tanned|bronze)/, [192, 146, 110]],
  [/\b(deep brown|dark brown)/, [104, 66, 46]],
  [/\b(ebony|black|very dark)/, [70, 46, 34]],
  [/\bdark/, [88, 57, 40]],
  [/\bbrown/, [142, 96, 68]],
];
/** Each skin texture's own torso colour (sRGB), measured from the files, so a tint can land on a tone. */
const SKIN_MEAN: Record<string, [number, number, number]> = {
  young_caucasian_female: [213, 169, 141], young_caucasian_male: [226, 174, 142],
  middleage_caucasian_female: [214, 173, 144], middleage_caucasian_male: [213, 172, 144],
  old_caucasian_female: [220, 184, 160], old_caucasian_male: [233, 190, 154],
  young_asian_female: [216, 171, 137], young_asian_male: [206, 167, 141],
  middleage_asian_female: [220, 180, 150], middleage_asian_male: [216, 175, 145],
  old_asian_female: [210, 158, 121], old_asian_male: [198, 140, 102],
  young_african_female: [105, 62, 44], young_african_male: [85, 54, 37],
  middleage_african_female: [107, 62, 44], middleage_african_male: [99, 62, 42],
  old_african_female: [103, 48, 28], old_african_male: [106, 62, 38],
};
const lin = (c: number) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };

/** How much to multiply her skin texture by, per channel in linear light, so it reads as her
 *  tone: the ratio of the tone to the texture's own colour. Can pass 1 to lighten. */
export function skinTint(skin: string, texture: string): [number, number, number] | undefined {
  const tone = TONES.find(([re]) => re.test(skin.toLowerCase()))?.[1];
  const mean = SKIN_MEAN[texture];
  if (!tone || !mean) return undefined;
  // Only part of the way: the texture's colour is measured off its shading too, and the lights
  // warm it, so the full ratio overshoots (a pale woman came out chalk-white).
  return tone.map((t, i) => clamp(Math.pow(lin(t) / lin(mean[i]), 0.6), 0.45, 1.35)) as [number, number, number];
}

/** The tone's lightness, 0 to 1, for choosing which skin texture family to start from. */
function toneLightness(skin: string): number | undefined {
  const tone = TONES.find(([re]) => re.test(skin.toLowerCase()))?.[1];
  return tone ? (0.2126 * lin(tone[0]) + 0.7152 * lin(tone[1]) + 0.0722 * lin(tone[2])) : undefined;
}

// ── hair ──────────────────────────────────────────────────────────────────────────────────────
const HAIR_COLORS: [RegExp, string][] = [
  [/platinum|white|snow/, "#e0d6c2"], [/strawberry/, "#c48a5a"], [/blond/, "#c9a46a"],
  [/silver|grey|gray/, "#9a948c"], [/ginger|copper|orange/, "#b5542c"], [/auburn/, "#7a3a22"], [/red/, "#a4472a"],
  [/pink/, "#d78aa6"], [/purple|violet|lavender/, "#6b4596"], [/blue/, "#3d5fa8"], [/green/, "#3f8a55"],
  [/light brown|chestnut|honey/, "#8a6542"], [/dark brown/, "#3b2a20"], [/brown|brunette/, "#6b4a30"], [/black|raven/, "#1b1512"],
];
export function hairHex(color: string): string {
  const c = color.toLowerCase();
  return HAIR_COLORS.find(([re]) => re.test(c))?.[1] ?? "#3b2a20";
}

function hairStyle(p: Person, r: () => number, man: boolean): string | undefined {
  const b = p.body, s = (b.hair_style ?? "").toLowerCase(), len = b.hair_length ?? 0;
  if (len <= 1 || /shav|bald/.test(s)) return undefined;
  if (/afro|kink|coil/.test(s) || (p.origin.race === "black" && len < 30 && r() < 0.6)) return "hair-afro01";
  if (/braid/.test(s) && len > 15) return "hair-braid01";
  if (/(tied back|ponytail|pinned|bun|tail)/.test(s) && len > 15) return "hair-ponytail01";
  if (/crop|short|pixie|buzz/.test(s) || len < 10) return man ? (r() < 0.5 ? "hair-short01" : "hair-short03") : (r() < 0.5 ? "hair-short02" : "hair-short04");
  if (len < 30) return r() < 0.5 ? "hair-bob01" : "hair-bob02";
  return "hair-long01";
}

const EYES: [RegExp, string][] = [
  [/ice|pale blue/, "ice"], [/light blue|sky/, "lightblue"], [/deep blue|dark blue|sapphire/, "deepblue"],
  [/blue.?green|teal|turquoise|aqua/, "bluegreen"], [/blue/, "blue"], [/green|emerald/, "green"],
  [/grey|gray|silver/, "grey"], [/hazel|amber|light brown|honey/, "brownlight"], [/brown|black|dark/, "brown"],
];
const eyeColor = (c: string) => EYES.find(([re]) => re.test(c.toLowerCase()))?.[1] ?? "brown";

// ── clothes: each outfit in the wardrobe as CC0 community garments, layered ────────────────────
/** Wardrobe id → the garments that make it (proxies clothes-c-<name>, tools/makehuman/clothes.mjs).
 *  Under-layers first. Anything not listed (nothing, oil, ropes, an apron) is drawn bare. */
export const OUTFITS: Record<string, string[]> = {
  // modest
  shift: ["shift_dress"],
  conservative: ["preppy_blouse", "wool_pants"],
  sweater: ["fisherman_sweater", "bootcut_jeans"],
  oversized: ["panties01", "loose_tshirt"],
  tjeans: ["tshirt_tucked", "bootcut_jeans"],
  hijab: ["preppy_blouse", "long_skirt", "hijab"],
  abaya: ["abaya_simple", "hijab"],
  // work
  practical: ["crude_tshirt_f", "jean_shorts"],
  uniform: ["shift_dress"],
  slutmaid: ["stockings01", "bodice_top", "tiered_mini"],
  nurse: ["dress_mini03"],
  slutnurse: ["lace_mesh_stock", "sequin_dress"],
  business: ["female_suit"],
  slutbusiness: ["nylons", "blouse_transparent", "tiered_mini"],
  // dresses
  evening: ["princess_gown"],
  minidress: ["strapless_ruffle"],
  halter: ["halter_knee"],
  maternity: ["summer_dress"],
  lolita: ["stockings02", "preppy_blouse", "lolita"],
  // lingerie
  lingerie: ["stockings01", "satin_top", "satin_bottom"],
  preglingerie: ["satin_top", "satin_bottom"],
  kitty: ["bikini_bra", "panty_pink"],
  panties: ["panties01"],
  thong: ["panty_string"],
  boyshorts: ["crude_underwear"],
  pasties: ["panty_string"],
  shirtpanties: ["panties01", "preppy_blouse"],
  // swim and sport
  bikini: ["bikini_bra", "bikini_slip"],
  monokini: ["swimsuit02"],
  onepiece: ["onepiece_purple"],
  burkini: ["skinsuit", "hijab"],
  scalemail: ["bikini_bra", "bikini_slip"],
  sporty: ["crude_bra", "crude_underwear"],
  leotard: ["leotard_short"],
  // costumes
  bunny: ["nylons", "leotard_skimpy"],
  cheerleader: ["stockings02", "crude_tshirt_f", "mini_skirt02"],
  schoolgirl: ["stockings02", "sailor_top", "sailor_skirt"],
  succubus: ["stockings01", "lace_thong", "mesh_shirt", "faun_horns"],
  slutty: ["nylons", "tube_top", "mini_skirt01"],
  netting: ["lace_thong", "mesh_shirt"],
  loincloth: ["loincloth"],
  silk: ["wrap_halter", "harem_pants"],
  western: ["preppy_blouse", "bootcut_jeans", "topboots"],
  fallennun: ["stockings01", "shift_dress", "hijab"],
  // uniforms
  military: ["wool_pants", "military_jacket"],
  police: ["db_female_suit"],
  mounty: ["wool_pants", "fisherman_sweater", "topboots"],
  battledress: ["cargo_pants", "military_jacket"],
  armor: ["galactic_uniform"],
  bodysuit: ["bodysuit_f"],
  // bondage
  latex: ["skinsuit"],
  restrictive: ["lace_thong", "collar_chain"],
  chains: ["collar_chain"],
  penitent: ["slave_outfit", "hijab"],
  // traditional
  habit: ["abaya_simple", "hijab"],
  toga: ["chiton"],
  kimono: ["kimono"],
  qipao: ["halter_midi"],
  slutqipao: ["cutouts_dress"],
  hanbok: ["ruqun"],
  dirndl: ["bodice_ruffle_dress"],
  lederhosen: ["preppy_blouse", "jean_shorts"],
  huipil: ["mycenaean"],
  biyelgee: ["viking_dress"],
  // shoes and legwear (their own slots); flats are left as bare feet, the mesh is too heavy to ship for so little
  shoes_pumps: ["high_heels"],
  shoes_heels: ["high_heels"],
  shoes_extreme: ["high_heels"],
  shoes_boots: ["topboots"],
  legs_short: ["stockings02"],
  legs_long: ["stockings01"],
};

/** What she wears, as proxy ids: her outfit, then her legwear under it and her shoes. */
export function clothesFor(worn: { id?: string; shoes?: string; legwear?: string }): string[] | undefined {
  const names = [...(OUTFITS[worn.legwear ?? ""] ?? []), ...(OUTFITS[worn.id ?? ""] ?? [])];
  // Her own shoes replace any boots the outfit comes with.
  const shoes = OUTFITS[worn.shoes ?? ""];
  const list = shoes ? [...names.filter((n) => n !== "topboots"), ...shoes] : names;
  const out = [...new Set(list)].map((n) => `clothes-c-${n}`);
  return out.length ? out : undefined;
}

/** Her face-shape word nudges her bones the way the word means. */
const FACE_SHAPES: Record<string, Face> = {
  cute: { eyeSize: 0.35, noseLength: -0.3, noseTip: -0.2, cheeks: 0.25, chinLength: -0.3, faceAge: -0.35, noseTurn: 0.3 },
  sensual: { upperLip: 0.45, lowerLip: 0.45, cheekbones: 0.35, eyeOpen: -0.15, jaw: -0.1, cupidsBow: 0.3 },
  exotic: { eyeSpacing: 0.25, cheekbones: 0.45, noseTurn: 0.15, browHeight: 0.2, upperLip: 0.2 },
  masculine: { jaw: 0.6, chinWidth: 0.5, browRidge: 0.6, browHeight: -0.3, noseWidth: 0.3, eyeSize: -0.2, upperLip: -0.3 },
  androgynous: { jaw: 0.2, browRidge: 0.2, upperLip: -0.1, cheekbones: 0.2 },
  normal: {},
};

/**
 * HER SIZES, MEASURED. The game's numbers are real measurements (kilograms through a BMI, cc of
 * breast, cm of cock), and MakeHuman's shapes were measured against them: its average woman is a
 * BMI of about 20 and each step of its weight slider adds about 11.6 to that; its biggest breast is
 * about 1,050cc over a flat chest (tools: the mesh's own volume, shape against shape).
 */
function mhWeight(w: number): number {
  const bmi = 21 + (w > 0 ? w * 0.2 : w * 0.07); // engine/build.ts kgFor
  return clamp(0.5 + (bmi - 21) / 11.6, 0.02, 2.2);
}

/** cc of one breast → MakeHuman's cup slider, and past its biggest, a scale of the breast bones. */
const CUP: [number, number][] = [[0, 0], [68, 0.25], [136, 0.5], [453, 0.75], [1048, 1]];
function breasts(cc: number): { breastSize: number; breastScale: number } {
  const over = Math.max(0, cc - 100); // a flat chest is about 100cc of breast in the game's terms
  if (over >= 1048) return { breastSize: 1, breastScale: Math.cbrt(over / 1048) };
  for (let i = 1; i < CUP.length; i++) {
    const [c0, s0] = CUP[i - 1], [c1, s1] = CUP[i];
    if (over <= c1) return { breastSize: s0 + ((over - c0) / (c1 - c0)) * (s1 - s0), breastScale: 1 };
  }
  return { breastSize: 1, breastScale: 1 };
}

/** Everything the 3D body needs to draw her. */
/** `worn`: wardrobe ids of her outfit, shoes and legwear (data/wardrobe). */
export function figureOf(p: Person, worn: { id?: string; shoes?: string; legwear?: string } = {}): { shape: HumanShape; look: FigureLook } {
  const r = rng(`mh:${p.id}`);
  const b = p.body;
  const man = manly(p);
  const andro = b.face_shape === "androgynous";
  const gender = man ? 1 : andro ? 0.3 : b.face_shape === "masculine" ? 0.45 : 0;

  // Her ancestry; "mixed" (and anything unknown) is a blend rolled from her id.
  const race = (p.origin.race ?? "").toLowerCase();
  let mix = RACE[race];
  if (!mix) { const a = r(), c = r(), d = r(); mix = { caucasian: a + 0.2, african: c * 0.8, asian: d * 0.8 }; }
  // The texture family follows the skin she's described with, not only her race: a pale
  // woman from anywhere starts from a light texture, a dark one from a dark texture.
  const light = toneLightness(b.skin);
  let tex: "caucasian" | "asian" | "african" = mix.african > mix.caucasian && mix.african > mix.asian ? "african" : mix.asian > mix.caucasian ? "asian" : "caucasian";
  if (light !== undefined) {
    if (light < 0.12) tex = "african";
    else if (tex === "african") tex = mix.asian > mix.caucasian ? "asian" : "caucasian";
  }

  const face: Face = { ...randomFace(r) };
  for (const [k, v] of Object.entries(FACE_SHAPES[b.face_shape] ?? {})) face[k as keyof Face] = clamp((face[k as keyof Face] ?? 0) * 0.5 + (v as number), -1, 1);
  const head = { headRound: r() * 0.5, headOval: r() * 0.7, headSquare: r() * (man ? 0.6 : 0.25), headHeart: r() * (man ? 0.1 : 0.5) };

  const implantShare = b.boobs ? clamp(b.boob_implant / b.boobs) : 0;
  const age = p.physical_age ?? p.age;
  const shape: HumanShape = {
    ...DEFAULT_SHAPE,
    gender, age, height: b.height_cm,
    weight: mhWeight(b.weight),
    muscle: clamp(0.5 + b.muscle / 220, 0.05, 1),
    ...breasts(man ? Math.max(0, b.boobs - 150) : b.boobs),
    breastFirmness: clamp(0.62 + implantShare * 0.35 - Math.max(0, age - 30) * 0.008 - (b.lactation ? 0.1 : 0)),
    african: mix.african, asian: mix.asian, caucasian: mix.caucasian,
    // The game's belly is cc of everything in it; about half of that stands out of her. MakeHuman's
    // pregnant shape holds the first 3.7 litres, a round belly the rest.
    pregnant: clamp((b.belly * 0.55) / 3655),
    bellyExtra: Math.max(0, (b.belly * 0.55 - 3655) / 1000),
    // EU shoe size is 1.5 × (foot + 1.5 cm); a foot is usually about 15% of her height.
    footScale: clamp((feetOf(p).size / 1.5 - 1.5) / (0.15 * b.height_cm), 0.6, 1.6),
    butt: clamp((b.butt - 3) / 3.5, -1, 1.8),
    hips: clamp(b.hips / 2, -1, 1),
    waist: clamp(b.waist / 100, -1, 1),
    stomachTone: clamp(b.muscle / 120 - Math.max(0, b.weight) / 200, -1, 1),
    face, beauty: clamp((b.face - 50) / 45, -1, 1),
    ...head,
    penisLength: 0, penisGirth: 0, balls: 0,
    // Her cock and balls at the game's own centimetres (genitals.ts), so a monstrous one is drawn monstrous.
    penisCm: b.dick ? dickCM(b.dick) : undefined,
    ballsCm: b.balls ? Math.max(1.5, ballsCM(b.balls)) : undefined,
    erection: b.penile_implant ? 0.9 : 0.15,
  };

  const band = (shape.age - shape.beauty * 12) < 35 ? "young" : (shape.age - shape.beauty * 12) < 55 ? "middleage" : "old";
  const skinTex = `${band}_${tex}_${gender < 0.5 ? "female" : "male"}`;
  const genitals: Pick<FigureLook, "body" | "genitals"> = b.dick
    ? { body: "body-cock", genitals: [] }
    : b.vagina !== null
      ? { body: "body-vulva", genitals: [`genitals-labia-${["short", "short", "medium", "long"][b.labia ?? 0]}`] }
      : { body: undefined, genitals: [] };

  const look: FigureLook = {
    hair: hairStyle(p, r, man),
    hairColor: hairHex(b.hair_color ?? ""),
    eyes: eyeColor(b.eye_color ?? ""),
    eyebrows: `eyebrows-eyebrow${String(1 + Math.floor(r() * (man ? 12 : 9))).padStart(3, "0")}`,
    eyelashes: man ? "eyelashes-eyelashes02" : "eyelashes-eyelashes01",
    skinTint: skinTint(b.skin ?? "", skinTex),
    clothes: clothesFor(worn),
    ...genitals,
  };
  return { shape, look: { ...look, skin: skinTex } };
}
