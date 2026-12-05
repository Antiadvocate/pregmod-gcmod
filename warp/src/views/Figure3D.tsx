/**
 * HER, AS THE 3D BODY, WHEREVER THE DRAWN FIGURE USED TO BE. A photograph from the shared stage
 * (lib/portraits) for lists and cards, or with `live` a canvas of her own you can turn her around
 * in. Her shape and look come from her stats (lib/mhperson), so a change to her body is a new
 * picture the next time she's on screen.
 *
 * She stands the way the game says she's standing (lib/rig's pose, played by a MakeHuman pose, see
 * lib/motion3d) and wears the mood she's in (lib/face3d). A big figure on its own moves: breathes,
 * sways, blinks, talks, and eases from one pose into the next.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Person } from "../engine/types";
import { garment } from "../data/wardrobe";
import { figureOf } from "../lib/mhperson";
import { cached, portrait } from "../lib/portraits";
import type { Framing, Posture } from "../lib/figure3d";
import { frameAt, restingPose, type Pose } from "../lib/rig";
import { MOODS, type FaceParams } from "../lib/face";
import { easeFace, faceUnits, liveFace, type FaceUnits } from "../lib/face3d";
import { idleTurns, POSE3D } from "../lib/motion3d";
import HumanView, { type Motion } from "./HumanView";

/** The drawn figure's crops, as the 3D camera's framings, with the picture's width per height. */
const FRAMING: Record<string, { framing: Framing; aspect: number }> = {
  face: { framing: "face", aspect: 1 },
  head: { framing: "face", aspect: 0.9 },
  bust: { framing: "bust", aspect: 0.78 },
  full: { framing: "full", aspect: 0.5 },
  feet: { framing: "feet", aspect: 1.25 },
  feetSide: { framing: "feetSide", aspect: 1.25 },
};

export default function Figure3D({ person, height = 260, crop = "full", className, live = false, moving = false, pose, mood, speaking = false }: {
  person: Person; height?: number | string; crop?: string; className?: string;
  /** Her own canvas, to turn her around in by dragging (and she moves). */
  live?: boolean;
  /** Her own canvas, and she moves: for the one big figure on a screen. */
  moving?: boolean;
  pose?: Pose; mood?: FaceParams; speaking?: boolean;
}) {
  const f = FRAMING[crop] ?? FRAMING.full;
  // The save is mutated in place: key on what would be drawn, not on the object.
  const worn = { id: garment(person.clothes)?.id, shoes: garment(person.shoes)?.id, legwear: garment(person.legwear)?.id };
  const fig = useMemo(() => figureOf(person, worn), [JSON.stringify(person.body), person.age, person.physical_age, person.pronouns, person.origin.race, worn.id, worn.shoes, worn.legwear]); // eslint-disable-line react-hooks/exhaustive-deps
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(typeof height === "number" ? { w: Math.round(height * f.aspect), h: height } : null);

  // A height in css (100%, clamp(...)) is measured; pictures are taken at sizes rounded to 24px so
  // a container that wobbles by a pixel doesn't take her picture again.
  useEffect(() => {
    if (typeof height === "number") { setSize({ w: Math.round(height * f.aspect), h: height }); return; }
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const q = (x: number) => Math.max(24, Math.round(x / 24) * 24);
      setSize((old) => (old && old.w === q(r.width) && old.h === q(r.height) ? old : { w: q(r.width), h: q(r.height) }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [height, f.aspect]);

  // Her feet are shown bare, standing straight (the rest pose), whatever she's doing.
  const feet = crop.startsWith("feet");
  const look = feet ? { ...fig.look, clothes: undefined } : fig.look;
  const held = pose ?? restingPose(person);
  const posture: Posture = useMemo(() => ({ pose: feet ? undefined : POSE3D[held.id] ?? "standing", expression: faceUnits(mood ?? MOODS.neutral) }), [held.id, mood, feet]);
  const animated = live || moving;

  // The moving figure: idle from the rig's clock (her breath, sway and blinks read her state), her
  // face easing toward the mood, her mouth going while she talks.
  const now = useRef({ person, pose: held, target: posture.expression as FaceUnits, speaking, face: {} as FaceUnits, last: 0 });
  Object.assign(now.current, { person, pose: held, target: posture.expression as FaceUnits, speaking });
  const motion = useCallback<Motion>((ms, stage) => {
    const n = now.current;
    const dt = n.last ? Math.min(100, ms - n.last) : 16;
    n.last = ms;
    n.face = easeFace(n.face, n.target, 1 - Math.exp(-dt / 140));
    const fr = frameAt(n.person, n.pose, ms);
    return { turns: idleTurns(stage.rig!, fr, n.pose), face: liveFace(n.face, fr, ms, n.speaking) };
  }, []);

  const shot = size ? { shape: fig.shape, look, posture, framing: f.framing, w: size.w, h: size.h } : null;
  const [url, setUrl] = useState<string | undefined>(() => (shot ? cached(shot) : undefined));
  const shotKey = shot ? JSON.stringify(shot) : "";
  useEffect(() => {
    if (!shot || animated) return;
    let dead = false;
    const have = cached(shot);
    if (have) { setUrl(have); return; }
    void portrait(shot).then((u) => { if (!dead) setUrl(u); }).catch(() => {});
    return () => { dead = true; };
  }, [shotKey, animated]); // eslint-disable-line react-hooks/exhaustive-deps

  const style = typeof height === "number" ? { height, width: Math.round(height * f.aspect) } : { height, width: "100%" };
  if (animated) {
    return (
      <div ref={box} className={className} style={style}>
        <HumanView shape={fig.shape} look={look} posture={moving ? { pose: posture.pose } : posture} motion={moving ? motion : undefined} framing={f.framing} orbit={live} />
      </div>
    );
  }
  return (
    <div ref={box} className={className} style={{ ...style, position: "relative" }} aria-label={person.name} role="img">
      {url ? <img src={url} alt="" draggable={false} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
        : <div style={{ position: "absolute", inset: "12%", borderRadius: 999, background: "radial-gradient(closest-side, var(--ink-3), transparent)", opacity: 0.6 }} />}
    </div>
  );
}
