/**
 * THE CITY'S OWN STORY — when something big has happened in the arcology, how it lands on the people
 * who live in it, told about them and not through one of the owner's slaves.
 *
 * It used to come as one of the goings-on: a slave picked to carry the week's news, so that a
 * massacre on the docks reached the player as a house girl hearing about it at her table. The city
 * doesn't need a slave to have a story. Here the cast is real residents, with the homes and jobs the
 * town already gave them, and the choices land on the owner's standing and purse, since no slave of
 * his is in it.
 */
import type { PendingEvent, SaveState } from "./types";
import { call, parseJson } from "../llm";
import { modelsAvailable } from "../config";
import { coarsen, REGISTER_TAIL } from "./register";
import { HOUSE_STYLE, NOT_PAPERWORK } from "./prompts";
import { PLAIN_RULES } from "./style";
import { cityPicture } from "./snapshot";
import { weightBrief } from "./fates";
import { bigLately } from "./goings";
import { residentsOf, around } from "./town/residents";
import { spotById } from "./town/spots";
import { rng } from "./rng";
import { unclearSlips } from "./unclear";
import { isBanned } from "./bans";
import { file, note, partIn } from "./others";

/** The effects a story with none of the owner's people in it can carry. */
const CITY_EFFECTS: Record<string, string> = {
  cash: "money changes hands (value: how much, negative when you pay)",
  rep: "it changes what the arcology thinks of you (value: how much, negative when it costs you)",
  rumor: "people talk about it (value: what they say)",
  kindness: "you're kind to them",
  cruelty: "you're cruel to them",
  promise_kept: "you keep your word to them",
  nothing: "you leave it alone",
};

const CITY_SYSTEM = `You write one event for Free Cities, an adult text game about owning an arcology where slavery is legal and ordinary. Something big has happened in the arcology lately (WHAT HAPPENED), and this event is how it has landed on some of the people who live here, the ones under WHO, with the homes and jobs they already have: what it did to them, what they're doing about it, what they want or fear now, what they say to each other. None of the owner's slaves is in it, because this is the city's own story.

- Build it out of WHAT HAPPENED, these people, and the city as it stands in THE CITY WHERE THIS HAPPENS. It happens somewhere that exists, their homes, their work, a street of their district.
- Name only the people under WHO, and only use the ones it needs. Everyone else stays unnamed, a neighbour, a crowd, a shopkeeper.
- They live in the world described under THE WORLD THEY ALL GREW UP IN and know the owner on sight and whose city this is, and they act like it.
- ${NOT_PAPERWORK}
- Tell it the way the original game tells its events: the narrator says plainly what happened, to whom, where, and what it did to them, so the owner could follow it without having read anything else. If someone speaks, it's one person, saying what they mean in whole sentences, the way they'd tell somebody who wasn't there.
- Write one or two short paragraphs in the second person and the present tense, ending where the owner could step in, though often the owner only hears about it.

Then give three different choices for the owner, each with an effect from EFFECT IDS. At least one of them leaves it alone.

${HOUSE_STYLE}

Output ONE strict JSON object and nothing else:
{"title":"2-5 words","situation":"...","options":[{"label":"what you do, 2-9 words","note":"a few plain words for the player, never the effect's description","effect":"effect id","value":"optional"}],"cast":["the names from WHO that you used"]}`;

/** Write it, when something big has happened and the city has people in it. */
export async function generateCityStory(s: SaveState, snapshot = ""): Promise<PendingEvent | null> {
  if (!modelsAvailable() || s.models.lean_mode) return null;
  const week = s.arcology.week;
  if (s.events.some((e) => e.id === `city-${week}`)) return null;
  // Only what happened here: a revolt in somebody else's arcology on the news isn't the city's story.
  const big = bigLately(s, { news: false });
  if (!big.length) return null;
  const pool = residentsOf(s).filter((r) => around(s, r.id));
  if (pool.length < 2) return null;
  const r = rng(`city:${week}:${big[0]}`);
  const who = [...pool].sort(() => r() - 0.5).slice(0, 2);
  let given = "";
  const res = await call({ narration: true, tag: "city",
    system: CITY_SYSTEM,
    user: (given = [
      snapshot,
      weightBrief(s),
      cityPicture(s),
      `## WHAT HAPPENED\n${big.map((b) => `· ${b}`).join("\n")}`,
      `## WHO\n${who.map((x) => `· ${x.name}, ${x.age}, ${x.sex}, ${x.cls}, who ${x.job.replace(/^a /, "is a ")}, and lives at ${spotById(s, x.home)?.name ?? "home"}`).join("\n")}`,
      `## EFFECT IDS\n${Object.entries(CITY_EFFECTS).map(([k, v]) => `${k}: ${v}`).join("\n")}`,
      PLAIN_RULES,
      REGISTER_TAIL,
    ].filter(Boolean).join("\n\n")),
    model: s.models.narrator_model,
    fallback: s.models.fallback_model,
    json: true,
    maxTokens: 1100,
    temperature: 0.95,
  });
  if (!res.ok) return null;
  const out = parseJson<{ title?: string; situation?: string; options?: { label?: string; note?: string; effect?: string; value?: string | number }[]; cast?: string[] }>(coarsen(res.text));
  if (!out?.situation || !Array.isArray(out.options)) return null;
  const situation = String(out.situation).slice(0, 2400);
  if (isBanned(s, `${out.title ?? ""} ${situation}`)) return null;
  // One of the owner's own turned up after all: this isn't the place for her.
  if (Object.values(s.people).some((p) => (p.status === "owned" || p.status === "indentured") && new RegExp(`\\b${p.name.split(" ")[0]}\\b`).test(situation))) return null;
  // Something the owner can't follow isn't worth showing him (engine/unclear).
  if (unclearSlips(situation, big.join(" "), 1, given).length) return null;
  const kept = out.options.filter((o) => o?.label && o.effect && CITY_EFFECTS[String(o.effect)]).slice(0, 4);
  if (kept.length < 2) return null;
  const options = kept.map((o, i) => ({ id: `c${i}:${o.effect}:${String(o.value ?? "").replace(/:/g, " ")}`, label: String(o.label).slice(0, 80), note: o.note ? String(o.note).slice(0, 90) : undefined }));
  // The residents it used go on file, so they can come up again as who they are.
  for (const x of who) if (situation.includes(x.name.split(" ")[0])) { const f = file(s, x.name, x.job, x.sex === "man" ? "he" : "she"); if (f) note(s, f, partIn(situation, x.name)); }
  return {
    id: `city-${week}`,
    kind: "dynamic",
    seed: situation,
    options,
    week,
    severity: "notable",
    written: { model: res.model, title: out.title ? String(out.title).slice(0, 60) : undefined },
  };
}
