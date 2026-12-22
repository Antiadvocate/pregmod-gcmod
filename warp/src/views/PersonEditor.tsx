import { modelsAvailable } from "../config";
import { compareReplies, changedLines, editablePerson, previewEdit } from "../engine/editorPreview";
/**
 * THE FULL EDITOR — every field on a slave, for the Cheats screen.
 *
 * It walks the person record itself rather than listing fields by hand, so anything the engine
 * adds later shows up here without anyone remembering to wire it. Fields with a fixed set of values
 * get a dropdown; nullable organs get a "none" button; lists can be added to and trimmed; and the
 * raw JSON of the whole record (and her memory) is there for anything the form can't express.
 *
 * Text is edited in boxes that grow to fit it, with the label above, because a one-line input
 * beside a fixed label showed two words of a trait on a phone. Lists of text are one item a line,
 * since traits have commas in them. "What the model sees" shows her card exactly as a scene gets it,
 * so you can check an edit landed and find what's arguing with it.
 */
import { LOCKABLE, markSet, releaseSet, setByYou } from "../engine/locks";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Person, PersonMemory } from "../engine/types";
import { useGame } from "../lib/game";
import { Button, Card } from "../lib/ui";
import { ASSIGNMENTS } from "../data/assignments";
import { FETISHES, QUIRKS, FLAWS } from "../data/intimacy";
import { NATIONS } from "../data/people";
import { refresh } from "../engine/obedience";
import { setSpeech, registerOf } from "../engine/voice";
import { OWN_SLOTS } from "../engine/likeness";
import { syncAgeFacts } from "../engine/generate";

type Path = (string | number)[];

/** Keyed by the path with array indices replaced by "*". */
const ENUMS: Record<string, readonly (string | number)[]> = {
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
const SKIP = new Set(["id", "portrait_url", "visual_signature", "bond.read", "persona.set_by_you",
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

function CompareReplies({ before, after, query, model }: {
  before: string; after: string; query: string; model: string;
}) {
  const [replies, setReplies] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    setReplies([]);
    setError("");
    setBusy(false);
    return () => { active.current?.abort(); active.current = null; };
  }, [before, after, model, query]);

  async function listen() {
    if (active.current) return;
    const request = new AbortController();
    active.current = request;
    setBusy(true);
    setError("");
    setReplies([]);
    try {
      const pair = await compareReplies(model, query, before, after, request.signal);
      if (!request.signal.aborted) setReplies(pair);
    } catch (e) {
      if (!request.signal.aborted) setError((e as Error).message);
    } finally {
      if (active.current === request) { active.current = null; setBusy(false); }
    }
  }

  if (!modelsAvailable() || before === after || !query.trim()) return null;
  return <div className="space-y-2">
    <div className="dim">Optional test with {model}. Two requests may cost credits. Uses the same line and no scene history. Nothing enters the save.</div>
    {busy ? <button className="chip" onClick={() => active.current?.abort()}>Cancel comparison</button>
      : <button className="chip" onClick={listen}>Compare replies</button>}
    {error && <div role="alert" className="bad">{error}</div>}
    {replies.length === 2 && <div className="grid gap-3 sm:grid-cols-2" aria-live="polite">
      {replies.map((line,i) => <div key={i} className="min-w-0 whitespace-pre-wrap break-words">
        <strong className="block">{i ? "Now" : "Before"}</strong>{line}
      </div>)}
    </div>}
  </div>;
}

export default function PersonEditor({ target }: { target: Person }) {
  // Never let a pending draft or comparison follow a selection change.
  return <EditPerson key={target.id} person={target} />;
}

function EditPerson({ person }: { person: Person }) {
  const { save, mutate, rev } = useGame();
  const id = person.id;
  const target = useMemo(() => editablePerson(person), [person, rev]);
  const [baseline, setBaseline] = useState(() => ({ person: target, memory: structuredClone(save.memory[id]) }));
  const [query, setQuery] = useState("");
  const [last, setLast] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState("");
  const [raw, setRaw] = useState<string | null>(null);
  const [rawMem, setRawMem] = useState<string | null>(null);
  const [card, setCard] = useState(false);
  const [err, setErr] = useState("");
  const compare = (p: Person, memory: PersonMemory | undefined) => previewEdit(save, p, memory, query);
  const before = useMemo(() => compare(baseline.person, baseline.memory), [baseline, query, rev]);
  const after = useMemo(() => compare(target, save.memory[id]), [target, query, rev]);
  const labels = Object.keys(after.scores) as (keyof typeof after.scores)[];
  const changed = labels.filter(k => before.scores[k] !== after.scores[k]);
  const chatChanged = before.conversation !== after.conversation;
  const narratorChanged = before.narrator !== after.narrator;
  const fields = [changed.length && "behavior", chatChanged && "conversation", narratorChanged && "narration"].filter(Boolean).join(", ");

  function apply(next: Person, label: string, memory = save.memory[id]) {
    try {
      refresh(next, memory);
      // Validate the pending state against the real readers before committing.
      compare(next, memory);
      mutate(s => {
        s.people[id] = next;
        if (memory) s.memory[id] = memory;
      });
      setLast(label);
      setErr("");
      setRaw(null);
      setRawMem(null);
    } catch (e) {
      setErr("Could not apply this edit. " + (e as Error).message);
    }
  }

  function write(path: Path, value: unknown) {
    const p = editablePerson(save.people[id]);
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
    apply(p, path.join("."));
  }

  const needle = filter.trim().toLowerCase();
  const matches = (path: Path) => {
    if (!needle) return true;
    const key = keyOf(path).toLowerCase();
    if (key.includes(needle)) return true;
    // Trust and devotion are computed. A search should find the editable inputs.
    return ["trust", "devotion"].some(term => term.includes(needle)) &&
      ["bond.bond", "bond.fear", "bond.resentment", "bond.hope", "psyche.relaxation"].includes(key);
  };

  return (
    <Card>
      <div className="flex flex-wrap gap-2 items-center mb-3">
        <input className="flex-1 min-w-[180px]" placeholder="find a field (e.g. dick, fetish, devotion, feet)…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <Button size="sm" kind="ghost" onClick={() => { setRawMem(null); setRaw(raw === null ? JSON.stringify(target, null, 2) : null); setErr(""); }}>{raw === null ? "raw JSON" : "close JSON"}</Button>
        <Button size="sm" kind="ghost" onClick={() => { setRaw(null); setRawMem(rawMem === null ? JSON.stringify(save.memory[id] ?? {}, null, 2) : null); setErr(""); }}>{rawMem === null ? "memory JSON" : "close memory"}</Button>
        <Button size="sm" kind="ghost" onClick={() => setCard(!card)}>{card ? "close card" : "what the model sees"}</Button>
      </div>
      <div ref={panel} className="rounded-lg p-3 mb-3 text-[13px] space-y-2" style={{ background: "var(--ink-2)", scrollMarginTop: "6rem" }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong>What changed for {target.name}?</strong>
          <button className="chip" onClick={() => {
            setBaseline({ person: target, memory: structuredClone(save.memory[id]) });
            setLast("");
          }}>Compare from here</button>
        </div>
        <div className="dim">Compare with when you opened this character or last reset the comparison. Scores run from 0 to 100. These previews run locally.</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {labels.map(k => {
            const old = Math.round(before.scores[k] * 1000) / 10, now = Math.round(after.scores[k] * 1000) / 10;
            return <div key={k} className="min-w-0">
              <div className="dim">{k}</div>
              <div className="tabular-nums">{old === now ? now : <><span className="dim">{old} → </span><strong>{now}</strong></>}</div>
            </div>;
          })}
        </div>
        {before.social !== after.social && <div className="dim"><b>Before</b> {before.social}</div>}
        <div><b>Now</b> {after.social}</div>
        {setByYou(target, "speech_pattern") && <div className="dim">Your written speech style takes priority. Compatible custom dials still apply.</div>}
        <input aria-label="Preview a conversation topic" className="w-full" value={query} onChange={e => setQuery(e.target.value)} placeholder="Try a topic or a line of dialogue…" />
        <CompareReplies model={save.models.narrator_model} query={query} before={before.conversation} after={after.conversation} />
        {before.topics !== after.topics && <div className="dim"><b>Earlier topics</b> {before.topics || "None"}</div>}
        <div><b>Potential topics</b> {after.topics || "None"}</div>
        {last && !fields && <p>No visible difference for this topic. Some fields only affect specific situations, future turns or simulation rules.</p>}
        {(["conversation", "narrator"] as const).map(k => before[k] !== after[k] ? (
          <details key={k}>
            <summary className="cursor-pointer font-medium">Changed {k} lines</summary>
            <div className="max-h-64 overflow-auto space-y-1">
              <b>Before</b>
              <div className="whitespace-pre-wrap break-words dim">{changedLines(before[k], after[k]) || "No removed lines"}</div>
              <b>Now</b>
              <div className="whitespace-pre-wrap break-words">{changedLines(after[k], before[k]) || "No added lines"}</div>
            </div>
          </details>
        ) : null)}
        {card && <>
          <div className="dim">Conversation card and current facts without prior dialogue</div>
          <pre className="whitespace-pre-wrap break-words font-mono text-xs max-h-80 overflow-y-auto">{after.conversation}</pre>
          <details><summary>Full narrator card</summary><pre className="whitespace-pre-wrap break-words text-xs">{after.narrator}</pre></details>
        </>}
      </div>
      {(target.persona.set_by_you ?? []).length || target.persona.speech_own ? (
        <div className="mb-3">
          <div className="text-[13px] dim mb-1">Your overrides. Tap one to let it grow again.</div>
          <div className="flex flex-wrap gap-1.5">
            {[...new Set([...(target.persona.set_by_you ?? []), ...(target.persona.speech_own ? ["speech_pattern"] : [])])].map((k) => (
              <button key={k} className="chip" disabled={raw !== null || rawMem !== null} onClick={() => { const next = editablePerson(person); releaseSet(next, k); apply(next, "Released " + k); }}>{LOCKABLE[k] ?? k} ×</button>
            ))}
          </div>
        </div>
      ) : null}
      {err ? <div className="text-[13px] bad mb-2">{err}</div> : null}

      {raw !== null ? (
        <div className="mb-4">
          <textarea className="w-full font-mono text-[12px]" rows={18} value={raw} onChange={(e) => setRaw(e.target.value)} />
          <Button size="sm" className="mt-1" onClick={() => {
            try {
              const next = JSON.parse(raw) as Person;
              next.id = id;
              const old = target.persona, incoming = next.persona;
              const changes = (Object.keys(LOCKABLE) as (keyof Person["persona"])[]).filter(k => JSON.stringify(old[k]) !== JSON.stringify(incoming[k]));
              if (changes.includes("speech_pattern")) incoming.speech_own = true;
              for (const k of changes) markSet(next, k);
              syncAgeFacts(next);
              apply(next, "Character JSON");
            } catch (e) { setErr("Invalid character. " + (e as Error).message); }
          }}>apply JSON</Button>
        </div>
      ) : null}
      {rawMem !== null ? (
        <div className="mb-4">
          <textarea className="w-full font-mono text-[12px]" rows={12} value={rawMem} onChange={(e) => setRawMem(e.target.value)} />
          <Button size="sm" className="mt-1" onClick={() => {
            try {
              const next = JSON.parse(rawMem) as PersonMemory;
              if (![next.episodic, next.beliefs, next.facts, next.gist].every(Array.isArray)) throw new Error("Expected episodic, beliefs, facts and gist lists.");
              apply(editablePerson(person), "Memory", next);
            } catch (e) { setErr("Invalid memory. " + (e as Error).message); }
          }}>apply memory</Button>
        </div>
      ) : null}

      {raw === null && rawMem === null && <>
        {last && <div role="status" className="sticky top-0 z-10 p-2 rounded-lg text-xs" style={{ background: "var(--ink-2)" }}>
          <button className="chip mr-2" onClick={() => panel.current?.scrollIntoView()}>Compare ↑</button>
          <span className="break-all">{last} applied. </span>{fields ? "Changed since baseline — " + fields : "No preview difference for this topic."}
        </div>}
        <Node value={target} path={[]} write={write} matches={matches} open={!!needle} />
      </>}
    </Card>
  );
}

function Node({ value, path, write, matches, open }: {
  value: unknown; path: Path; write: (p: Path, v: unknown) => void; matches: (p: Path) => boolean; open: boolean;
}) {
  const key = keyOf(path);
  const name = String(path[path.length - 1] ?? "");

  // Objects and arrays: a collapsible group.
  if (value && typeof value === "object") {
    const children = entriesOf(value, path);
    const anyMatch = open ? deepMatch(value, path, matches) : true;
    if (!anyMatch) return null;
    const body = (
      <div className={path.length ? "pl-3 border-l ml-1" : ""} style={{ borderColor: "rgba(255,255,255,0.08)" }}>
        {Array.isArray(value) && (value.length > 0 || typeof TEMPLATES[key]?.() !== "object") && value.every((v) => typeof v === "string") ? (
          <Leaf label={name} path={path} value={value.join("\n")} kind="list" write={write} />
        ) : children.map(([k, v]) => (
          <div key={String(k)} className="flex items-start gap-1">
            <div className="flex-1 min-w-0"><Node value={v} path={[...path, k]} write={write} matches={matches} open={open} /></div>
            {Array.isArray(value) ? <button className="chip bad mt-1" onClick={() => write(path, value.filter((_, i) => i !== k))}>×</button> : null}
          </div>
        ))}
        {Array.isArray(value) && TEMPLATES[key] ? (
          <button className="chip mt-1" onClick={() => write(path, [...value, TEMPLATES[key]()])}>+ add</button>
        ) : null}
      </div>
    );
    if (!path.length) return body;
    return (
      <details open={open || path.length === 1 && ["body", "persona"].includes(name)} className="my-1">
        <summary className="cursor-pointer text-[13px] font-medium dim">
          {name}
          {OPTIONAL[key] ? <button className="chip bad ml-2" onClick={(e) => { e.preventDefault(); write(path, undefined); }}>remove</button> : null}
        </summary>
        {body}
      </details>
    );
  }

  if (!matches(path) && !(value === null && NULLABLE[key] !== undefined && matches(path))) return null;
  if (value === null || value === undefined) {
    return (
      <div className="flex items-center gap-2 py-0.5">
        <span className="text-[13px] w-40 shrink-0 dim">{name}</span>
        <span className="text-[13px] dim">none</span>
        {NULLABLE[key] !== undefined || ENUMS[key] || OPTIONAL[key] ? (
          <button className="chip" onClick={() => write(path, OPTIONAL[key] ? OPTIONAL[key]() : NULLABLE[key] ?? ENUMS[key][0])}>add</button>
        ) : null}
      </div>
    );
  }
  const leaf = <Leaf label={name} path={path} value={value} kind={typeof value === "boolean" ? "bool" : typeof value === "number" ? "number" : "text"} write={write} />;
  return OPTIONAL[key] ? <div className="flex gap-1 items-center">
    <div className="flex-1 min-w-0">{leaf}</div>
    <button className="chip bad" onClick={() => write(path, undefined)}>remove</button>
  </div> : leaf;
}

function deepMatch(value: unknown, path: Path, matches: (p: Path) => boolean): boolean {
  if (matches(path)) return true;
  if (value && typeof value === "object") {
    const entries = entriesOf(value, path);
    return entries.some(([k, v]) => deepMatch(v, [...path, k], matches));
  }
  return false;
}

function Leaf({ label, path, value, kind, write }: {
  label: string; path: Path; value: unknown; kind: "bool" | "number" | "text" | "list"; write: (p: Path, v: unknown) => void;
}) {
  const key = keyOf(path);
  const options = ENUMS[key];
  const nullable = NULLABLE[key] !== undefined;
  const unit = UNIT.has(key) || key.startsWith("persona.temperament.");
  const [draft, setDraft] = useState<string | null>(null);
  const shown = useMemo(() => (draft ?? String(value)), [draft, value]);

  const save = (text: string) => {
    if (kind === "number") { const n = Number(text); if (text.trim() && Number.isFinite(n)) write(path, unit ? Math.min(1, Math.max(0, n)) : n); }
    else if (kind === "list") write(path, text.split("\n").map((x) => x.trim()).filter(Boolean));
    else write(path, text);
  };

  // Words get a box as wide as the card that grows with them, the label above.
  if ((kind === "text" || kind === "list") && !options) {
    return (
      <div className="py-1">
        <div className="text-[13px] dim break-all" title={key}>{label}{kind === "list" ? " · one per line" : ""}</div>
        <AutoText value={shown} onChange={setDraft} onBlur={() => { if (draft !== null) { save(draft); setDraft(null); } }} />
      </div>
    );
  }

  let input;
  if (kind === "bool") {
    input = <input type="checkbox" className="!w-auto" checked={!!value} onChange={(e) => write(path, e.target.checked)} />;
  } else if (options) {
    input = (
      <select value={String(value)} onChange={(e) => write(path, typeof options[0] === "number" ? Number(e.target.value) : e.target.value)}>
        {!options.map(String).includes(String(value)) ? <option value={String(value)}>{String(value)}</option> : null}
        {options.map((o) => <option key={String(o)} value={String(o)}>{String(o)}</option>)}
      </select>
    );
  } else {
    input = (
      <input
        type="number"
        inputMode="decimal"
        step="any"
        value={shown}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => { if (draft !== null) { save(draft); setDraft(null); } }}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
      />
    );
  }
  return (
    <div className="flex items-center gap-2 py-0.5">
      <span className="text-[13px] w-28 sm:w-40 shrink-0 truncate" title={key}>{label}</span>
      <div className="flex-1 min-w-0">{input}
        {unit && <input aria-label={key} type="range" className="block w-full" min={0} max={1} step={0.01} value={Number(value)} onChange={e => write(path, Number(e.target.value))} />}
      </div>
      {nullable ? <button className="chip" onClick={() => write(path, null)}>none</button> : null}
    </div>
  );
}

/** A text box that's as tall as what's in it. */
function AutoText({ value, onChange, onBlur }: { value: string; onChange: (v: string) => void; onBlur: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return <textarea ref={ref} rows={1} className="resize-none leading-snug overflow-hidden" value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />;
}
