/**
 * YOUR OWN WORDS. Under any set of choices: type what you say or do instead, and the model reads it
 * as the nearest choice the game can carry out. `onSay` returns an error, or "" when it went.
 */
import { useRef, useState } from "react";
import { Composer } from "../lib/Composer";
import { useGame } from "../lib/game";
import { keepLine } from "../engine/yourvoice";

export function AnswerOwn({ onSay, placeholder = "or answer in your own words" }: { onSay: (typed: string, signal: AbortSignal) => Promise<string>; placeholder?: string }) {
  const { mutate } = useGame();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const stop = useRef<AbortController | null>(null);
  const go = async () => {
    const t = text.trim();
    if (!t || busy) return;
    const ctl = new AbortController();
    stop.current = ctl;
    setBusy(true); setErr("");
    const e = await onSay(t, ctl.signal).catch((x: unknown) => String((x as Error)?.message ?? x));
    stop.current = null;
    setBusy(false);
    if (ctl.signal.aborted) return;
    // What you typed went through: it's kept as how you write (engine/yourvoice).
    if (e) setErr(e); else { mutate((s) => { keepLine(s, t); }); setText(""); }
  };
  return (
    <div className="mt-2">
      <Composer value={text} onChange={setText} onSend={() => void go()} placeholder={placeholder} disabled={busy} busy={busy} onStop={() => stop.current?.abort()} />
      {err ? <div className="text-[13px] bad mt-1">{err}</div> : null}
    </div>
  );
}

