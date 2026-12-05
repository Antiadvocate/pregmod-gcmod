/**
 * EVERYONE'S PICTURE, TAKEN ON ONE STAGE. A screen can show dozens of people and a phone allows a
 * page about sixteen WebGL contexts, so the figures in lists are photographs: one off-screen stage
 * (lib/figure3d) poses each person in turn and the picture is kept, keyed by everything that
 * changes how she looks, so it is taken again only when she changes.
 *
 * Pictures are object URLs held for the session, the oldest let go past a few hundred.
 */
import type { HumanShape } from "./mh";
import { FigureStage, type Framing, type Look, type Posture } from "./figure3d";

export interface Shot { shape: HumanShape; look: Look; posture?: Posture; framing: Framing; w: number; h: number }

const done = new Map<string, string>();
const waiting = new Map<string, Promise<string>>();
const MAX = 300;
let stage: Promise<FigureStage> | null = null;
let queue: Promise<unknown> = Promise.resolve();

const keyOf = (s: Shot) => JSON.stringify([s.shape, s.look, s.posture, s.framing, s.w, s.h]);

/** The picture if it has already been taken. */
export function cached(s: Shot): string | undefined { return done.get(keyOf(s)); }

export { canDraw3D } from "./webgl";

function getStage(): Promise<FigureStage> {
  stage ??= (async () => {
    const s = new FigureStage(document.createElement("canvas"));
    await s.init();
    return s;
  })();
  return stage;
}

/** Her picture, taken now or later in the queue. Resolves to an object URL. */
export function portrait(s: Shot): Promise<string> {
  const key = keyOf(s);
  const have = done.get(key);
  if (have) return Promise.resolve(have);
  const inflight = waiting.get(key);
  if (inflight) return inflight;
  const job = queue.then(async () => {
    const st = await getStage();
    st.setSize(s.w, s.h, Math.min(window.devicePixelRatio || 1, 2));
    st.setPosture(s.posture ?? {});
    st.setShape(s.shape);
    await st.setLook(s.look);
    st.frame(s.framing);
    st.render();
    const blob = await new Promise<Blob | null>((res) => st.renderer.domElement.toBlob(res, "image/webp", 0.9));
    if (!blob) throw new Error("no picture");
    const url = URL.createObjectURL(blob);
    done.set(key, url);
    if (done.size > MAX) { const [k, u] = done.entries().next().value as [string, string]; done.delete(k); URL.revokeObjectURL(u); }
    return url;
  }).finally(() => waiting.delete(key));
  // One failed picture mustn't stop the queue behind it.
  queue = job.catch(() => {});
  waiting.set(key, job);
  return job;
}
