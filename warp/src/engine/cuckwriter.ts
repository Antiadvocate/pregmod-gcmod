/**
 * THE OTHER MAN, WRITTEN — every word of it comes from the model.
 *
 *   writeChapter  the next chapter: what happens, her in it, him in it, and the choices, each one
 *                 something the owner would actually say or do, in the owner's own voice, tagged
 *                 with a move from the engine's closed table (engine/cuckold.ts MOVES).
 *   readOwn       when you type your own answer instead: which move it amounts to.
 *   writeOutcome  what came of it, with the engine's facts (what the move did to her body, the
 *                 numbers, any money, any ending) kept exactly.
 *
 * Each prompt carries her whole card (voice, body, past, tastes, memories), the owner (body and
 * their own self-description, appended to every call by llm.ts), every answer the owner has given
 * so far (so the choices sound like them), why she agreed, how far it has gone, the man as he was
 * first written, and the story so far. The engine decides the phase and what each choice does;
 * the model never decides an outcome. Without a model the story doesn't start.
 */
import { pickOption } from "./ownwords";
import type { SaveState } from "./types";
import { call, parseJson } from "../llm";
import { modelsAvailable } from "../config";
import { coarsen, REGISTER_TAIL } from "./register";
import { HOUSE_STYLE, personCard } from "./prompts";
import { PLAIN_RULES } from "./style";
import { noteStock, stockLine } from "./turn";
import { hasWomb } from "./pregnancy";
import { hasCock } from "./you";
import {
  type Candidate, type Choice, type CuckState, type Motive, type Move,
  allowed, answer, bullDickWords, herOf, movesNow, offerPrice, pregnantByHim, ready, yourDick,
} from "./cuckold";
import { dickWord } from "./genitals";

export const canWrite = (s: SaveState) => modelsAvailable() && !s.models.lean_mode;

const MOTIVE: Record<Motive, string> = {
  for_you: "She is doing this FOR THE OWNER. She loves them, or near enough, and they asked. Every step costs her something, and the sting is watching her find out she likes what it costs.",
  for_her: "She is doing this FOR HERSELF. She wanted a man like him and the owner gave her leave. She tries to be kind to the owner about it, which is worse than if she weren't.",
  spite: "She is doing this to hurt the owner, because she has resented them for a while now and they went and handed her the knife themselves, so she stays perfectly polite on the surface and enjoys every inch of it underneath.",
};

function howFar(s: SaveState, c: CuckState): string {
  const fall = c.fall < 20 ? "She's barely started with him." : c.fall < 45 ? "She's starting to want him." : c.fall < 70 ? "She goes to him gladly and thinks about him when she's with the owner." : "In her body and her habits she's his.";
  const pull = c.pull > 40 ? "Her heart is still the owner's." : c.pull > 0 ? "She's still more the owner's than his, just." : c.pull > -40 ? "She's more his than the owner's now, and both of them know it." : "She's his. The owner is someone she lives with.";
  const you = c.yielded < 20 ? "The owner arranged this and still thinks of it as arranging." : c.yielded < 50 ? "The owner has started watching, and getting off on it." : c.yielded < 80 ? "The owner has taken the role of the one who waits, watches, and cleans up." : "The owner is all the way in, and knows what they are.";
  const extra = [
    c.nights ? `She has spent ${c.nights} night${c.nights === 1 ? "" : "s"} with him.` : "",
    c.firsts.length ? `He took ${c.firsts.join(" and ")}.` : "",
    c.caged ? "The owner is locked in a chastity cage, and he has the key." : "",
    c.breeding === "yes" ? "The owner has let him try to breed her." : c.breeding === "hers" ? "Whether he breeds her is up to her." : c.breeding === "no" ? "She's on contraceptives by the owner's order." : "",
  ];
  const p = herOf(s);
  if (p && pregnantByHim(s, p)) extra.push(`She is pregnant with his child (${p.womb.weeks} weeks).`);
  return [fall, pull, you, ...extra].filter(Boolean).join(" ");
}

function himBrief(s: SaveState, c: CuckState): string {
  const b = c.bull;
  if (!b) return "";
  const yours = hasCock(s) ? `the owner's is ${dickWord(yourDick(s))}` : "the owner has no cock";
  return `## HIM\nKeep him exactly this man.\n${b.name}, ${b.age}. ${b.who}\nThis is how he is: ${b.manner}\nHe has ${bullDickWords(b)}, and ${yours}.`;
}

function ownerVoice(c: CuckState): string {
  const said = c.log.map((l) => `${l.own ? "(typed it themselves) " : ""}"${l.chose}"`);
  return said.length
    ? `## WHAT THE OWNER HAS SAID AND DONE SO FAR\nThis is their voice. The choices you write must sound like this person, and the ones they typed themselves count most.\n${said.join("\n")}`
    : "";
}

function soFar(c: CuckState, skipLast = false): string {
  const log = skipLast ? c.log.slice(0, -1) : c.log;
  if (!log.length) return "";
  const lines = log.map((l, i) => {
    const full = i >= log.length - 2;
    return full
      ? `### Week ${l.week}, ${l.title}\n${l.scene.slice(0, 2400)}\nTHE OWNER: ${l.chose}\n${l.text.slice(0, 2400)}`
      : `· Week ${l.week}, ${l.title}. The owner said or did this: "${l.chose}". ${l.facts.join(" ")} ${l.text.slice(0, 300).replace(/\n+/g, " ")}…`;
  });
  return `## THE STORY SO FAR\nBuild on it, because people remember. Never repeat a situation, a line or a moment from it.\n${lines.join("\n\n")}`;
}

/** What this chapter is for. Direction, not prose: the model writes all of it. */
function direction(s: SaveState, c: CuckState, must: Move[]): string {
  const p = herOf(s)!;
  switch (c.phase) {
    case "choose": return `This is the first chapter. The owner tells ${p.name} what they want, which is for another man, chosen by the owner, to have her while the owner watches or waits, and for her to tell the owner about it afterwards. Write her hearing it and answering out of who she is. The owner has three men in mind. Invent THREE, each a different kind of man who would want her and would plausibly be in this arcology, and each a real person with a name, an age, a sense of who he is, and a way of talking. Offer each as a "pick" choice with the man filled in, plus a "never" choice.`;
    case "tease": return `He hasn't had her yet, and this is chapter ${c.in_phase + 1} of the stretch before he does, so each chapter goes a step further than the last, through meeting him and being looked at and being touched and being kissed, and then his hands on her with the owner right there, and finally her wanting it, but the sex itself stays just out of reach in the scene and nothing actually happens there yet.${must.some((m) => m.id === "first") ? " This chapter builds to the night he takes her, so the \"first\" choice must be there." : ""}`;
    case "affair": return `He's having her now, on her own nights between chapters, and this is chapter ${c.in_phase + 1} of the affair, so each chapter is a new turn of the screw, picked to fit how far it has gone and whatever hasn't happened yet in the story so far. She might come home from him, or start comparing the two of them, or he might call while he's inside her, or she might say his name in the owner's bed. He might take her in the owner's own bed, or want to breed her, or she might start dressing for him, or quietly stop needing the owner at all, and every chapter finds a situation the story hasn't been through before.`;
    case "offer": return `This is the last chapter, because he wants her for good now, and he offers ¤${offerPrice(s, p).toLocaleString()} for her papers, or else to keep her as his without them. Write the scene where it all gets decided, with her right there in it showing where she stands, and let the choices be the endings, since whatever gets picked is how the whole thing finishes.`;
  }
}

const CHAPTER_SYSTEM = `You write a netorare (NTR, cuckold) story inside Free Cities, an adult text game about owning an arcology where slavery is legal and ordinary. The player is the owner, written as "you". They have chosen to give one of their slave women to another man, a little more every week, and watch her go. This is the owner's own taste and they asked for it.

Write it the way the best NTR stories are written: slowly, specifically and humiliatingly. The sting is in the small things: the comparisons, her eyes going to him and not coming back, what she says and what she stops saying, and the owner noticing every one of them. He's confident and he enjoys it. She still speaks to the owner the way THE POWER BETWEEN YOU on her card says. Unless that gives her latitude, the humiliation comes through what she does, what she tells and what she stops saying, said by title and as a slave ("He's bigger than you, Master. I'm sorry."), and never through her dropping her place. She changes a little each chapter, in her own way and out of her own personality, through her voice, her past, her body, what she's into and her memories. Nothing she says could be said by a different woman. When there's sex, write it explicitly in plain crude words.

You write the chapter and the owner's choices. THE CHOICES ARE THE OWNER SPEAKING OR ACTING. Each label is the actual thing the owner says out loud or does, in the owner's own voice and character, the way this particular person would say it, going by their self-description, their body and how they've answered so far. It isn't menu text, it isn't generic, and it isn't something any owner would say. Each one is 4 to 25 words long. Each choice is tagged with one move from MOVES THAT CAN BE OFFERED, and the move is what will happen, so the words must match it. Offer three to five choices, with every move under MUST BE OFFERED among them, and make the rest whichever moves fit the scene best. Moves can repeat with different words.

Write in the second person and the present tense, in four to seven paragraphs. Stop at the moment of choice, and never decide what the owner does or feels at the end. Never invent another named person apart from the men in a "pick". Continue THE STORY SO FAR.

${HOUSE_STYLE}

Output ONE strict JSON object and nothing else:
{"title":"2-6 words","scene":"the chapter","choices":[{"label":"what the owner says or does","move":"move id","man":{"name":"First Last","age":30,"who":"who he is, one sentence","manner":"how he looks, moves and talks, one or two sentences"}}]}
(Only "pick" choices have a "man".)`;

function context(s: SaveState, query: string): string[] {
  const c = s.cuckold!;
  const p = herOf(s)!;
  return [
    `## HER\n${personCard(s, p, query)}`,
    himBrief(s, c),
    `## WHY SHE'S DOING IT\n${MOTIVE[c.motive]}`,
    `## HOW FAR IT HAS GONE\n${howFar(s, c)}`,
  ].filter(Boolean);
}

function movesList(may: Move[], must: Move[]): string {
  return `## MOVES THAT CAN BE OFFERED\nEach line is a move's id and what it does.\n${may.map((m) => `· ${m.id}: ${m.does}`).join("\n")}\n## MUST BE OFFERED\n${must.map((m) => m.id).join(", ") || "nothing in particular"}`;
}

/** Write the chapter waiting. Mutates `s.cuckold.chapter` on success. */
export async function writeChapter(s: SaveState, signal?: AbortSignal): Promise<{ ok: boolean; error?: string }> {
  const c = s.cuckold;
  if (!c || !ready(s)) return { ok: false };
  if (c.chapter) return { ok: true };
  if (!canWrite(s)) return { ok: false, error: "needs a model set up in Settings" };
  const { may, must } = movesNow(s);
  let note = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await call({ narration: true, tag: "cuckold",
      system: CHAPTER_SYSTEM,
      user: [
        ...context(s, c.bull ? `${c.bull.short} the owner` : "another man"),
        ownerVoice(c),
        soFar(c),
        `## THIS CHAPTER\n${direction(s, c, must)}`,
        movesList(may, must),
        note,
        stockLine(s),
        PLAIN_RULES,
        REGISTER_TAIL,
      ].filter(Boolean).join("\n\n"),
      model: s.models.narrator_model,
      fallback: s.models.fallback_model,
      urgent: true,
      json: true,
      maxTokens: 3200,
      temperature: 0.95,
      signal,
    });
    if (!res.ok) return { ok: false, error: res.error ?? "the model didn't answer" };
    const out = parseJson<{ title?: string; scene?: string; choices?: { label?: string; move?: string; man?: Partial<Candidate> }[] }>(res.text);
    const scene = out?.scene ? coarsen(String(out.scene)).trim() : "";
    const choices: Choice[] = (out?.choices ?? [])
      .filter((x) => x?.label && x.move)
      .map((x) => ({ label: coarsen(String(x.label)).trim().slice(0, 240), move: String(x.move), man: x.man?.name ? { name: String(x.man.name), age: Number(x.man.age) || 30, who: String(x.man.who ?? ""), manner: String(x.man.manner ?? "") } : undefined }))
      .filter((x) => allowed(s, x))
      .slice(0, 6);
    const missing = must.filter((m) => !choices.some((x) => x.move === m.id));
    const enough = scene.length >= 300 && choices.length >= 2 && (c.phase !== "choose" || choices.filter((x) => x.move === "pick").length >= 2);
    if (enough && (!missing.length || attempt === 1)) {
      // The story may have moved while the model was writing.
      if (s.cuckold !== c || c.ended || c.chapter || !ready(s)) return { ok: false };
      c.chapter = { title: String(out?.title ?? "").slice(0, 60) || `Week ${s.arcology.week}`, scene: scene.slice(0, 9000), choices, model: res.model, week: s.arcology.week };
      noteStock(s, scene);
      return { ok: true };
    }
    if (signal?.aborted) return { ok: false };
    note = `## LAST TIME YOU GOT THIS WRONG\n${!enough ? "The chapter or its choices came back too short or with moves that aren't allowed. Write the whole chapter and at least three allowed choices." : `You left out these moves, which must be offered: ${missing.map((m) => m.id).join(", ")}.`}`;
  }
  return { ok: false, error: "the model's chapter didn't hold together" };
}

/** Answer the chapter in your own words. Which move they amount to is read by engine/ownwords,
 *  and always comes out as one of the moves allowed now: what you typed is what's played out. */
export async function answerOwn(s: SaveState, typed: string, signal?: AbortSignal): Promise<{ ok: boolean; error?: string }> {
  const c = s.cuckold;
  const ch = c?.chapter;
  const text = typed.trim().slice(0, 600);
  if (!c || !ch || !text) return { ok: false };
  if (!canWrite(s)) return { ok: false, error: "needs a model set up in Settings" };
  // The men on offer are choices of their own; every other allowed move is one choice.
  const men = ch.choices.filter((x) => x.move === "pick" && x.man);
  const moves = movesNow(s).may.filter((m) => m.id !== "pick");
  const opts = [
    ...men.map((x, i) => ({ id: `man:${i}`, label: `choose ${x.man!.name}`, note: x.man!.who })),
    ...moves.map((m) => ({ id: m.id, label: m.does })),
  ];
  const r = await pickOption(s, ch.scene, opts, text, signal);
  if (r.stopped) return { ok: false, error: "stopped" };
  if (s.cuckold !== c || c.chapter !== ch) return { ok: false };
  const man = r.option.id.startsWith("man:") ? men[Number(r.option.id.slice(4))]?.man : undefined;
  const choice: Choice = { label: text, move: man ? "pick" : r.option.id, man, own: true };
  return answer(s, choice) ? { ok: true } : { ok: false, error: "that can't happen right now" };
}

const OUTCOME_SYSTEM = `You write what happens next in a netorare (NTR, cuckold) story inside Free Cities, an adult text game about owning an arcology. The owner ("you") answered the chapter. WHAT THE GAME DECIDED is true and final. Keep every fact in it, including who did what, what happened to her body, any money, any pregnancy and how it ends, and add nothing that contradicts it. If the owner typed their answer in their own words, play out exactly what they said and did, in their words, and the facts are what came of it.

Carry on straight from the chapter, in the same room, with the same people, the same voices and the same man. Her lines come out of her card, why she's doing it and how far it has gone, and nobody else could say them. Write two to five paragraphs in the second person and the present tense, explicitly and in plain crude words when there's sex. If the story ends here, land it properly. Don't end on a question to the owner.

${HOUSE_STYLE}`;

/** Write what came of the last answer. Returns the text, or "" if it couldn't be written. */
export async function writeOutcome(s: SaveState, signal?: AbortSignal): Promise<{ ok: boolean; error?: string }> {
  const c = s.cuckold;
  const last = c?.log.at(-1);
  const p = herOf(s);
  if (!c || !last || !p || last.text) return { ok: !!last?.text };
  if (!canWrite(s)) return { ok: false, error: "needs a model set up in Settings" };
  const res = await call({ narration: true, tag: "cuckold",
    system: OUTCOME_SYSTEM,
    user: [
      ...context(s, `${c.bull?.short ?? ""} ${last.chose}`),
      soFar(c, true),
      `## THE CHAPTER: ${last.title}\n${last.scene}`,
      `## THE OWNER ${last.own ? "(in their own words)" : ""}\n${last.chose}`,
      `## WHAT THE GAME DECIDED\n${last.facts.join("\n") || "Nothing beyond what the owner said and did."}${c.ended ? `\nTHE STORY ENDS HERE: ${c.ended.ending.replace("_", " ")}.` : ""}${hasWomb(p) && pregnantByHim(s, p) && !last.facts.some((f) => /pregnan|conceiv/.test(f)) ? "\n(She is carrying his child.)" : ""}`,
      stockLine(s),
      PLAIN_RULES,
      REGISTER_TAIL,
    ].filter(Boolean).join("\n\n"),
    model: s.models.narrator_model,
    fallback: s.models.fallback_model,
      urgent: true,
    maxTokens: 2000,
    temperature: 0.9,
    signal,
  });
  if (!res.ok) return { ok: false, error: res.error ?? "the model didn't answer" };
  const text = coarsen(res.text).trim();
  if (text.length < 120) return { ok: false, error: "the model's answer came back empty" };
  if (s.cuckold?.log.at(-1) !== last) return { ok: false };
  last.text = text.slice(0, 9000);
  noteStock(s, text);
  return { ok: true };
}
