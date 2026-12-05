/**
 * HER SKELETON. MakeHuman's CC0 default skeleton and skin weights, and the CC0 poses and expressions
 * packed beside them (tools/makehuman/rig.mjs → public/mh/rig.bin, rig.json, poses.json).
 *
 * Pure data and arithmetic, like lib/mh: where the joints of a given shape sit, which bones move
 * each vertex of a proxy, and what a named pose or expression turns each bone by. lib/figure3d puts
 * it on three.js bones.
 *
 * A pose is a quaternion per bone in world-aligned axes at the bone's head (the bones have no rest
 * rotation of their own), so it fits any body: the joints move with her shape, the angles don't.
 */
import type { ProxyData } from "./mh";

export interface RigData {
  baseCount: number;
  bones: string[];
  parents: number[];
  heads: number[];
  tails: number[];
  /** Per base vertex, four bones and their weights out of 255. */
  skinIndex: Uint8Array;
  skinWeight: Uint8Array;
  jointVerts: Uint16Array;
  jointStart: Uint32Array;
  byName: Map<string, number>;
}

/** [bone, x, y, z, w] for every bone the pose moves. */
export type PoseRows = [number, number, number, number, number][];
export interface PoseLib {
  poses: Record<string, PoseRows>;
  expressions: Record<string, Record<string, number>>;
  units: Record<string, PoseRows>;
}

let rig: Promise<RigData> | null = null;
export function loadRig(base = `./mh/`): Promise<RigData> {
  rig ??= (async () => {
    const [m, buf] = await Promise.all([
      fetch(`${base}rig.json`).then((r) => r.json()),
      fetch(`${base}rig.bin`).then((r) => r.arrayBuffer()),
    ]);
    const C = { Uint8Array, Uint16Array, Uint32Array } as const;
    const a = Object.fromEntries((m.arrays as { label: string; offset: number; length: number; type: keyof typeof C }[]).map((x) => [x.label, new C[x.type](buf, x.offset, x.length)]));
    return {
      baseCount: m.baseCount, bones: m.bones, parents: m.parents, heads: m.heads, tails: m.tails,
      skinIndex: a.skinIndex as Uint8Array, skinWeight: a.skinWeight as Uint8Array,
      jointVerts: a.jointVerts as Uint16Array, jointStart: a.jointStart as Uint32Array,
      byName: new Map((m.bones as string[]).map((n, i) => [n, i])),
    };
  })();
  return rig;
}

let poses: Promise<PoseLib> | null = null;
export const loadPoses = (base = `./mh/`) => (poses ??= fetch(`${base}poses.json`).then((r) => r.json() as Promise<PoseLib>));

/** Every joint of this shape: the middle of its vertex group. */
export function jointPositions(r: RigData, pos: Float32Array): Float32Array {
  const n = r.jointStart.length - 1, out = new Float32Array(n * 3);
  for (let j = 0; j < n; j++) {
    const a = r.jointStart[j], b = r.jointStart[j + 1];
    let x = 0, y = 0, z = 0;
    for (let k = a; k < b; k++) { const v = r.jointVerts[k] * 3; x += pos[v]; y += pos[v + 1]; z += pos[v + 2]; }
    const c = Math.max(1, b - a);
    out[j * 3] = x / c; out[j * 3 + 1] = y / c; out[j * 3 + 2] = z / c;
  }
  return out;
}

/** A proxy's skin weights, from the three body vertices each of its vertices hangs off. */
export function proxyWeights(r: RigData, p: ProxyData): { index: Uint16Array; weight: Float32Array } {
  const n = p.refs.length / 3;
  const index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
  const acc = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    acc.clear();
    for (let k = 0; k < 3; k++) {
      const w = p.w[i * 3 + k];
      if (!w) continue;
      const v = p.refs[i * 3 + k] * 4;
      for (let s = 0; s < 4; s++) {
        const bw = r.skinWeight[v + s];
        if (bw) acc.set(r.skinIndex[v + s], (acc.get(r.skinIndex[v + s]) ?? 0) + (w * bw) / 255);
      }
    }
    const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, [, w]) => s + w, 0) || 1;
    top.forEach(([b, w], s) => { index[i * 4 + s] = b; weight[i * 4 + s] = w / sum; });
    if (!top.length) weight[i * 4] = 1;
  }
  return { index, weight };
}

/** A face expression as rows, blended from the face pose units MakeHuman's way: each unit eased
 *  in from rest by its weight, the units multiplied together. */
export function expressionRows(lib: PoseLib, weights: Record<string, number>): Map<number, [number, number, number, number]> {
  const out = new Map<number, [number, number, number, number]>();
  for (const [unit, w] of Object.entries(weights)) {
    for (const [b, x, y, z, qw] of lib.units[unit] ?? []) {
      const q = slerpFromRest([x, y, z, qw], Math.max(0, Math.min(1, w)));
      const had = out.get(b);
      out.set(b, had ? qmul(q, had) : q);
    }
  }
  return out;
}

export type Quat = [number, number, number, number]; // x, y, z, w

export function qmul(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
}

export function slerpFromRest(q: Quat, t: number): Quat {
  let [x, y, z, w] = q;
  if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const half = Math.acos(Math.min(1, w));
  const s = Math.sin(half);
  if (s < 1e-6) return [0, 0, 0, 1];
  const k = Math.sin(half * t) / s;
  return [x * k, y * k, z * k, Math.cos(half * t)];
}
