/**
 * HER, AS THE 3D BODY, WHEREVER THE DRAWN FIGURE USED TO BE. A photograph from the shared stage
 * (lib/portraits) for lists and cards, or with `live` a canvas of her own you can turn her around
 * in. Her shape and look come from her stats (lib/mhperson), so a change to her body is a new
 * picture the next time she's on screen.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { Person } from "../engine/types";
import { garment } from "../data/wardrobe";
import { figureOf } from "../lib/mhperson";
import { cached, portrait } from "../lib/portraits";
import type { Framing } from "../lib/figure3d";
import HumanView from "./HumanView";

/** The drawn figure's crops, as the 3D camera's framings, with the picture's width per height. */
const FRAMING: Record<string, { framing: Framing; aspect: number }> = {
  face: { framing: "face", aspect: 1 },
  head: { framing: "face", aspect: 0.9 },
  bust: { framing: "bust", aspect: 0.78 },
  full: { framing: "full", aspect: 0.5 },
};

export default function Figure3D({ person, height = 260, crop = "full", className, live = false }: {
  person: Person; height?: number | string; crop?: string; className?: string; live?: boolean;
}) {
  const f = FRAMING[crop] ?? FRAMING.full;
  // The save is mutated in place: key on what would be drawn, not on the object.
  const g = garment(person.clothes);
  const fig = useMemo(() => figureOf(person, { kind: g?.kind, id: g?.id }), [JSON.stringify(person.body), person.age, person.physical_age, person.pronouns, person.origin.race, g?.id]); // eslint-disable-line react-hooks/exhaustive-deps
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

  const shot = size ? { shape: fig.shape, look: fig.look, framing: f.framing, w: size.w, h: size.h } : null;
  const [url, setUrl] = useState<string | undefined>(() => (shot ? cached(shot) : undefined));
  const shotKey = shot ? JSON.stringify(shot) : "";
  useEffect(() => {
    if (!shot || live) return;
    let dead = false;
    const have = cached(shot);
    if (have) { setUrl(have); return; }
    void portrait(shot).then((u) => { if (!dead) setUrl(u); }).catch(() => {});
    return () => { dead = true; };
  }, [shotKey, live]); // eslint-disable-line react-hooks/exhaustive-deps

  const style = typeof height === "number" ? { height, width: Math.round(height * f.aspect) } : { height, width: "100%" };
  if (live) {
    return (
      <div ref={box} className={className} style={style}>
        <HumanView shape={fig.shape} look={fig.look} framing={f.framing} orbit />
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
