/**
 * HER, IN THREE DIMENSIONS, LIVE. A canvas with the stage (lib/figure3d) in it: `framing` puts the
 * camera on her face, chest, hips or whole figure; `orbit` lets you drag to turn her. One WebGL
 * context each, so this is for the one big figure on a screen; lists use lib/portraits instead.
 */
import { useEffect, useRef, useState } from "react";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { HumanShape } from "../lib/mh";
import type { Quat } from "../lib/mhrig";
import { FigureStage, type Framing, type Look, type Posture } from "../lib/figure3d";

export type { Look, Posture } from "../lib/figure3d";
export interface Stats { loadMs: number; shapeMs: number; fps: number }
/** Called every frame of a moving figure: small turns of her bones and her face, right now. */
export type Motion = (ms: number, stage: FigureStage) => { turns?: Map<number, Quat>; face?: Record<string, number> } | undefined;

export default function HumanView({ shape, look, posture, motion, framing = "face", orbit = false, className, onStats, onReady }: {
  shape: HumanShape;
  look: Look;
  posture?: Posture;
  /** Makes her move: breath, sway, blinks, a face that changes, poses that ease into each other. */
  motion?: Motion;
  framing?: Framing;
  orbit?: boolean;
  className?: string;
  onStats?: (s: Stats) => void;
  onReady?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<FigureStage | null>(null);
  const controls = useRef<OrbitControls | null>(null);
  const [ready, setReady] = useState(false);
  const stats = useRef<Stats>({ loadMs: 0, shapeMs: 0, fps: 0 });
  const moving = useRef(motion);
  moving.current = motion;

  useEffect(() => {
    const el = host.current!;
    let dead = false, raf = 0, frames = 0, t0 = performance.now();
    const start = performance.now();
    const s = new FigureStage();
    stage.current = s;
    // A moving figure eases from one pose into the next; a still one just takes it.
    if (moving.current) s.fadeMs = 650;
    el.appendChild(s.renderer.domElement);
    Object.assign(s.renderer.domElement.style, { display: "block", width: "100%", height: "100%" });
    const resize = () => { const { width, height } = el.getBoundingClientRect(); s.setSize(width, height); if (s.shaped) aim(); };
    const ro = new ResizeObserver(resize); ro.observe(el);
    const loop = () => {
      raf = requestAnimationFrame(loop);
      controls.current?.update();
      const m = moving.current?.(performance.now(), s);
      if (m) s.live(m.turns ?? new Map(), m.face);
      s.render();
      frames++;
      const now = performance.now();
      if (now - t0 > 1000) { stats.current.fps = Math.round((frames * 1000) / (now - t0)); frames = 0; t0 = now; onStats?.({ ...stats.current }); }
    };
    void s.init().then(() => {
      if (dead) return;
      stats.current.loadMs = Math.round(performance.now() - start);
      if (orbit) { const c = new OrbitControls(s.camera, s.renderer.domElement); c.enableDamping = true; c.enablePan = false; controls.current = c; }
      resize();
      setReady(true);
      raf = requestAnimationFrame(loop);
    });
    return () => {
      dead = true; cancelAnimationFrame(raf); ro.disconnect();
      controls.current?.dispose(); controls.current = null;
      s.dispose(); el.removeChild(s.renderer.domElement);
      stage.current = null;
    };
    // The stage is built once; orbit is fixed for a view's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const framed = useRef<Framing | null>(null);
  const aim = () => {
    const s = stage.current;
    if (!s) return;
    // With orbit on, keep wherever she's been turned to unless the framing changed.
    if (controls.current && framed.current === framing) return;
    const target = s.frame(framing);
    controls.current?.target.copy(target);
    framed.current = framing;
  };

  useEffect(() => {
    const s = stage.current;
    if (!ready || !s) return;
    const t = performance.now();
    s.setPosture(posture ?? {});
    s.setShape(shape);
    stats.current.shapeMs = Math.round(performance.now() - t);
    if (framed.current !== framing || !controls.current) aim();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, shape, framing]);

  // A new pose moves her: frame her again.
  const postureKey = JSON.stringify(posture ?? {});
  useEffect(() => {
    const s = stage.current;
    if (!ready || !s || !s.shaped) return;
    s.setPosture(posture ?? {});
    framed.current = null;
    aim();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, postureKey]);

  useEffect(() => {
    const s = stage.current;
    if (!ready || !s) return;
    void s.setLook(look).then(() => onReady?.());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, shape.beauty, shape.age, shape.gender, shape.african, shape.asian, shape.caucasian, JSON.stringify(look)]);

  return <div ref={host} className={className} style={{ width: "100%", height: "100%", position: "relative", touchAction: orbit ? "none" : undefined }} />;
}
