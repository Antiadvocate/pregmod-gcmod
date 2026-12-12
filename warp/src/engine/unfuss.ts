/**
 * UNFUSS — three things every woman did in every reply, taken out after the prose is written.
 *
 * Asking the model not to has never worked, so these are cut in code, the way unbutton cuts her
 * summing herself up:
 *
 *   CHECK-INS. The assistant underneath asks clarifying questions, so she did too, every reply: "I
 *   don't want to guess wrong", "am I supposed to…", "is that it?", "are you sure?", "I'm not being
 *   clever". A slave who has been told does it, and one who hasn't makes a guess and gets on with
 *   it. A spoken sentence that is only checking in is cut, unless it's all she said.
 *
 *   HER TICS, EVERY TIME. Her speech dials give her an opener ("See,"), a filler or two ("like") and
 *   a first language, and the model put all of them in every line, so a German woman said "Ach"
 *   and "See, Sir" in every reply until she was a caricature. The opener comes out in about one
 *   reply in four and never two running, a filler at most once a reply, and a word of her own
 *   language at most once a reply and not in two replies running.
 *
 *   THE SAME GESTURE. Hair tucked behind her ear four replies running, hands in her lap, eyes
 *   flicking to the floor, her jaw working. A sentence of narration whose gesture she already made
 *   in her last few replies (or earlier in this one) is cut.
 */
import type { Person } from "./types";
import { dialsOf } from "./speech";
import { rng } from "./rng";

/* ── sentences ───────────────────────────────────────────────────────────────────────────── */

/** Split text into sentences, keeping each one's trailing space. Quotes are not looked inside. */
function sentencesOf(text: string): string[] {
  const out: string[] = [];
  let cur = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    cur += ch;
    const wasIn = inQ;
    if (ch === '"') inQ = !inQ;
    else if (ch === "“") inQ = true;
    else if (ch === "”") inQ = false;
    // Speech that ends a sentence ends it at the closing quote: "…your door." She tucks…
    const closedOnStop = wasIn && !inQ && /[.!?…]/.test(text[i - 1] ?? "") && (text[i + 1] === " " || text[i + 1] === undefined);
    if (closedOnStop) {
      while (i + 1 < text.length && text[i + 1] === " ") { i++; cur += " "; }
      if (i + 1 < text.length && /[a-z,]/.test(text[i + 1])) continue;
      out.push(cur); cur = "";
      continue;
    }
    if (!inQ && /[.!?…]/.test(ch)) {
      // Swallow closing punctuation and quotes, then the space.
      while (i + 1 < text.length && /[.!?…"”')]/.test(text[i + 1])) { i++; cur += text[i]; if (text[i] === '"') inQ = !inQ; if (text[i] === "”") inQ = false; }
      while (i + 1 < text.length && text[i + 1] === " ") { i++; cur += " "; }
      out.push(cur); cur = "";
    }
  }
  if (cur) out.push(cur);
  return out;
}
/** The sentences spoken inside one quote. */
function spoken(q: string): string[] {
  return q.match(/[^.!?…]+(?:[.!?…]+|$)\s*/g) ?? [q];
}
const capital = (t: string) => t.replace(/^(\s*)([a-zà-ÿ])/, (_, a: string, b: string) => a + b.toUpperCase());

/* ── check-ins ───────────────────────────────────────────────────────────────────────────── */

const CHECK_IN: RegExp[] = [
  /^\s*(so,? |okay,? )?is that (it|all)( then)?\?/i,
  /\b(just )?(don'?t|do not) want to (guess|get (it|this|that)|be|do (it|this|that)) wrong\b/i,
  /\bdo i get to know\b/i,
  /\bam i supposed to\b/i,
  /^\s*(are you|you'?re) sure\b[^?]*\?/i,
  /\bi don'?t know if i (get|understand) (it|this|that)\b/i,
  /\bi don'?t know what (you'?d call it|to do about it|you want( from me)?|this is for)\b/i,
  /\bi'?m not (being )?(clever|difficult|smart|cheeky) (at|with) you\b/i,
  /\bi'?m not going to (laugh|judge)\b/i,
  /\b(i'?d|i would) rather know\b/i,
  /^\s*(or )?is it just\b[^?]*\?/i,
  /\bwhat (would|do) you (like|want|need) me to (do|say|be)\b[^?]*\?/i,
  /\bjust (so|to make sure) (i|we) (know|understand|get)\b/i,
  /\bif (that'?s|it'?s) (okay|alright|all right)( with you)?( sir| master)?\??\s*$/i,
  /\b(tell me|let me know) if (i'?m|that'?s) (wrong|not)\b/i,
  /\bdid i (get|understand) (that|it|this) right\b/i,
  /^\s*(right|yes|correct|okay)\?\s*$/i,
];

/** Take her check-in sentences out of what she says. Never empties a quote. */
export function unhedge(prose: string): string {
  const QUOTE = /(["“])([^"”]{1,900})(["”])/g;
  const isCheck = (x: string) => CHECK_IN.some((re) => re.test(x.trim()));
  // Whether anything she says survives: a quote that's nothing but checking in can then go whole.
  const survives = [...prose.matchAll(QUOTE)].some((m) => spoken(m[2]).some((x) => !isCheck(x)));
  if (!survives) return prose;
  const out = prose.replace(QUOTE, (all, open: string, q: string, close: string) => {
    const parts = spoken(q);
    const kept = parts.filter((x) => !isCheck(x));
    if (kept.length === parts.length) return all;
    if (!kept.length) return "\u0000";
    return `${open}${capital(kept.join("").replace(/\s+$/, ""))}${close}`;
  });
  // Where a whole quote went: its "she says" goes with it, and the spaces close up.
  return out
    .replace(/\u0000,?\s*(she|he) (says|adds|whispers|murmurs|mutters)( quietly| softly)?[.,]?/gi, "")
    .replace(/\u0000/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([.,])/g, "$1")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .trim();
}

/* ── her tics ────────────────────────────────────────────────────────────────────────────── */

const NATIVE: Record<string, string[]> = {
  German: ["ach", "ja", "nein", "scheiße", "scheisse", "mein gott", "gott", "na", "also"],
  French: ["bon", "putain", "merde", "mon dieu", "alors", "bah", "oh là là", "zut"],
  Spanish: ["ay", "dios", "bueno", "mierda", "oye", "vale", "madre mía"],
  Portuguese: ["nossa", "caramba", "porra", "meu deus", "tá"],
  Italian: ["allora", "dai", "madonna", "cazzo", "mamma mia", "boh", "ecco"],
  Russian: ["nu", "blin", "bozhe", "davai"],
  Ukrainian: ["nu", "bozhe", "blin"],
  Japanese: ["ano", "eto", "etto", "sumimasen", "mou"],
  Mandarin: ["aiya", "aiyo", "hao"],
  Tagalog: ["ay", "naku", "susmaryosep"],
  Hindi: ["arre", "accha", "haan"],
  Arabic: ["yalla", "wallah", "khalas"],
  Vietnamese: ["trời ơi", "ừ"],
  Amharic: ["ishi", "ere"],
};

const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Hold her opener, her fillers and her first language's interjections to a human rate. `before` is
 * her last reply, so nothing is said two replies running.
 */
export function untic(prose: string, p: Person, seed: string, before = ""): string {
  const d = dialsOf(p);
  const r = rng(`${seed}:untic`);
  const opener = d.opener?.replace(/[,?]$/, "").trim();
  const openerRe = opener ? new RegExp(`^(\\s*)${esc(opener)}[,?]?\\s+`, "i") : null;
  const keepOpener = !!openerRe && r() < 0.25 && !new RegExp(`["“]\\s*${esc(opener!)}\\b`, "i").test(before);
  const native = d.second ? NATIVE[d.second.language] ?? [] : [];
  const nativeRe = native.length ? new RegExp(`\\b(${native.map(esc).join("|")})\\b`, "i") : null;
  const nativeBefore = !!nativeRe && /["“][^"”]*/.test(before) && [...before.matchAll(/["“]([^"”]*)["”]/g)].some((x) => nativeRe.test(x[1]));
  let openerUsed = false, nativeUsed = nativeBefore;
  const fillerSeen = new Map<string, number>();

  return prose.replace(/(["“])([^"”]{1,900})(["”])/g, (all, open: string, q: string, close: string) => {
    let t = q;
    // The opener, at the start of a quote.
    if (openerRe && openerRe.test(t)) {
      if (keepOpener && !openerUsed) openerUsed = true;
      else t = capital(t.replace(openerRe, "$1"));
    }
    // A word of her own language, standing alone or opening a sentence.
    if (nativeRe) {
      const parts = spoken(t);
      const out: string[] = [];
      for (const s of parts) {
        const bare = s.trim().replace(/[.!?…,*_]+$/g, "").replace(/^[*_]+|[*_]+$/g, "").trim();
        const alone = new RegExp(`^(${native.map(esc).join("|")})$`, "i").test(bare);
        const lead = new RegExp(`^(\\s*)[*_]?(${native.map(esc).join("|")})[*_]?,\\s+`, "i");
        if (alone || lead.test(s)) {
          if (!nativeUsed) { nativeUsed = true; out.push(s); continue; }
          if (alone) continue;
          out.push(capital(s.replace(lead, "$1")));
          continue;
        }
        out.push(s);
      }
      if (out.length) t = out.join("").replace(/^\s+/, (m) => m);
    }
    // Fillers: once a reply each, and only where they're set off by commas.
    for (const f of d.fillers) {
      const re = new RegExp(`(,\\s*)${esc(f)},\\s*`, "gi");
      t = t.replace(re, (m: string, comma: string) => {
        const n = (fillerSeen.get(f) ?? 0) + 1;
        fillerSeen.set(f, n);
        return n === 1 ? m : comma.replace(/\s*$/, " ");
      });
    }
    if (!t.trim()) return all;
    return `${open}${t}${close}`;
  });
}

/* ── the same gesture ────────────────────────────────────────────────────────────────────── */

export const GESTURES: [string, RegExp][] = [
  ["hair", /\b(tuck|push|brush|sweep|smooth)\w* (a (loose )?strand of |her |a lock of )?hair|hair (back )?behind (her|one) ear/i],
  ["lip", /\b(chew|bite|bit|worr)\w* (on )?(at )?(her|the inside of her) (lower )?(lip|cheek)/i],
  ["hands", /\bhands? (are |go |stay |still |have gone |lie )*(still )?(folded|clasped|in her lap|together in front)|\bfolds? her hands\b/i],
  ["eyes-down", /\b(eyes|gaze) (go|goes|drop|drops|fall|falls|stay|stays|are|is|went|flick\w*)\b[^.]{0,40}\b(floor|blanket|feet|hands|lap|chin|tile|down)\b|\blooks? (down )?at (the floor|her (feet|hands|lap|knees))/i],
  ["eyes-flick", /\b(eyes|gaze) flick\w*/i],
  ["jaw", /\bjaw (works|worked|tightens|sets|clenches|working)/i],
  ["flinch", /\bflinch\w*/i],
  ["breath", /\b(takes|took|draws|drew|lets out|let out) a (long |deep |slow |shaky |quick |sharp )?breath/i],
  ["nod", /\bnods?\w*,? (once|slowly|quick\w*|too hard|twice)/i],
  ["wipe", /\bwipes? (her )?(palms|hands|cheek|eyes|nose)/i],
  ["swallow", /\bswallows\b/i],
  ["flush", /\b(face|cheeks|ears|neck) (go|goes|went|turn\w*|colou?r\w*) (red|pink|hot)/i],
  ["toes", /\btoes curl/i],
  ["thread", /\bpick\w* at (a|the) (loose )?thread/i],
  ["stops", /\bstops herself\b/i],
];

const gestureKeys = (text: string): Set<string> => new Set(GESTURES.filter(([, re]) => re.test(text)).map(([k]) => k));

/**
 * Cut narration sentences whose gesture is in `prior` (her last few replies) or already made
 * earlier in this one. Sentences with speech in them are left alone. Never empties the prose.
 */
export function unrepeat(prose: string, prior: string[]): string {
  const at = prose.search(/\n\s*OPTIONS\s*:/i);
  const body = at < 0 ? prose : prose.slice(0, at), rest = at < 0 ? "" : prose.slice(at);
  const unquoted = (x: string) => x.replace(/["“][^"”]*["”]/g, " ");
  const before = new Set<string>();
  for (const x of prior) for (const k of gestureKeys(unquoted(x))) before.add(k);
  const here = new Set<string>();
  let changed = false;
  const paras = body.split(/(\n\s*\n)/).map((para) => {
    if (!para.trim() || /^\n\s*\n$/.test(para)) return para;
    return sentencesOf(para).map((sen) => {
      const keys = gestureKeys(unquoted(sen));
      if (!keys.size) return sen;
      const repeated = [...keys].filter((k) => before.has(k) || here.has(k));
      for (const k of keys) here.add(k);
      // Sentences with her speech in them are hers: the gesture stays.
      if (!repeated.length || /["“”]/.test(sen)) return sen;
      changed = true;
      if (sen.trim().split(/\s+/).length <= 16) return "";
      // A long sentence that made a repeated gesture on the way keeps everything but that clause.
      const tail = sen.match(/([.!?…]+)\s*$/)?.[1] ?? ".";
      const clauses = sen.replace(/[.!?…]+\s*$/, "").split(/,\s+(?:and |but |then |while )?/);
      const left = clauses.filter((c) => !GESTURES.some(([k, re]) => repeated.includes(k) && re.test(c)));
      return left.length ? `${capital(left.join(", ").trim())}${tail} ` : "";
    }).join("").replace(/\s+$/, "");
  });
  if (!changed) return prose;
  const text = paras.join("")
    // Two of her quotes left side by side, once the gesture between them went, are one run of talk.
    .replace(/([.!?…])(["”]) (["“])([A-Z])/g, "$1 $4")
    .replace(/(\n\s*\n){2,}/g, "\n\n").replace(/^\s*\n+/, "").trim();
  return text ? text + (rest ? `\n${rest.replace(/^\n/, "")}` : "") : prose;
}
