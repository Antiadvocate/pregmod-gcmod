/**
 * HOW BEAUTIFUL SHE IS, AS SHAPES. Each woman has her own face (the `face` record: her bones, each
 * -1..1 onto one of MakeHuman's paired targets), and `beauty` (-1..1) says how far it's pulled
 * toward what people find attractive or away from it. Zero leaves her face exactly as it is.
 *
 * The pull follows what the attractiveness research keeps finding:
 *  - averageness (Langlois & Roggman 1990): features near the population mean read as attractive,
 *    so beauty shrinks her quirks; plainness grows them, which also keeps plain faces distinct;
 *  - femininity in women's faces (Perrett 1998, Cunningham 1986): bigger, more open eyes, a smaller
 *    nose with a finer tip, fuller lips with a defined bow, high cheekbones, a narrow jaw and
 *    short chin. Men are pulled the other way on jaw, brow and chin (a squarer, stronger lower face);
 *  - youth and health cues: no eye bags or double chin, a younger-looking face, a faint smile in
 *    the resting mouth rather than turned-down corners, ears close to the head;
 *  - the body: a waist-to-hip ratio near 0.7 (Singh 1993) and a firm stomach and breasts.
 *
 * Every number is a target weight; `ideal` is where full beauty lands for a woman and for a man,
 * `bad` is where plainness drifts toward (null: only her own quirk is exaggerated).
 */
export type FaceKey =
  | "eyeSize" | "eyeOpen" | "eyeSpacing" | "eyeBags" | "browHeight" | "browRidge"
  | "noseWidth" | "noseLength" | "noseHump" | "nostrils" | "noseTip" | "noseTurn"
  | "upperLip" | "lowerLip" | "cupidsBow" | "mouthWidth" | "smile"
  | "cheekbones" | "cheeks" | "jaw" | "chinWidth" | "chinLength" | "chinForward" | "underbite"
  | "forehead" | "faceAge" | "doubleChin" | "ears" | "earsOut";

export interface FaceFeature {
  key: FaceKey;
  label: string;
  /** decr/incr target pairs, one per side where MakeHuman has a left and a right. */
  pairs: [string, string][];
  ideal: [female: number, male: number];
  bad: [female: number, male: number] | null;
}

const LR = (dir: string, stem: string, neg: string, pos: string): [string, string][] =>
  ["l", "r"].map((s) => [`${dir}/${s}-${stem}-${neg}`, `${dir}/${s}-${stem}-${pos}`]);
const one = (dir: string, stem: string, neg = "decr", pos = "incr"): [string, string][] => [[`${dir}/${stem}-${neg}`, `${dir}/${stem}-${pos}`]];

export const FACE: FaceFeature[] = [
  { key: "eyeSize", label: "Eye size", pairs: LR("eyes", "eye-scale", "decr", "incr"), ideal: [0.5, 0.15], bad: [-0.6, -0.6] },
  { key: "eyeOpen", label: "Eyes open", pairs: LR("eyes", "eye-height2", "decr", "incr"), ideal: [0.25, 0.1], bad: [-0.5, -0.5] },
  { key: "eyeSpacing", label: "Eye spacing", pairs: LR("eyes", "eye-trans", "in", "out"), ideal: [0.05, 0], bad: null },
  { key: "eyeBags", label: "Eye bags", pairs: LR("eyes", "eye-bag", "decr", "incr"), ideal: [-0.6, -0.4], bad: [0.8, 0.8] },
  { key: "browHeight", label: "Brow height", pairs: one("eyebrows", "eyebrows-trans", "down", "up"), ideal: [0.25, -0.1], bad: [-0.5, -0.5] },
  { key: "browRidge", label: "Brow ridge", pairs: one("eyebrows", "eyebrows-trans", "backward", "forward"), ideal: [-0.4, 0.15], bad: [0.5, 0.6] },
  { key: "noseWidth", label: "Nose width", pairs: one("nose", "nose-scale-horiz"), ideal: [-0.5, -0.1], bad: [0.7, 0.7] },
  { key: "noseLength", label: "Nose length", pairs: one("nose", "nose-scale-vert"), ideal: [-0.25, 0], bad: [0.6, 0.6] },
  { key: "noseHump", label: "Nose hump", pairs: one("nose", "nose-hump"), ideal: [-0.35, 0], bad: [0.8, 0.8] },
  { key: "nostrils", label: "Nostrils", pairs: one("nose", "nose-flaring"), ideal: [-0.3, -0.1], bad: [0.6, 0.6] },
  { key: "noseTip", label: "Nose tip", pairs: one("nose", "nose-point-width"), ideal: [-0.35, -0.1], bad: [0.6, 0.6] },
  { key: "noseTurn", label: "Tip up", pairs: one("nose", "nose-point", "down", "up"), ideal: [0.25, 0], bad: [-0.6, -0.6] },
  { key: "upperLip", label: "Upper lip", pairs: one("mouth", "mouth-upperlip-volume"), ideal: [0.5, 0.05], bad: [-0.6, -0.6] },
  { key: "lowerLip", label: "Lower lip", pairs: one("mouth", "mouth-lowerlip-volume"), ideal: [0.55, 0.1], bad: [-0.6, -0.6] },
  { key: "cupidsBow", label: "Cupid's bow", pairs: one("mouth", "mouth-cupidsbow"), ideal: [0.35, 0.1], bad: [-0.4, -0.4] },
  { key: "mouthWidth", label: "Mouth width", pairs: one("mouth", "mouth-scale-horiz"), ideal: [0.1, 0.05], bad: null },
  { key: "smile", label: "Mouth corners", pairs: one("mouth", "mouth-angles", "down", "up"), ideal: [0.25, 0.15], bad: [-0.5, -0.5] },
  { key: "cheekbones", label: "Cheekbones", pairs: LR("cheek", "cheek-bones", "decr", "incr"), ideal: [0.6, 0.35], bad: [-0.5, -0.5] },
  { key: "cheeks", label: "Cheeks", pairs: LR("cheek", "cheek-volume", "decr", "incr"), ideal: [-0.15, -0.2], bad: [0.5, 0.5] },
  { key: "jaw", label: "Jaw", pairs: one("chin", "chin-bones"), ideal: [-0.5, 0.35], bad: [0.7, -0.6] },
  { key: "chinWidth", label: "Chin width", pairs: one("chin", "chin-width"), ideal: [-0.3, 0.2], bad: [0.5, -0.5] },
  { key: "chinLength", label: "Chin length", pairs: one("chin", "chin-height"), ideal: [-0.2, 0.1], bad: [0.6, 0.6] },
  { key: "chinForward", label: "Chin forward", pairs: one("chin", "chin-prominent"), ideal: [0.1, 0.3], bad: [-0.6, -0.6] },
  { key: "underbite", label: "Underbite", pairs: one("chin", "chin-prognathism"), ideal: [0, 0], bad: [0.6, 0.6] },
  { key: "forehead", label: "Forehead", pairs: one("forehead", "forehead-scale-vert"), ideal: [-0.1, 0], bad: [0.6, 0.6] },
  { key: "faceAge", label: "Face age", pairs: one("head", "head-age"), ideal: [-0.5, -0.2], bad: [0.5, 0.5] },
  { key: "doubleChin", label: "Double chin", pairs: one("neck", "neck-double"), ideal: [-0.6, -0.5], bad: [0.7, 0.7] },
  { key: "ears", label: "Ear size", pairs: LR("ears", "ear-scale", "decr", "incr"), ideal: [-0.25, -0.1], bad: [0.6, 0.6] },
  { key: "earsOut", label: "Ears out", pairs: LR("ears", "ear-flap", "decr", "incr"), ideal: [-0.4, -0.3], bad: [0.8, 0.8] },
];

export type Face = Partial<Record<FaceKey, number>>;

const clamp = (x: number, a = -1, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Her face as drawn: her own bones pulled toward the ideal (beauty > 0) or away (beauty < 0).
 *  Full beauty keeps about a sixth of her own quirks, so two beauties still look like two people. */
export function beautifyFace(face: Face, beauty: number, gender: number): Record<FaceKey, number> {
  const out = {} as Record<FaceKey, number>;
  const b = clamp(beauty);
  for (const f of FACE) {
    const x = face[f.key] ?? 0;
    const ideal = lerp(f.ideal[0], f.ideal[1], clamp(gender, 0, 1));
    if (b >= 0) out[f.key] = lerp(x, ideal, 0.85 * Math.pow(b, 0.8));
    else {
      const a = -b;
      const bad = f.bad ? lerp(f.bad[0], f.bad[1], clamp(gender, 0, 1)) : null;
      // Her own quirk, grown; then a drift toward the plain end of the feature.
      const grown = x * (1 + (bad === null ? 1.2 : 1.0) * a);
      out[f.key] = clamp(bad === null ? grown : lerp(grown, bad, 0.35 * a));
    }
  }
  return out;
}

/** The body side of beauty, applied lightly (the game's own body stats lead): a waist-to-hip
 *  ratio toward 0.7, a firmer stomach and breasts. Returns offsets to add, scaled by femininity. */
export function beautyBody(beauty: number, gender: number) {
  const k = Math.max(0, beauty) * (1 - clamp(gender, 0, 1)) * 0.35 + Math.min(0, beauty) * 0.25;
  return { waist: -0.6 * k, hips: 0.4 * k, stomachTone: 0.7 * k, breastFirmness: 0.35 * k, butt: 0.3 * k };
}

/** A random face: everyone's quirks, roughly normal around the average. */
export function randomFace(rnd: () => number = Math.random): Face {
  const g = () => (rnd() + rnd() + rnd() - 1.5) * 0.7; // about ±0.35 sd, rarely past ±0.9
  return Object.fromEntries(FACE.map((f) => [f.key, clamp(g())])) as Face;
}
