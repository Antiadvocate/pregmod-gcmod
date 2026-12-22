import { socialRead, disposition } from "../engine/dialogue";
import { conversationCard, currentCast } from "../engine/prompts";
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
import { LOCKABLE, markSet, releaseSet } from "../engine/locks";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Person, SaveState } from "../engine/types";
import { useGame } from "../lib/game";
import { Button, Card } from "../lib/ui";
import { ASSIGNMENTS } from "../data/assignments";
import { FETISHES, QUIRKS, FLAWS } from "../data/intimacy";
import { NATIONS } from "../data/people";
import { refresh } from "../engine/obedience";
import { setSpeech } from "../engine/voice";
import { feetOf } from "../engine/genitals";
import { romanceOf } from "../engine/romance";
import { personCard } from "../engine/prompts";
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
  "persona.quirk": () => ({ id: "romantic", known: true }),
  "persona.flaw": () => ({ id: "hates anal", known: true, worn: 0 }),
  "persona.paraphilia": () => "cum addict",
};

/** Things that are not hers to edit here, or that break the save if touched. */
const SKIP = new Set(["id", "portrait_url", "visual_signature"]);

const keyOf = (path: Path) => path.map((p) => (typeof p === "number" ? "*" : p)).join(".");

function getAt(obj: unknown, path: Path): unknown {
  let o = obj as Record<string | number, unknown>;
  for (const k of path) { if (o == null) return undefined; o = o[k] as Record<string | number, unknown>; }
  return o;
}
function setAt(obj: unknown, path: Path, value: unknown): void {
  let o = obj as Record<string | number, unknown>;
  for (const k of path.slice(0, -1)) {
    if (o[k] == null) o[k] = typeof path[path.indexOf(k) + 1] === "number" ? [] : {};
    o = o[k] as Record<string | number, unknown>;
  }
  o[path[path.length - 1]] = value;
}

export default function PersonEditor({ target }: { target: Person }) {
  const { save, mutate } = useGame();
  const [filter, setFilter] = useState("");
  const [raw, setRaw] = useState<string | null>(null);
  const [rawMem, setRawMem] = useState<string | null>(null);
  const [card, setCard] = useState(false);
  const [err, setErr] = useState("");
  const id = target.id;
  // Old saves: make sure the records the editor walks exist.
  feetOf(target);
  romanceOf(target);
  // Optional parts she may not have yet, listed so they can be added.
  for (const k of ["quirk", "flaw", "paraphilia"] as const) if (!(k in target.persona)) (target.persona as unknown as Record<string, unknown>)[k] = undefined;

  const write = (path: Path, value: unknown) => mutate((s: SaveState) => {
    const p = s.people[id];
    if (path.join(".") === "persona.speech_pattern") setSpeech(p, String(value ?? ""));
    else setAt(p, path, value);
    // Whatever part of her personality you set stays as you set it (engine/locks).
    if (path[0] === "persona" && typeof path[1] === "string") markSet(p, path[1]);
    // Her age changed here has to change in the body line too, or the card carries both.
    if (path.join(".") === "age") syncAgeFacts(p);
    refresh(p, s.memory[p.id]);
  });

  const needle = filter.trim().toLowerCase();
  const matches = (path: Path) => !needle || keyOf(path).toLowerCase().includes(needle);

  return (
    <Card>
      <div className="flex flex-wrap gap-2 items-center mb-3">
        <input className="flex-1 min-w-[180px]" placeholder="find a field (e.g. dick, fetish, devotion, feet)…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <Button size="sm" kind="ghost" onClick={() => { setRaw(raw === null ? JSON.stringify(target, null, 2) : null); setErr(""); }}>{raw === null ? "raw JSON" : "close JSON"}</Button>
        <Button size="sm" kind="ghost" onClick={() => { setRawMem(rawMem === null ? JSON.stringify(save.memory[id] ?? {}, null, 2) : null); setErr(""); }}>{rawMem === null ? "memory JSON" : "close memory"}</Button>
        <Button size="sm" kind="ghost" onClick={() => setCard(!card)}>{card ? "close card" : "what the model sees"}</Button>
      </div>
      <label className="block text-sm mb-3">
        Gregariousness {Math.round((target.persona.gregariousness ?? .5) * 100)}%
        <input type="range" min={0} max={1} step={0.01} className="block w-full"
          value={target.persona.gregariousness ?? .5}
          onChange={e => write(["persona", "gregariousness"], Number(e.target.value))} />
        {socialRead(target)} Initiative {Math.round(disposition(target).initiative * 100)}/100.
      </label>
      {card ? (
        <div className="mb-4">
          <div className="text-[13px] dim mb-1">Conversation preview without a topic or prior dialogue</div>
          <pre className="whitespace-pre-wrap break-words font-mono text-[12px] leading-snug p-2 rounded-lg max-h-[60vh] overflow-y-auto" style={{ background: "var(--ink-2)" }}>{conversationCard(save, target) + "\n\n" + currentCast(save, [target])}</pre>
          <details><summary>Full narrator card</summary><pre className="whitespace-pre-wrap break-words text-xs">{personCard(save, target)}</pre></details>
        </div>
      ) : null}
      {(target.persona.set_by_you ?? []).length || target.persona.speech_own ? (
        <div className="mb-3">
          <div className="text-[13px] dim mb-1">Set by you, so nothing in the game changes them. Tap one to let it grow again.</div>
          <div className="flex flex-wrap gap-1.5">
            {[...new Set([...(target.persona.set_by_you ?? []), ...(target.persona.speech_own ? ["speech_pattern"] : [])])].map((k) => (
              <button key={k} className="chip" onClick={() => mutate((s) => releaseSet(s.people[id], k))}>{LOCKABLE[k] ?? k} ×</button>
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
              mutate((s) => {
                const was = JSON.stringify(s.people[id].persona);
                const old = JSON.parse(was) as Record<string, unknown>;
                s.people[id] = { ...next, id };
                for (const k of Object.keys(LOCKABLE)) if (JSON.stringify(old[k]) !== JSON.stringify((next.persona as unknown as Record<string, unknown>)[k])) markSet(s.people[id], k);
                syncAgeFacts(s.people[id]); refresh(s.people[id], s.memory[id]);
              });
              setErr(""); setRaw(null);
            } catch (e) { setErr(`Not valid JSON: ${(e as Error).message}`); }
          }}>apply JSON</Button>
        </div>
      ) : null}
      {rawMem !== null ? (
        <div className="mb-4">
          <textarea className="w-full font-mono text-[12px]" rows={12} value={rawMem} onChange={(e) => setRawMem(e.target.value)} />
          <Button size="sm" className="mt-1" onClick={() => {
            try { const next = JSON.parse(rawMem); mutate((s) => { s.memory[id] = next; }); setErr(""); setRawMem(null); }
            catch (e) { setErr(`Not valid JSON: ${(e as Error).message}`); }
          }}>apply memory</Button>
        </div>
      ) : null}

      <Node value={target} path={[]} write={write} matches={matches} open={!!needle} />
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
    const entries: [string | number, unknown][] = Array.isArray(value) ? value.map((v, i) => [i, v]) : Object.entries(value);
    const children = entries.filter(([k]) => !SKIP.has(String(k)));
    const anyMatch = open ? deepMatch(value, path, matches) : true;
    if (!anyMatch) return null;
    const body = (
      <div className={path.length ? "pl-3 border-l ml-1" : ""} style={{ borderColor: "rgba(255,255,255,0.08)" }}>
        {Array.isArray(value) && value.every((v) => typeof v !== "object") ? (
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
  return <Leaf label={name} path={path} value={value} kind={typeof value === "boolean" ? "bool" : typeof value === "number" ? "number" : "text"} write={write} />;
}

function deepMatch(value: unknown, path: Path, matches: (p: Path) => boolean): boolean {
  if (matches(path)) return true;
  if (value && typeof value === "object") {
    const entries: [string | number, unknown][] = Array.isArray(value) ? value.map((v, i) => [i, v]) : Object.entries(value);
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
  const [draft, setDraft] = useState<string | null>(null);
  const shown = useMemo(() => (draft ?? String(value)), [draft, value]);

  const save = (text: string) => {
    if (kind === "number") { const n = Number(text); if (Number.isFinite(n)) write(path, n); }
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
      <div className="flex-1 min-w-0">{input}</div>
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
