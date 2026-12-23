import { FEATURES } from "./features";
import { ASSIGNMENTS } from "../data/assignments";
import { FETISHES, QUIRKS, FLAWS } from "../data/intimacy";
import { NATIONS } from "../data/people";
import { setSpeech, registerOf } from "./voice";
import { OWN_SLOTS } from "./likeness";
import type { Person } from "./types";
import { setByYou, markSet } from "./locks";
import { syncAgeFacts } from "./generate";

type Path = (string | number)[];

/** Keyed by the path with array indices replaced by "*". */
const ENUMS: Record<string, readonly (string | number)[]> = {
  "body.features.*.id": Object.keys(FEATURES),
  "health.injuries.*.severity": ["minor", "notable", "grave"],
  "womb.uterus": ["natal", "anal", "none"],
  "womb.fetuses.*.sex": ["XX","XY"],
  "rules.mobility": ["free","kept"],
  "rules.speech": ["free","spoken_to","silent"],
  "rules.outsiders": ["none","talk","touch"],
  "room.levels.space": [-1,0,1,2,3,4],
  status: ["owned", "indentured", "free", "sold", "dead"],
  pronouns: ["she/her", "he/him", "they/them"],
  assignment: ASSIGNMENTS.map((a) => a.id),
  "origin.nationality": NATIONS.map((n) => n.name),
  "body.face_shape": ["masculine", "androgynous", "normal", "cute", "sensual", "exotic"],
  "body.nipples": ["tiny", "cute", "puffy", "inverted", "partially inverted", "huge", "flat", "fuckable"],
  "body.pubic_hair": ["hairless", "waxed", "in a strip", "neat", "bushy", "very bushy"],
  "body.eyes": ["normal", "nearsighted", "blind", "prosthetic"],
  "body.ears": ["normal", "hard of hearing", "deaf", "prosthetic"],
  "body.teeth": ["normal", "crooked", "gapped", "fixed", "removable", "pointy", "baleen"],
  "body.voice": [0, 1, 2, 3],
  "body.hips": [-2, -1, 0, 1, 2, 3],
  "body.shoulders": [-2, -1, 0, 1, 2],
  "body.areolae": [0, 1, 2, 3, 4],
  "body.labia": [0, 1, 2, 3],
  "body.vagina_lube": [0, 1, 2],
  "body.prostate": [0, 1, 2, 3],
  "body.lactation": [0, 1, 2],
  "body.feet.arch": ["flat", "normal", "high"],
  "body.feet.shape": ["egyptian", "greek", "roman", "germanic", "celtic"],
  "body.feet.width": ["narrow", "average", "wide"],
  "body.feet.soles": ["soft", "normal", "calloused"],
  "body.feet.ticklish": [0, 1, 2, 3],
  "psyche.state": ["intact", "fracturing", "broken"],
  "psyche.break_mode": ["dissociative", "fawning", "mirror", "fractured"],
  latitude: ["slave", "latitude", "free"],
  "persona.speech.stress": ["clams", "babbles"],
  "persona.dealing.bent": ["pours", "spare", "drifts", "vague", "shades"],
  "persona.preferred_hole.hole": ["mouth", "vagina", "anus", "boobs"],
  "persona.attachment.style": ["secure", "anxious", "avoidant", "disorganized"],
  "persona.intelligence": ["impaired", "slow", "average", "sharp", "brilliant"],
  "persona.attracted_to": ["women", "men", "anyone", "no one"],
  "persona.fetishes.*.name": FETISHES.map((f) => f.id),
  "persona.quirk.id": QUIRKS.map((q) => q.id),
  "persona.flaw.id": FLAWS.map((f) => f.id),
  "persona.paraphilia": ["abusive", "anal addict", "attention whore", "breast growth", "breeder", "cum addict", "malicious", "neglectful", "self hating"],
  "health.illness": [0, 1, 2, 3, 4, 5],
  "health.curatives": [0, 1, 2],
  "health.aphrodisiacs": [0, 1, 2, 3],
  "health.diet": ["healthy", "restricted", "fattening", "muscle building", "slimming", "cleansing", "XX", "XY", "XXY"],
  "fame.prestige": [0, 1, 2, 3],
  "romance.standing": ["property", "favourite", "kept", "courted", "betrothed", "wife", "keeper"],
};

/** Fields that mean "absent" when null, and what "present" starts at. */
const NULLABLE: Record<string, number> = { "body.dick": 3, "body.balls": 3, "body.vagina": 1, "body.foreskin": 3 };

/** Blank items for the lists you can add to. */
const TEMPLATES: Record<string, () => unknown> = {
  "persona.exchanges": () => ({ you: "", her: "" }),
  "persona.fetishes": () => ({ name: "submissive", strength: 50, known: true }),
  "persona.core_traits": () => "",
  "persona.values": () => "",
  "persona.texture": () => "",
  "body.marks": () => ({ kind: "tattoo", where: "lower back", what: "a tattoo", week: 0 }),
  "health.injuries": () => ({ what: "an injury", severity: "minor", week: 0 }),
  "health.drugs": () => "female hormones",
  "psyche.active_states": () => "",
  "body.feet.jewelry": () => "an anklet",
};

/** Optional records and what adding one starts as. */
const OPTIONAL: Record<string, () => unknown> = {
  "persona.portrait": () => "",
  "persona.own_lines": () => ({ reg: "", lines: {} }),
  ...Object.fromEntries(Object.keys(OWN_SLOTS).map(k => ["persona.own_lines.lines." + k, () => []])),
  "persona.voice": () => ({}),
  "persona.voice.diction": () => "",
  "persona.voice.syntax": () => "",
  "persona.voice.rhythm": () => "",
  "persona.voice.agenda": () => "",
  "persona.voice.tics": () => [],
  "persona.voice.never_says": () => [],
  "persona.voice.example_lines": () => [],
  "persona.speech.opener": () => "",
  "persona.speech.second": () => ({ language: "", fluency: 1 }),
  "persona.interests": () => [],
  "persona.goals": () => [],
  "persona.talents": () => [],
  "persona.anecdotes": () => [],
  "persona.signature": () => "",
  "persona.exchanges": () => [],
  "persona.preferred_hole": () => ({ hole: "mouth", known: false }),
  "persona.behavior": () => ({}),
  "persona.behavior.quirk": () => "",
  "persona.behavior.flaw": () => "",
  "persona.behavior.worn": () => 0,
  "persona.quirk": () => ({ id: "romantic", known: true }),
  "persona.flaw": () => ({ id: "hates anal", known: true, worn: 0 }),
  "persona.paraphilia": () => "cum addict",
  "psyche.break_mode": () => "fawning",
  "origin.from": () => "",
  surname: () => "",
  latitude: () => "slave",
  allowance: () => 0,
  purse: () => 0,
  legwear: () => "",
  "romance.vow": () => "",
  "romance.exclusive": () => false,
};

/** Things that are not hers to edit here, or that break the save if touched. */
const SKIP = new Set(["pursuit","inherited","womb.fetuses.*.id","womb.fetuses.*.mother_id","today", "room.spaceSince", "id", "portrait_url", "visual_signature", "bond.read", "persona.set_by_you",
  "persona.speech_own", "persona.speech.v", "persona.dealing.v"]);
const UNIT = new Set(["persona.gregariousness", "persona.conscience", "persona.dealing.guile", "persona.dealing.sureness",
  ...["spread", "fumble", "formality", "directness", "tangents", "humour", "asks", "feeling", "vocabulary", "second.fluency"]
    .map(k => "persona.speech." + k)]);


const keyOf = (path: Path) => path.map((p) => (typeof p === "number" ? "*" : p)).join(".");

function entriesOf(value: object, path: Path): [string | number, unknown][] {
  if (Array.isArray(value)) return value.map((v,i) => [i,v]);
  const entries = Object.entries(value);
  const prefix = path.length ? keyOf(path) + "." : "";
  for (const key of Object.keys(OPTIONAL)) {
    if (!key.startsWith(prefix)) continue;
    const name = key.slice(prefix.length);
    if (!name.includes(".") && !Object.hasOwn(value, name)) entries.push([name, undefined]);
  }
  return entries.filter(([name]) => !SKIP.has(prefix + name));
}

function setAt(obj: unknown, path: Path, value: unknown): void {
  let o = obj as Record<string | number, unknown>;
  for (const [index, k] of path.slice(0, -1).entries()) {
    if (o[k] == null) o[k] = typeof path[index + 1] === "number" ? [] : {};
    o = o[k] as Record<string | number, unknown>;
  }
  o[path[path.length - 1]] = value;
}

// Empty arrays of records must never be written back as strings.
const RECORDS = new Set(["womb.fetuses","body.features","room.touches","agreements","ways","lies","manner","stains","growing"]);
export function stringList(key: string, value: unknown[]): boolean {
  return !RECORDS.has(key) && (value.length > 0 || typeof TEMPLATES[key]?.() !== "object") && value.every(v=>typeof v==="string");
}
export { ENUMS, NULLABLE, TEMPLATES, OPTIONAL, UNIT, keyOf, entriesOf };
export type { Path };

export function writeField(p: Person, path: Path, value: unknown) {
    if (path.join(".") === "persona.speech_pattern") {
      // setSpeech clears old generated material. Authored examples and voice
      // settings belong to the player, even while a text override is active.
      const voice = setByYou(p, "voice") && structuredClone(p.persona.voice);
      const examples = setByYou(p, "exchanges") && p.persona.exchanges;
      setSpeech(p, String(value ?? ""));
      if (voice) p.persona.voice = voice;
      if (examples) p.persona.exchanges = examples;
    } else setAt(p, path, value);
    if (path.join(".") === "persona.own_lines" && p.persona.own_lines) p.persona.own_lines.reg = registerOf(p);
    if (path[0] === "persona" && typeof path[1] === "string") markSet(p, path[1]);
    if (path.join(".") === "age") syncAgeFacts(p);
  const field = keyOf(path);
  if (field === "womb.weeks" && p.womb.fetuses.length) {
    const delta = p.womb.weeks - Math.max(...p.womb.fetuses.map(f=>f.week));
    for (const f of p.womb.fetuses) f.week = Math.max(0,f.week + delta);
  }
  if (field === "womb.fetuses.*.week" || field === "womb.fetuses" || field === "womb.weeks")
    p.womb.weeks = Math.max(0,...p.womb.fetuses.map(f=>f.week));
  if (path.join(".") === "room.levels.space" && p.room) delete p.room.spaceSince;
}
