/**
 * A PARAGRAPH YOU CAN REWRITE.
 *
 * Narration with a pencil after it. Write it the way it should have read and it takes the place of
 * what the model wrote, in the scene and in what the next turn is written from (engine/yourvoice).
 */
import { useState } from "react";
import { PenLine } from "lucide-react";
import { Button, cx } from "../lib/ui";
import { getYourVoice, setYourVoice } from "../config";

// Keep a multi-paragraph speech together so its opening and closing
// quotes survive. Return exact substrings for the rewrite/replay paths.
export function proseParagraphs(text: string): string[] {
  const paragraphs: string[] = [];
  let start = 0;
  for (const match of text.matchAll(/^(?:"[^"]*"|“[^”]*”)|\n\n+/gm)) {
    if (!match[0].startsWith("\n\n")) continue;
    paragraphs.push(text.slice(start, match.index));
    start = match.index + match[0].length;
  }
  paragraphs.push(text.slice(start));
  return paragraphs;
}

// Narrator and speaker fields arrive on separate lines. Older scenes can
// also have quoted dialogue embedded in a paragraph of narration.
function proseRuns(text: string) {
  const runs: { speech: boolean; text: string }[] = [];
  const add = (value: string, speech: boolean) => {
    if (value.trim()) runs.push({ text: value.trim(), speech });
  };
  let pos = 0;
  for (const m of text.matchAll(/(?:^|\s)("[^"]+"|“[^”]+”)(?=\s|$)/g)) {
    const end = m.index + m[0].length;
    const start = end - m[1].length;
    // Preserve quoted terms and measurements inside narrative sentences.
    if (start && !/[.!?:…\n]\s*$/.test(text.slice(0, start)) &&
        !/[.!?…]["”]$/.test(m[1])) continue;
    add(text.slice(pos, start), false);
    add(m[1], true);
    pos = end;
  }
  add(text.slice(pos), false);
  return runs;
}

export function ProsePara({ text, onRewrite, className, style }: { text: string; onRewrite?: (rewrite: string) => void; className?: string; style?: React.CSSProperties }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  if (editing && onRewrite) {
    return (
      <div className="fade-in">
        <textarea className="w-full font-prose text-[15px] leading-relaxed min-h-[110px]" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus />
        <div className="flex gap-2 mt-1.5 items-center">
          <Button size="sm" kind="primary" disabled={!draft.trim() || draft.trim() === text.trim()} onClick={() => { onRewrite(draft.trim()); setEditing(false); }}>Keep my version</Button>
          <Button size="sm" kind="ghost" onClick={() => { setEditing(false); setDraft(text); }}>Cancel</Button>
          <span className="text-[12px] dim ml-auto">Yours replaces it, and the narration learns from it.</span>
        </div>
      </div>
    );
  }
  const runs = proseRuns(text);
  return (
    <p className={cx("font-prose leading-relaxed", className)} style={style}>
      {runs.map((run, i) => (
        <span key={i} className={cx("scene-run", run.speech && "said-line")}>
          {run.text}
          {onRewrite && i === runs.length - 1 ? (
            <button className="ml-1.5 align-baseline dim opacity-50 hover:opacity-100" title="Rewrite this the way it should read" aria-label="rewrite this paragraph" onClick={() => { setDraft(text); setEditing(true); }}>
              <PenLine size={11} className="inline" />
            </button>
          ) : null}
        </span>
      ))}
    </p>
  );
}

/** Your writing on or off, by Retry, so the same turn can be had both ways. */
export function VoiceSwitch({ className }: { className?: string }) {
  const [on, setOn] = useState(getYourVoice());
  return (
    <button type="button" className={cx("chip !text-[12px]", on && "on", className)} title="Whether the narration is shown the way you write. Flip it and press Retry to get the same turn the other way."
      onClick={() => { setYourVoice(!on); setOn(!on); }}>
      your writing: {on ? "on" : "off"}
    </button>
  );
}
