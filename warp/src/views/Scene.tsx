import ConversationActions from "./ConversationActions";
/**
 * THE SCENE — four channels, and a world that is allowed to say no.
 *
 * The composer's four modes are the one genuinely unguessable thing in the app, so they are
 * labelled rather than hidden behind a syntax:
 *
 *   DO      — you act. The world resolves it.
 *   SAY     — the quoted text is spoken aloud, verbatim, and the room answers.
 *   THINK   — interior and silent. Nobody can hear it; it steers the camera and nothing else.
 *   DIRECT  — a note to the narrator about the writing, never dramatised on the page.
 *
 * STRIKE is the veto. When the narrator invents something that breaks the world, striking the turn
 * rolls it back and records a standing correction injected into every later prompt: this did not
 * happen, and never refer to it. A weak model with authority to invent needs a player who can say
 * no and have it stick.
 */
import { inHousehold } from "../engine/romance";
import { useEffect, useRef, useState } from "react";
import { Loader2, Send, Undo2, RotateCcw, Square, X } from "lucide-react";
import { useGame } from "../lib/game";
import { Button, Chip, cx } from "../lib/ui";
import type { ActionMode } from "../engine/types";
import { runTurn } from "../engine/turn";
import { rollback } from "../engine/state";
import { modelsAvailable, getLocalImage } from "../config";
import { paintFrame } from "../engine/paint";
import SceneImage from "./SceneImage";
import { band } from "../engine/psyche";
import { goTo, openPlaces, placeOf } from "../engine/places";
import { SlaveHead } from "./SlaveArt";
import { keepLine, saveRewrite } from "../engine/yourvoice";
import { ProsePara, proseParagraphs, VoiceSwitch } from "./Rewrite";

const MODES: { id: ActionMode; label: string; hint: string }[] = [
  { id: "do", label: "do", hint: "you act, and the world resolves it" },
  { id: "say", label: "say", hint: "spoken aloud, exactly as typed" },
  { id: "think", label: "think", hint: "silent, so nobody in the room hears it" },
  { id: "story", label: "direct", hint: "a note to the narrator, never on the page" },
];

export default function Scene() {
  const { save, mutate, replace } = useGame();
  const [text, setText] = useState("");
  const [mode, setMode] = useState<ActionMode>("do");
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [castOpen, setCastOpen] = useState(false);
  const [painting, setPainting] = useState(false);
  const [placesOpen, setPlacesOpen] = useState(false);
  const [arrivalNotes, setArrivalNotes] = useState<string[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  const turns = save.history.slice(-24);
  const present = save.scene.present.map((id) => save.people[id]).filter(Boolean);
  const household = Object.values(save.people).filter((p) => inHousehold(save, p));

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [save.history.length, streaming]);

  const stopper = useRef<AbortController | null>(null);
  const [retry, setRetry] = useState<{ action: string; mode: ActionMode } | null>(null);
  // A retry rolls the save back first; the resend has to run against the restored save, which
  // arrives on the next render.
  useEffect(() => { if (retry) { const r = retry; setRetry(null); void send(r.action, r.mode); } }, [retry]);

  async function send(again?: string, againMode?: ActionMode) {
    const action = (again ?? text).trim();
    const m = againMode ?? mode;
    if (!action || busy) return;
    setBusy(true);
    if (!again) { setText(""); mutate((s) => { if(m==="say" || m==="do") keepLine(s, action, [], s.scene.present); }); }
    setStreaming("");
    setNotes([]);
    const ctl = new AbortController();
    stopper.current = ctl;
    const res = await runTurn(save, action, m, { onDelta: (c) => setStreaming((p) => p + c), onReset: () => setStreaming(""), signal: ctl.signal });
    stopper.current = null;
    setStreaming("");
    if (ctl.signal.aborted) {
      // Stopped: put everything back as it was before the turn, and your words back in the box.
      const back = rollback(save);
      if (back) replace(back);
      setText(action);
      setNotes(["Stopped. Nothing from that turn was kept."]);
      setBusy(false);
      return;
    }
    setNotes(res.notes);
    mutate(() => {});

    // The picture comes after the turn has committed, so the prose never waits on the GPU and a
    // frame that fails to paint costs nothing.
    const ep = getLocalImage();
    if (ep?.auto_scene) {
      setPainting(true);
      try {
        // Who is in the frame and what they're doing comes from the prose, not the whole room.
        let failed = "";
        const url = await paintFrame(save, { prose: res.entry.prose, people: [...save.scene.present], reply: res.entry.action, onProgress: (n) => setNotes([n]), onError: (e) => { failed = e; } });
        if (url) mutate((s) => { const last = s.history.at(-1); if (last) last.image = url; });
        setNotes(failed ? [`no picture: ${failed}`] : []);
      } catch (e) { setNotes([`no picture: ${(e as Error).message}`]); }
      setPainting(false);
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-2 hairline flex items-center gap-2 overflow-x-auto shrink-0">
        <button className="text-[12px] acc shrink-0 font-mono" onClick={() => setPlacesOpen((v) => !v)}>{save.scene.location} ▾</button>
        {present.map((p) => (
          <span key={p.id} className="chip on flex items-center gap-1.5 shrink-0" title={`${band(p.psyche)} · ${p.bond.read.label}`}>
            <SlaveHead person={p} size={20} />{p.name}
          </span>
        ))}
        <Button size="sm" kind="ghost" onClick={() => setCastOpen((v) => !v)}>{castOpen ? "done" : "who is here"}</Button>
      </div>

      {placesOpen ? (
        <div className="px-4 py-3 hairline shrink-0">
          <div className="flex flex-wrap gap-1.5">
            {openPlaces(save).map((pl) => (
              <Chip key={pl.id} on={placeOf(save).id === pl.id}
                title={`${pl.look} — ${pl.privacy === "public" ? "in front of the arcology" : pl.privacy === "household" ? "the others are here" : "private"}`}
                onClick={() => mutate((s) => {
                  const { arrivals } = goTo(s, pl.id);
                  setArrivalNotes(arrivals.map((a) => `${s.people[a.id]?.name}: ${a.shove < 0 ? "she's uncomfortable here" : "she's comfortable here"} — ${a.about}`));
                  setPlacesOpen(false);
                })}>
                {pl.name}{pl.privacy === "public" ? " · public" : ""}
              </Chip>
            ))}
          </div>

          {arrivalNotes.map((n, i) => <div key={i} className="text-[12px] mid mt-1">· {n}</div>)}
        </div>
      ) : null}

      {castOpen ? (
        <div className="px-4 py-3 hairline flex flex-wrap gap-1.5 shrink-0">
          {household.map((p) => (
            <Chip key={p.id} on={save.scene.present.includes(p.id)}
              onClick={() => mutate((s) => {
                if (s.scene.present.includes(p.id)) s.scene.present = s.scene.present.filter((x) => x !== p.id);
                else { s.scene.present.push(p.id); s.scene.arrivals_pending.push(p.id); }
              })}>
              {p.name}
            </Chip>
          ))}
          <span className="w-full text-[12px] dim mt-1">
            Adding someone makes the narrator write them arriving.
          </span>
        </div>
      ) : null}

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
        {!turns.length ? (
          <p className="dim text-[14px] font-prose">
            Nothing has happened yet. Type what you do. {modelsAvailable() ? "" : "No model is configured, so turns get recorded as plain summaries. Everything else still works."}
          </p>
        ) : null}
        {turns.map((t) => (
          <div key={t.turn} className="mb-6">
            {t.action ? (
              <div className="player-line">
                {t.mode === "say" ? <>&ldquo;{t.action}&rdquo;</> : t.mode === "think" ? <em>{t.action}</em> : t.mode === "story" ? <span className="dim">[{t.action}]</span> : t.action}
              </div>
            ) : null}
            {t.image ? <SceneImage src={t.image} className="!mt-0 mb-3" /> : null}
            <div className={t.bookkeeping === "offline" ? "stage" : "prose-stream"}>
              {proseParagraphs(t.prose).map((para, i) => <ProsePara key={`${i}-${para.length}`} text={para} onRewrite={busy || t.bookkeeping === "offline" ? undefined : (txt) => mutate((s) => {
                const h = s.history.find((x) => x.turn === t.turn);
                if (h && h.prose.includes(para)) { h.prose = h.prose.replace(para, txt); saveRewrite(s, { original: para, rewrite: txt, where: "scene", person: t.present.length===1 && (t.mode==="say" || t.mode==="do") ? t.present[0] : undefined, model: s.models.narrator_model }); }
              })} />)}
            </div>
            <div className="flex items-center gap-2 mt-1.5 opacity-0 hover:opacity-100 transition-opacity">
              <span className="text-[12px] dim font-mono">
                turn {t.turn} · {t.bookkeeping}{t.cost ? ` · ¤${t.cost.toFixed(3)}` : ""}
              </span>
              <button className="text-[12px] dim hover:bad flex items-center gap-1"
                onClick={() => {
                  const why = prompt("Retcon this turn. What didn't happen?", t.summary);
                  if (!why) return;
                  const restored = rollback(save);
                  if (restored) {
                    restored.retcons.push({ text: why, week: restored.arcology.week, kind: "veto" });
                    replace(restored);
                  }
                }}>
                <X size={10} /> strike
              </button>
            </div>
          </div>
        ))}
        {painting ? <div className="text-[12px] dim mb-3">painting…</div> : null}
        {streaming ? (
          <div className="prose-stream opacity-80">{proseParagraphs(streaming).map((para, i) => <ProsePara key={i} text={para} />)}</div>
        ) : null}
        {notes.length ? (
          <div className="card-2 p-3 text-[12px] mid space-y-1">
            {notes.map((n, i) => <div key={i}>· {n}</div>)}
          </div>
        ) : null}
        {!busy && present.length===1 && <ConversationActions person={present[0]} advance={()=>void send("Continue.","say")} />}
        <div ref={endRef} />
      </div>

      <div className="px-4 py-3 hairline shrink-0" style={{ borderTop: "1px solid var(--line)", borderBottom: "none" }}>
        <div className="flex gap-1.5 mb-2">
          {MODES.map((m) => (
            <Chip key={m.id} on={mode === m.id} onClick={() => setMode(m.id)} title={m.hint}>{m.label}</Chip>
          ))}
          {save.history.length && !busy && save.history.at(-1)!.action ? (
            <button className="chip ml-auto" title="throw away the last response and ask the model again with the same words"
              onClick={() => { const last = save.history.at(-1)!; const back = rollback(save); if (back) { replace(back); setRetry({ action: last.action, mode: last.mode }); } }}>
              <RotateCcw size={11} /> retry
            </button>
          ) : null}
          {save.history.length && !busy ? <VoiceSwitch /> : null}
          {save.history.length ? (
            <button className="chip" title="undo the last turn"
              onClick={() => { const r = rollback(save); if (r) replace(r); }}>
              <Undo2 size={11} /> undo
            </button>
          ) : null}
        </div>
        <div className="flex gap-2 items-end">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send(); }}
            rows={2}
            placeholder={MODES.find((m) => m.id === mode)!.hint}
            className="resize-none font-prose text-[15px]"
          />
          {busy && stopper.current ? (
            <Button kind="danger" onClick={() => stopper.current?.abort()} title="Stop the model and throw the turn away">
              <Square size={13} /> stop
            </Button>
          ) : (
            <Button kind="primary" onClick={() => void send()} disabled={busy || !text.trim()}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
