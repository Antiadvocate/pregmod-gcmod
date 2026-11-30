/**
 * THE PICTURE OF WHAT JUST HAPPENED.
 *
 * The sampler used to be handed everyone in the room and the act's own line, "you soak her feet",
 * and it did what a sampler does with that: three women on a sofa, or one woman rubbing lotion into
 * her own soles, because "you" isn't anybody and the room had three people in it. A picture is one
 * frame of one moment, so this decides the frame first: who is actually in it (the ones doing and
 * being done to, and the owner whenever the owner is one of them, drawn from the You screen), what
 * they're doing to each other, in plain third-person words, and roughly where the camera is.
 *
 * With a model, a small call reads the prose and says who and what. Without one, the act and the
 * names in the last paragraph decide.
 */
import type { Person, SaveState } from "./types";
import { getLocalImage } from "../config";
import { modelsAvailable } from "../config";
import { call, parseJson } from "../llm";
import { generateLocalImage } from "../lib/diffusion";
import { ACT_BY_ID } from "../data/intimacy";
import { actLine, anatomyClause, framePrompt, lockSignature, thirdPerson, type Frame } from "./portrait";
import { isOwnerName, playerBody } from "./you";

const HANDS_ON = /\byou(?:'re)?\s+(?:\w+ly\s+)?(kneel|crouch|take|took|hold|pull|push|fuck|suck|lick|kiss|grab|work|paint|rub|press|pin|slap|put|lift|lie|lay|sit|touch|stroke|bend|spread|wrap|cum|come|finish|reach|tie|spank|use|carry|pick|cup|squeeze|bite|spit|piss|stand|step|wash|soak|massage|feed|choke|lean|climb|straddle|mount|ride|enter|slide|thrust|hand|give)\b/i;

/** The slaves a paragraph is about: who it names, in the order it names them. */
function named(s: SaveState, text: string, among: string[]): string[] {
  const hits = among.map((id) => {
    const p = s.people[id];
    if (!p) return { id, at: -1 };
    const first = p.name.split(" ")[0];
    const m = new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).exec(text);
    return { id, at: m ? m.index : -1 };
  }).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at);
  return hits.map((x) => x.id);
}

/** Without a model: the act, or the last thing that happened, and whoever it names. */
export function guessFrame(s: SaveState, o: { prose: string; people: string[]; act?: string; focus?: string }): Frame {
  const paras = o.prose.split(/\n\n+/).map((x) => x.trim()).filter(Boolean);
  // The latest paragraph with something physical in it is the moment; talk alone isn't a picture.
  const moment = [...paras].reverse().find((x) => HANDS_ON.test(x.replace(/"[^"]*"/g, ""))) ?? paras.at(-1) ?? "";
  const narration = moment.replace(/"[^"]*"/g, "").replace(/\s+/g, " ").trim();
  let who = named(s, narration, o.people);
  if (!who.length && o.focus) who = [o.focus];
  if (!who.length && o.people.length) who = [o.people[0]];
  who = who.slice(0, 2);
  const you = !!o.act || HANDS_ON.test(narration);
  const her = s.people[who[0]];
  const action = o.act && her ? actLine(s, o.act, her) : thirdPerson(narration.split(/(?<=[.!?])\s+/).slice(0, 2).join(" "), s);
  return { people: who, you, action: action.slice(0, 320) };
}

const DIRECTOR = `You turn a passage of an adult game's prose into ONE picture for an image model. Read the passage and pick the single most visual moment in it, usually the last physical thing that happens. Say who is IN that frame and what they're physically doing. The image model only reads appearance and action, so:
- "you" in the passage is THE OWNER, a real person who must be in the picture whenever they're touching, holding, kneeling to or doing something with anyone. Call them "the owner".
- Only the people physically in that moment. Someone in the room who is only watching or talking is left out, unless watching is the point.
- The action in plain third person, present tense, one or two sentences, saying who does what to whom with which body part, and how they're positioned relative to each other ("the owner kneels on the floor holding Irina's foot in both hands and paints her toenails; she sits on the edge of the bed above him"). No feelings, no dialogue, no "you".
- Where every body is: who is sitting, kneeling, lying or standing, on what, and where each one is relative to the other ("she sits back on the couch with her thighs open; he kneels on the floor between her knees, his face at her crotch"). An image model can't work this out for itself, and leaving it out gets two people standing side by side.
- Body parts by whose they are and where they are: "her erect penis, rising from her crotch, in his mouth", never "a cock" on its own. Use the anatomy given for each person exactly; a woman listed with a penis has one, and nobody has parts they aren't listed with.
- A camera line: the shot and angle that shows the action ("low angle from the floor", "close-up on her foot in his hands", "over his shoulder").
- What each person in the frame has on AT THAT MOMENT. Start from the outfit they're listed in and change only what the passage changed: pulled down, pushed aside, unbuttoned, taken off, put on. "boyshorts pulled down to her knees, otherwise naked", "his combat trousers open, cock out, jacket still on". If the passage didn't touch it, repeat the listed outfit.
Output JSON only: {"people":["names exactly as given, and/or \\"the owner\\""],"action":"...","shot":"...","wearing":{"each name, and \\"the owner\\"":"what they have on right now"}}`;

/** With a model: it reads the prose and sets the frame. Falls back to the guess on any failure. */
export async function directFrame(s: SaveState, o: { prose: string; people: string[]; act?: string; reply?: string; focus?: string; signal?: AbortSignal }): Promise<Frame> {
  const guess = guessFrame(s, o);
  if (!modelsAvailable()) return guess;
  const names = o.people.map((id) => s.people[id]).filter(Boolean).map((p) => (p as Person).name);
  const res = await call({
    system: DIRECTOR,
    user: `PEOPLE WHO COULD BE IN IT: ${names.join(", ") || "none named"}, and the owner.\nTHEIR BODIES: ${[...o.people.map((id) => s.people[id]).filter((x): x is Person => !!x).map((p) => `${p.name}: ${p.pronouns === "he/him" ? "a man" : "a woman"}${anatomyClause(p.body, p.pronouns !== "he/him", "natural").replace(/^(she|he) (is|has)/, ", who $2") || ", with breasts and a pussy"}, wearing ${p.clothes && p.clothes !== "no clothing" ? p.clothes : "nothing"}`), `the owner: ${s.player.pronouns === "she/her" ? "a woman" : "a man"}${anatomyClause(playerBody(s), s.player.pronouns === "she/her", "natural").replace(/^(she|he) (is|has)/, ", who $2")}, wearing ${s.player.clothes && s.player.clothes !== "no clothing" ? s.player.clothes : "nothing"}`].join(" | ")}${o.act ? `\nWHAT THE OWNER IS DOING: ${ACT_BY_ID[o.act]?.what ?? o.act} (here "you" is the owner)` : ""}${o.reply ? `\nWHAT THE OWNER SAID OR DID: ${o.reply}` : ""}\nWHERE: ${s.scene.location}\n\nTHE PASSAGE:\n${o.prose.slice(-2500)}`,
    model: s.models.bookkeeper_model, fallback: s.models.fallback_model, json: true, maxTokens: 400, temperature: 0.3, signal: o.signal, tag: "frame",
  });
  const j = res.ok ? parseJson<{ people?: string[]; action?: string; shot?: string; wearing?: Record<string, string> }>(res.text) : null;
  if (!j?.action) return guess;
  const ids: string[] = [];
  let you = false;
  for (const n of j.people ?? []) {
    if (/^(the )?owner$|^you$|^player$/i.test(n.trim()) || isOwnerName(s, n)) { you = true; continue; }
    const id = o.people.find((x) => { const p = s.people[x]; return p && (p.name === n || p.name.split(" ")[0].toLowerCase() === n.split(" ")[0].toLowerCase()); });
    if (id && !ids.includes(id)) ids.push(id);
  }
  if (!ids.length && guess.people.length) ids.push(guess.people[0]);
  // "the owner" means nothing to a sampler either: it's the man or the woman described.
  const ownerWord = s.player.pronouns === "she/her" ? "the woman" : "the man";
  const plain = (x: string) => thirdPerson(x.replace(/\bthe owner\b/gi, ownerWord), s);
  // What the scene did to their clothes, by who it's on.
  const wearing: Record<string, string> = {};
  for (const [n, w] of Object.entries(j.wearing ?? {})) {
    if (typeof w !== "string" || !w.trim()) continue;
    if (/^(the )?owner$|^you$|^player$/i.test(n.trim()) || isOwnerName(s, n)) { wearing.you = plain(w).slice(0, 160); continue; }
    const id = ids.find((x) => { const p = s.people[x]; return p && (p.name === n || p.name.split(" ")[0].toLowerCase() === n.split(" ")[0].toLowerCase()); });
    if (id) wearing[id] = plain(w).slice(0, 160);
  }
  return { people: ids.slice(0, 2), you, action: plain(j.action).slice(0, 400), shot: j.shot ? plain(j.shot).slice(0, 120) : undefined, wearing };
}

/** Paint the frame. Null when there's no local sampler or it failed; the reason goes to onError. */
export async function paintFrame(s: SaveState, o: { prose: string; people: string[]; act?: string; reply?: string; focus?: string; aspect?: "landscape" | "portrait" | "square"; onProgress?: (n: string) => void; onError?: (e: string) => void; signal?: AbortSignal }): Promise<string | null> {
  const ep = getLocalImage();
  if (!ep) return null;
  try {
    const f = await directFrame(s, o);
    for (const id of f.people) { const p = s.people[id]; if (p) lockSignature(p, ep.prompt_style === "tags" ? "tags" : "natural"); }
    const sp = framePrompt(s, f);
    const img = await generateLocalImage({ ...sp, aspect: o.aspect ?? "landscape", onProgress: o.onProgress, signal: o.signal });
    return img.url;
  } catch (e) { o.onError?.((e as Error).message); return null; }
}

/** Whether pictures come on their own after each turn (Settings → "paint every scene turn"). */
export const autoPaint = (): boolean => !!getLocalImage()?.auto_scene;

/** Paint a moment's latest written line, and keep the picture on that line. */
export async function paintMoment(s: SaveState, momentId: string, o: { line?: number; onProgress?: (n: string) => void; onError?: (e: string) => void; signal?: AbortSignal } = {}): Promise<string | null> {
  const m = (s.moments ?? []).find((x) => x.id === momentId);
  if (!m) return null;
  const i = o.line ?? m.log.map((l) => l.role).lastIndexOf("scene");
  const line = m.log[i];
  if (!line || line.role !== "scene") return null;
  const reply = [...m.log.slice(0, i)].reverse().find((l) => l.role === "you")?.text;
  const people = [m.person, ...(m.others ?? [])].filter((x): x is string => !!x && !!s.people[x]);
  const url = await paintFrame(s, { prose: line.text, people, reply, focus: m.person, ...o });
  if (url) line.image = url;
  return url;
}
