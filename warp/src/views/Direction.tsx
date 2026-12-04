/**
 * WHERE THE WORLD IS GOING, on screen: write the one direction the narrator steers toward, watch
 * how far it has got and how hidden it is, and spend money or your name on it. See engine/direction.
 */
import { useState } from "react";
import { useGame } from "../lib/game";
import { Button, Card, Meter, cx } from "../lib/ui";
import { ACT_COOLDOWN, STAGES, backIt, clearDirection, crackDown, crackdownCost, directionOf, nameCost, powerOf, setDirection, speakAgainst, stageName, stageOf } from "../engine/direction";

export default function DirectionPanel() {
  const { save, mutate } = useGame();
  const d = directionOf(save);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [said, setSaid] = useState("");

  if (!d || editing) {
    return (
      <Card>
        <p className="text-[12.5px] mid mb-2">
          One direction for the story. The narrator doesn't make it so; it starts it, and builds it slowly out of what's already
          happening: in scenes, in what your women do, in the week's events, in the long stories, on the feed. Go along with it and
          it spreads into everything until it's simply true. Fight it and it goes under, and keeps growing where you can't see it.
          Put it down for good with enough will, money or power.
        </p>
        <textarea className="mb-2 w-full" rows={3} value={draft} maxLength={600} onChange={(e) => setDraft(e.target.value)}
          placeholder="e.g. Every woman in the arcology belongs to a cult sworn to kill the men." />
        <div className="flex gap-2">
          <Button kind="primary" disabled={!draft.trim()} onClick={() => { mutate((s) => { setDirection(s, draft); }); setDraft(""); setEditing(false); setSaid(""); }}>
            {d ? "Replace it" : "Set it"}
          </Button>
          {editing ? <Button kind="ghost" onClick={() => setEditing(false)}>Keep the old one</Button> : null}
        </div>
        {d && editing ? <p className="text-[11px] dim mt-2">Replacing it starts the new one from nothing.</p> : null}
      </Card>
    );
  }

  const st = stageOf(d);
  const hidden = !d.came_true && d.cover >= 55;
  const cooling = d.acted !== undefined && save.arcology.week - d.acted < ACT_COOLDOWN;
  const act = (f: typeof crackDown) => { let line = ""; mutate((s) => { line = f(s); }); setSaid(line); };
  const leanWord = d.lean <= -0.5 ? "fighting it" : d.lean <= -0.15 ? "resisting it" : d.lean < 0.15 ? "leaving it be" : d.lean < 0.5 ? "going along with it" : "embracing it";

  return (
    <Card>
      <div className="flex items-baseline gap-2 mb-1">
        <span className="text-[11px] uppercase tracking-wider dim">since week {d.set}</span>
        <span className={cx("ml-auto text-[12px]", d.put_down ? "good" : st >= 3 ? "bad" : "acc")}>{stageName(d)}{hidden ? " · hidden from you" : ""}</span>
      </div>
      <div className="font-prose text-[15px] leading-snug mb-3">{d.text}</div>

      {d.put_down ? (
        <p className="text-[12.5px] mid mb-2">You put it down in week {d.put_down}. It's over, and the narrator knows it.</p>
      ) : (
        <>
          <div className="grid gap-2.5 sm:grid-cols-3 mb-2">
            <Meter label="How true it is" value={d.reach} invert />
            <Meter label="How hidden from you" value={d.cover} invert />
            <Meter label={`You: ${leanWord}`} value={d.lean} range={[-1, 1]} showValue={false} />
          </div>
          <p className="text-[12px] dim mb-3">{d.came_true ? "It has come true, and it's in the world's canon." : STAGES[Math.min(st, STAGES.length - 1)].note}{d.resolve >= 2 ? ` You've pushed back ${d.resolve} weeks running, and it counts.` : ""} Your power over it: {powerOf(save).toFixed(2)}.</p>
          <div className="flex flex-wrap gap-1.5 mb-1">
            <Button size="sm" disabled={cooling || save.arcology.cash < crackdownCost(d)} onClick={() => act(crackDown)} title="Raids, informants and the watch. Knocks it back by how much power you have, and drives what's left under.">
              Crack down (¤{crackdownCost(d).toLocaleString()})
            </Button>
            <Button size="sm" disabled={cooling || save.arcology.rep < nameCost(d)} onClick={() => act(speakAgainst)} title="Put your name against it in public.">
              Speak against it ({nameCost(d)} rep)
            </Button>
            {!d.came_true ? (
              <Button size="sm" disabled={cooling || save.arcology.cash < Math.round(crackdownCost(d) * 0.6)} onClick={() => act(backIt)} title="Fund it, house it, let it be seen that you approve.">
                Back it (¤{Math.round(crackdownCost(d) * 0.6).toLocaleString()})
              </Button>
            ) : null}
          </div>
          {said ? <p className="text-[12px] acc mt-1">{said}</p> : null}
          {cooling ? <p className="text-[11px] dim mt-1">You can move on it again in week {(d.acted ?? 0) + ACT_COOLDOWN}.</p> : null}
        </>
      )}

      {d.signs.length ? (
        <div className="mt-3">
          <div className="text-[11px] uppercase tracking-wider dim mb-1">what has shown of it</div>
          <div className="text-[12px] mid space-y-0.5">{[...d.signs].reverse().slice(0, 6).map((x, i) => <div key={i}>week {x.week}: {x.text}</div>)}</div>
        </div>
      ) : null}
      {d.log.length ? (
        <div className="mt-3">
          <div className="text-[11px] uppercase tracking-wider dim mb-1">what you did about it</div>
          <div className="text-[12px] mid space-y-0.5">{[...d.log].reverse().slice(0, 6).map((x, i) => <div key={i}><span className={x.n < 0 ? "good" : "bad"}>{x.n > 0 ? "+" : ""}{x.n}</span> week {x.week}: {x.why || (x.n < 0 ? "you pushed back" : "you went along with it")}</div>)}</div>
        </div>
      ) : null}

      <div className="flex gap-3 mt-3 text-[11.5px]">
        <button className="underline dim" onClick={() => { setDraft(d.text); setEditing(true); }}>change it</button>
        <button className="underline dim" onClick={() => { mutate((s) => clearDirection(s)); setSaid(""); }}>remove it</button>
      </div>
    </Card>
  );
}
