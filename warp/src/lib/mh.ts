/**
 * A BODY FROM NUMBERS. MakeHuman's CC0 base mesh, shaped by its own targets, in the browser.
 *
 * public/mh/human.bin is packed by tools/makehuman/build.mjs. This file loads it once, turns a set
 * of body numbers into target weights the way MakeHuman itself does (a macro target's weight is the
 * product of the factors in its name), and gives back positions and normals for the body and eyes.
 * It is pure arithmetic: no three.js here, so the same shape can be drawn live or rendered once.
 *
 * Adults only. The packed data holds no baby or child shapes, and age is clamped so 18 to 25 all
 * read as MakeHuman's 25-year-old baseline.
 */

export interface HumanShape {
  /** 0 a woman, 1 a man. */
  gender: number;
  /** Years, 18 and up. */
  age: number;
  /** 0 to 1, MakeHuman's own scale: 0.5 is average. */
  weight: number;
  muscle: number;
  /** Centimetres; drawn as a scale of the whole figure. */
  height: number;
  /** 0 to 1: cup size and firmness. */
  breastSize: number;
  breastFirmness: number;
  /** Shares of each, normalised. */
  african: number;
  asian: number;
  caucasian: number;
  /** 0 to 1. */
  pregnant: number;
  /** -1 to 1, 0 is as the body type has it. */
  butt: number;
  hips: number;
  waist: number;
  stomachTone: number;
  /** Her own face, feature by feature (see lib/beauty). */
  face: Face;
  /** -1 plain to 1 beautiful; 0 draws her face exactly as it is. */
  beauty: number;
  /** 0 to 1 each, a blend of head shapes. */
  headRound: number;
  headOval: number;
  headSquare: number;
  headHeart: number;
  /** -1 to 1, only where there is one. */
  penisLength: number;
  penisGirth: number;
  balls: number;
  /** 0 soft, 1 hard. */
  erection: number;
  /** Real sizes, where the game has them: the cock's length and one testicle's, in centimetres
   *  (they override penisLength and balls), and how far past MakeHuman's biggest breast hers are
   *  (a scale of the breast bones, 1 = no further). */
  penisCm?: number;
  ballsCm?: number;
  breastScale?: number;
  /** Litres of belly past MakeHuman's own pregnant shape (a late or big pregnancy, or inflation),
   *  drawn as a round belly blown out from her middle. */
  bellyExtra?: number;
  /** Her feet against the usual for her height (1 = usual): a scale of the foot bones. */
  footScale?: number;
}

export const DEFAULT_SHAPE: HumanShape = {
  gender: 0, age: 25, weight: 0.5, muscle: 0.5, height: 168, breastSize: 0.5, breastFirmness: 0.5,
  african: 0, asian: 0, caucasian: 1, pregnant: 0, butt: 0, hips: 0, waist: 0, stomachTone: 0,
  face: {}, beauty: 0,
  headRound: 0, headOval: 0, headSquare: 0, headHeart: 0, penisLength: 0, penisGirth: 0, balls: 0, erection: 0.3,
};

import { FACE, beautifyFace, beautyBody, type Face } from "./beauty";

interface Manifest {
  baseCount: number;
  arrays: { label: string; offset: number; length: number; type: string }[];
  targetsAt: number;
  targets: { name: string; factors?: string[]; offset: number; count: number }[];
}

export interface HumanData {
  baseCount: number;
  base: Float32Array;
  body: { renderToBase: Uint16Array; uv: Float32Array; index: Uint32Array };
  eyes: { renderToBase: Uint16Array; uv: Float32Array; index: Uint16Array };
  targets: { name: string; factors?: string[]; idx: Uint16Array; d: Int16Array }[];
  byName: Map<string, number>;
}

let loading: Promise<HumanData> | null = null;

export function loadHuman(base = `./mh/`): Promise<HumanData> {
  loading ??= (async () => {
    const [m, buf] = await Promise.all([
      fetch(`${base}human.json`).then((r) => r.json() as Promise<Manifest>),
      fetch(`${base}human.bin`).then((r) => r.arrayBuffer()),
    ]);
    const arr = (label: string): Float32Array | Uint16Array | Uint32Array => {
      const a = m.arrays.find((x) => x.label === label)!;
      return a.type === "Uint16Array" ? new Uint16Array(buf, a.offset, a.length) : a.type === "Uint32Array" ? new Uint32Array(buf, a.offset, a.length) : new Float32Array(buf, a.offset, a.length);
    };
    const targets = m.targets.map((t) => {
      const at = m.targetsAt + t.offset;
      return { name: t.name, factors: t.factors, idx: new Uint16Array(buf, at, t.count), d: new Int16Array(buf, at + t.count * 2, t.count * 3) };
    });
    return {
      baseCount: m.baseCount,
      base: arr("base") as Float32Array,
      body: { renderToBase: arr("bodyRenderToBase") as Uint16Array, uv: arr("bodyUV") as Float32Array, index: arr("bodyIndex") as Uint32Array },
      eyes: { renderToBase: arr("eyeRenderToBase") as Uint16Array, uv: arr("eyeUV") as Float32Array, index: arr("eyeIndex") as Uint16Array },
      targets,
      byName: new Map(targets.map((t, i) => [t.name, i])),
    };
  })();
  return loading;
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** MakeHuman's macro variables, as the factor values its target names multiply together. */
function factorValues(s: HumanShape): Record<string, number> {
  // Past 1 the max shape is carried on further than MakeHuman takes it (a fat woman in the game is
  // far heavier than MakeHuman's heaviest); the middle shape is then all gone.
  const tri = (x: number, lo: string, mid: string, hi: string) => {
    const max = Math.max(0, x * 2 - 1), min = Math.max(0, 1 - x * 2);
    return { [hi]: max, [lo]: min, [mid]: Math.max(0, 1 - (max > min ? max : min)) };
  };
  // MakeHuman's age is 0.5 at 25 and 1 at 90. Below 25 it would reach for the child shapes.
  const age = s.age <= 25 ? 0.5 : clamp(0.5 + ((s.age - 25) / 65) * 0.5, 0.5, 1);
  const old = age * 2 - 1;
  const eth = Math.max(1e-6, s.african + s.asian + s.caucasian);
  return {
    female: 1 - clamp(s.gender), male: clamp(s.gender),
    young: 1 - old, old,
    ...tri(clamp(s.muscle), "minmuscle", "averagemuscle", "maxmuscle"),
    ...tri(clamp(s.weight, 0, 2.4), "minweight", "averageweight", "maxweight"),
    ...tri(clamp(s.breastSize), "mincup", "averagecup", "maxcup"),
    ...tri(clamp(s.breastFirmness + beautyBody(s.beauty ?? 0, s.gender).breastFirmness), "minfirmness", "averagefirmness", "maxfirmness"),
    african: s.african / eth, asian: s.asian / eth, caucasian: s.caucasian / eth,
  };
}

/** The plain sliders: -1..1 onto a decr/incr (or in/out, down/up) pair of targets. Her face goes
 *  through beauty first, and beauty touches the body lightly too. */
function sliderWeights(s: HumanShape): [string, number][] {
  const pair = (neg: string, pos: string, v: number): [string, number][] => [[neg, Math.max(0, -v)], [pos, Math.max(0, v)]];
  const face = beautifyFace(s.face ?? {}, s.beauty ?? 0, s.gender);
  const body = beautyBody(s.beauty ?? 0, s.gender);
  const c1 = (x: number) => clamp(x, -1, 1);
  // Some of the game's sizes run past MakeHuman's: those targets are carried further.
  const c3 = (x: number) => clamp(x, -1, 3);
  return [
    ["stomach/stomach-pregnant-incr", clamp(s.pregnant)],
    ...pair("stomach/stomach-tone-decr", "stomach/stomach-tone-incr", c1(s.stomachTone + body.stomachTone)),
    ...pair("buttocks/buttocks-volume-decr", "buttocks/buttocks-volume-incr", c3(s.butt + body.butt)),
    ...pair("hip/hip-scale-horiz-decr", "hip/hip-scale-horiz-incr", c3(s.hips + body.hips)),
    ...pair("hip/hip-waist-down", "hip/hip-waist-up", c1(s.waist + body.waist)),
    ...FACE.flatMap((f) => f.pairs.flatMap(([neg, pos]) => pair(neg, pos, face[f.key]))),
    ["head/head-round", clamp(s.headRound)],
    ["head/head-oval", clamp(s.headOval)],
    ["head/head-square", clamp(s.headSquare)],
    ["head/head-invertedtriangular", clamp(s.headHeart)],
  ];
}

export interface Shaped {
  /** Every base vertex, shaped, in MakeHuman units (decimetres), feet on y = 0. */
  pos: Float32Array;
  /** Smooth normals on the base topology, so UV seams don't show as creases. */
  nrm: Float32Array;
  /** Height in units after scaling, for framing. */
  top: number;
}

export function shapeHuman(h: HumanData, s: HumanShape): Shaped {
  const pos = new Float32Array(h.base);
  const f = factorValues(s);
  const add = (ti: number, w: number) => {
    if (w < 1e-4) return;
    const t = h.targets[ti], k = w / 1000;
    for (let i = 0; i < t.idx.length; i++) {
      const v = t.idx[i] * 3;
      pos[v] += t.d[i * 3] * k; pos[v + 1] += t.d[i * 3 + 1] * k; pos[v + 2] += t.d[i * 3 + 2] * k;
    }
  };
  h.targets.forEach((t, i) => {
    if (!t.factors) return;
    let w = 1;
    for (const x of t.factors) { w *= f[x] ?? 0; if (!w) break; }
    add(i, w);
  });
  for (const [name, w] of sliderWeights(s)) {
    const i = h.byName.get(name);
    if (i !== undefined) add(i, w);
  }

  // Height as a scale, standing on the floor. MakeHuman's average woman is about 16.6 units.
  let minY = Infinity, maxY = -Infinity;
  const idx = h.body.index, r2b = h.body.renderToBase;
  for (let i = 0; i < r2b.length; i++) { const y = pos[r2b[i] * 3 + 1]; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  const scale = (s.height / 10) / (maxY - minY);
  for (let i = 0; i < pos.length; i += 3) { pos[i] *= scale; pos[i + 1] = (pos[i + 1] - minY) * scale; pos[i + 2] *= scale; }

  if ((s.bellyExtra ?? 0) > 0.05) inflateBelly(h, pos, s.bellyExtra!, (maxY - minY) * scale);

  const nrm = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = r2b[idx[i]] * 3, b = r2b[idx[i + 1]] * 3, c = r2b[idx[i + 2]] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const p of [a, b, c]) { nrm[p] += nx; nrm[p + 1] += ny; nrm[p + 2] += nz; }
  }
  for (let i = 0; i < nrm.length; i += 3) {
    const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1;
    nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l;
  }
  return { pos, nrm, top: (maxY - minY) * scale };
}

/**
 * A BIG BELLY. MakeHuman's pregnant shape stops at about 3.7 litres, a full-term belly is twice
 * that and the game goes far past it. Past the shape, her middle is pushed out onto a sphere sized
 * to the litres asked for: the sphere sits behind her navel, only the front of her torso between
 * her breasts and her mound reaches it, and the edges ease in, so it reads as a belly and not a ball.
 */
function inflateBelly(h: HumanData, pos: Float32Array, litres: number, tall: number) {
  // Her navel: the front-most point of her middle.
  const r2b = h.body.renderToBase;
  let fy = 0, fz = -Infinity;
  for (let i = 0; i < r2b.length; i++) {
    const v = r2b[i] * 3, x = pos[v], y = pos[v + 1], z = pos[v + 2];
    if (Math.abs(x) < 0.4 && y > tall * 0.55 && y < tall * 0.63 && z > fz) { fz = z; fy = y; }
  }
  // About half of a sphere stands out of her, so the sphere holds twice what's asked (dm³ are litres).
  const R = Math.cbrt((3 * litres * 2.1) / (4 * Math.PI));
  const cy = fy - 0.12 * R, cz = fz - 0.45 * R;
  const top = tall * 0.70, bottom = tall * 0.47;
  const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  for (let v = 0; v < pos.length; v += 3) {
    const x = pos[v], y = pos[v + 1], z = pos[v + 2];
    const dx = x, dy = y - cy, dz = z - cz, d = Math.hypot(dx, dy, dz);
    if (d >= R || d < 1e-6) continue;
    const w = smooth(-0.15, 0.45, dz / d) * smooth(bottom, bottom + 0.08 * tall, y) * (1 - smooth(top - 0.08 * tall, top, y));
    if (w <= 0) continue;
    const k = (R / d - 1) * w;
    pos[v] += dx * k; pos[v + 1] += dy * k; pos[v + 2] += dz * k;
  }
}

/** Scatter base-vertex data out to a mesh's render vertices. */
export function scatter(src: Float32Array, renderToBase: Uint16Array, out?: Float32Array): Float32Array {
  const o = out ?? new Float32Array(renderToBase.length * 3);
  for (let i = 0; i < renderToBase.length; i++) {
    const b = renderToBase[i] * 3;
    o[i * 3] = src[b]; o[i * 3 + 1] = src[b + 1]; o[i * 3 + 2] = src[b + 2];
  }
  return o;
}

// ── proxies: hair, eyebrows, eyelashes, fitted to whatever shape the body took ───────────────────

export interface ProxyData {
  id: string;
  kind: "hair" | "eyebrows" | "eyelashes" | "genitals" | "body" | "clothes";
  scale: Partial<Record<"x" | "y" | "z", [number, number, number]>>;
  refs: Uint16Array;
  w: Float32Array;
  off: Float32Array;
  uv: Float32Array;
  index: Uint16Array | Uint32Array;
  /** Render vertex → proxy vertex, to smooth normals across UV seams. */
  weld?: Uint16Array | Uint32Array;
  /** Clothes: the base vertices of her skin the garment covers, to hide so they can't show through. */
  del?: Uint16Array;
  texture: string | null;
  /** Clothes with no texture: their plain colour (linear RGB). */
  color?: [number, number, number];
  /** MakeHuman's layering: higher is worn over lower (underwear 30s, dresses 50, coats 60s+). */
  zDepth?: number;
}

export interface AssetList { skins: string[]; proxies: { id: string; kind: ProxyData["kind"]; name: string }[] }

let assetList: Promise<AssetList> | null = null;
export const loadAssetList = (base = `./mh/`) =>
  (assetList ??= fetch(`${base}assets.json`).then((r) => r.json() as Promise<AssetList>));

const proxyCache = new Map<string, Promise<ProxyData>>();
export function loadProxy(id: string, base = `./mh/proxies/`): Promise<ProxyData> {
  let p = proxyCache.get(id);
  if (!p) {
    p = (async () => {
      const [m, buf] = await Promise.all([
        fetch(`${base}${id}.json`).then((r) => r.json()),
        fetch(`${base}${id}.bin`).then((r) => r.arrayBuffer()),
      ]);
      const C = { Float32Array, Uint16Array, Uint32Array } as const;
      const [refs, w, off, uv, index, weld, del] = (m.arrays as { offset: number; length: number; type: keyof typeof C }[])
        .map((a) => new C[a.type](buf, a.offset, a.length));
      return { id, kind: m.kind, scale: m.scale, refs, w, off, uv, index, weld, del, texture: m.texture ? `${base}${m.texture}` : null, color: m.color, zDepth: m.zDepth } as ProxyData;
    })();
    proxyCache.set(id, p);
  }
  return p;
}

/** Each proxy vertex: three body vertices, weighted, plus an offset scaled by how far the body has
 *  stretched on that axis since the proxy was made (MakeHuman's proxy.getCoords). */
export function fitProxy(p: ProxyData, body: Shaped): Float32Array {
  const pos = body.pos;
  const ax = (k: "x" | "y" | "z", c: number) => {
    const s = p.scale[k];
    return s ? Math.abs(pos[s[0] * 3 + c] - pos[s[1] * 3 + c]) / s[2] : 1;
  };
  const sx = ax("x", 0), sy = ax("y", 1), sz = ax("z", 2);
  const n = p.refs.length / 3, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = p.refs[i * 3] * 3, b = p.refs[i * 3 + 1] * 3, c = p.refs[i * 3 + 2] * 3;
    const wa = p.w[i * 3], wb = p.w[i * 3 + 1], wc = p.w[i * 3 + 2];
    for (let k = 0; k < 3; k++) out[i * 3 + k] = wa * pos[a + k] + wb * pos[b + k] + wc * pos[c + k];
    out[i * 3] += p.off[i * 3] * sx; out[i * 3 + 1] += p.off[i * 3 + 1] * sy; out[i * 3 + 2] += p.off[i * 3 + 2] * sz;
  }
  return out;
}

/** The skin texture that suits her: her age band, her strongest ancestry, her sex. */
export function skinFor(s: HumanShape): string {
  // A beauty keeps the younger skin longer; a plain woman wears an older one early.
  const age = s.age - (s.beauty ?? 0) * 12;
  const band = age < 35 ? "young" : age < 55 ? "middleage" : "old";
  const eth = s.african >= s.asian && s.african >= s.caucasian ? "african" : s.asian >= s.caucasian ? "asian" : "caucasian";
  return `${band}_${eth}_${s.gender < 0.5 ? "female" : "male"}`;
}

/** Normals smoothed over the proxy's own vertices, so a UV seam doesn't show as a crease. */
export function weldedNormals(pos: Float32Array, index: ArrayLike<number>, weld: ArrayLike<number>, out: Float32Array) {
  let n = 0;
  for (let i = 0; i < weld.length; i++) n = Math.max(n, weld[i] + 1);
  const acc = new Float32Array(n * 3);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const r of [index[t], index[t + 1], index[t + 2]]) { const k = weld[r] * 3; acc[k] += nx; acc[k + 1] += ny; acc[k + 2] += nz; }
  }
  for (let i = 0; i < weld.length; i++) {
    const k = weld[i] * 3, x = acc[k], y = acc[k + 1], z = acc[k + 2], l = Math.hypot(x, y, z) || 1;
    out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
}
