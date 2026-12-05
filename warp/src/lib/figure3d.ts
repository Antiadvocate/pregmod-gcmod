/**
 * THE STAGE HER BODY STANDS ON. One three.js scene with a MakeHuman body (lib/mh) in it: skin, eyes,
 * brows, lashes, hair, genitals and clothes, lit like a portrait — a warm key, a soft fill from the
 * room, a cool rim to lift her off the dark. The meshes are built once and reshaped in place, so a
 * new shape is a rewrite of one position buffer, not a rebuild.
 *
 * Two things use it: views/HumanView, a live canvas you can turn her around in, and lib/portraits,
 * which keeps one stage off-screen and photographs everyone in turn, so a roster of forty is
 * forty pictures and one WebGL context, not forty (a phone gives a page about sixteen).
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { fitProxy, loadHuman, loadProxy, scatter, shapeHuman, skinFor, weldedNormals, type HumanData, type HumanShape, type ProxyData, type Shaped } from "./mh";

export interface Look {
  hair?: string;        // proxy id, e.g. "hair-long01"
  hairColor?: string;   // css colour
  eyebrows?: string;
  eyelashes?: string;
  skin?: string;        // skin id; defaults to skinFor(shape)
  /** Multiplies the skin texture (linear RGB), to bring it to her exact tone. */
  skinTint?: [number, number, number];
  eyes?: string;        // eye colour id, e.g. "brown"
  body?: string;        // a body proxy that replaces the plain body, e.g. "body-vulva" or "body-cock"
  genitals?: string[];  // proxy ids drawn in her own skin, e.g. ["genitals-labia-medium"]
  clothes?: string;     // proxy id, e.g. "clothes-female_casualsuit01"
}

export type Framing = "face" | "bust" | "hips" | "full";

const texLoader = new THREE.TextureLoader();
const texCache = new Map<string, { t: THREE.Texture; ready: Promise<void> }>();
function tex(url: string): { t: THREE.Texture; ready: Promise<void> } {
  let e = texCache.get(url);
  if (!e) {
    let done!: () => void;
    const ready = new Promise<void>((res) => (done = res));
    const t = texLoader.load(url, () => done(), undefined, () => done());
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    e = { t, ready };
    texCache.set(url, e);
  }
  return e;
}

export class FigureStage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 200);
  human?: HumanData;
  body?: THREE.Mesh;
  eyes?: THREE.Mesh;
  skin?: THREE.MeshPhysicalMaterial;
  proxies = new Map<string, THREE.Mesh>();
  shaped?: Shaped;
  shape?: HumanShape;
  private pmrem: THREE.PMREMGenerator;
  private hidden = new Set<number>();

  constructor(canvas?: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.7;
    const key = new THREE.DirectionalLight(0xfff1e6, 2.2); key.position.set(-6, 14, 12);
    const rim = new THREE.DirectionalLight(0xa8c4ff, 2.2); rim.position.set(8, 10, -10);
    const under = new THREE.DirectionalLight(0xffd8c8, 0.3); under.position.set(0, -6, 8);
    this.scene.add(key, rim, under);
  }

  /** Loads the body once (shared across stages) and builds her meshes. */
  async init(): Promise<void> {
    const human = (this.human = await loadHuman());
    this.skin = new THREE.MeshPhysicalMaterial({
      roughness: 0.52, metalness: 0, sheen: 0.18, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffd6c8),
      specularIntensity: 0.45, specularColor: new THREE.Color(0xfff0e8),
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(human.body.renderToBase.length * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(human.body.renderToBase.length * 3), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(human.body.uv, 2));
    g.setIndex(new THREE.BufferAttribute(human.body.index, 1));
    this.body = new THREE.Mesh(g, this.skin);
    const eg = new THREE.BufferGeometry();
    eg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(human.eyes.renderToBase.length * 3), 3));
    eg.setAttribute("uv", new THREE.BufferAttribute(human.eyes.uv, 2));
    eg.setIndex(new THREE.BufferAttribute(human.eyes.index, 1));
    this.eyes = new THREE.Mesh(eg, new THREE.MeshPhysicalMaterial({ map: tex("./mh/eyes/brown.webp").t, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 }));
    this.scene.add(this.body, this.eyes);
  }

  setSize(w: number, h: number, dpr = Math.min(window.devicePixelRatio || 1, 2)) {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  setShape(shape: HumanShape) {
    const human = this.human!;
    this.shape = shape;
    const shaped = (this.shaped = shapeHuman(human, shape));
    const g = this.body!.geometry;
    scatter(shaped.pos, human.body.renderToBase, g.getAttribute("position").array as Float32Array);
    scatter(shaped.nrm, human.body.renderToBase, g.getAttribute("normal").array as Float32Array);
    g.getAttribute("position").needsUpdate = true; g.getAttribute("normal").needsUpdate = true;
    g.computeBoundingSphere();
    const eg = this.eyes!.geometry;
    scatter(shaped.pos, human.eyes.renderToBase, eg.getAttribute("position").array as Float32Array);
    eg.getAttribute("position").needsUpdate = true; eg.computeVertexNormals(); eg.computeBoundingSphere();
    for (const [, mesh] of this.proxies) refit(mesh, shaped, shape);
    // Beauty reads in the skin as well as the bones: a smoother, more even sheen.
    const b = shape.beauty ?? 0;
    this.skin!.roughness = 0.52 - 0.07 * b; this.skin!.sheen = 0.18 + 0.06 * b;
  }

  /** Where the camera stands for each framing. Returns the point it looks at. */
  frame(framing: Framing, turn = 0): THREE.Vector3 {
    const top = this.shaped?.top ?? 16.6;
    const target =
      framing === "face" ? new THREE.Vector3(0, top - 1.25, 0)
        : framing === "bust" ? new THREE.Vector3(0, top - 2.6, 0)
          : framing === "hips" ? new THREE.Vector3(0, top * 0.5, 0)
            : new THREE.Vector3(0, top / 2, 0);
    // The span is how much of her height shows; the picture must also be wide enough for her
    // width at that framing (arms out in the rest pose make the full figure about half as wide as tall).
    const span = framing === "face" ? 3.4 : framing === "bust" ? 6.2 : framing === "hips" ? top * 0.32 : top * 1.08;
    const wide = framing === "full" ? 0.56 : framing === "hips" ? 1.1 : 0.85;
    const dist = (span * Math.max(1, wide / Math.max(0.05, this.camera.aspect))) / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const side = framing === "face" || framing === "bust" ? -0.22 : 0;
    const a = Math.atan2(side, 1) + turn;
    this.camera.position.set(Math.sin(a) * dist, target.y + (framing === "face" ? 0.25 : framing === "full" ? 0.6 : 0.15), Math.cos(a) * dist);
    this.camera.lookAt(target);
    return target;
  }

  /** Puts the look on her; resolves once every texture and mesh it needs has arrived. */
  async setLook(look: Look): Promise<void> {
    const shape = this.shape!;
    const waits: Promise<unknown>[] = [];
    const skin = look.skin ?? skinFor(shape);
    const st = tex(`./mh/skins/${skin}.webp`);
    waits.push(st.ready);
    if (this.skin!.map !== st.t) { this.skin!.map = st.t; this.skin!.needsUpdate = true; }
    const [r, g, b] = look.skinTint ?? [1, 1, 1];
    this.skin!.color.setRGB(r, g, b, THREE.LinearSRGBColorSpace);
    const et = tex(`./mh/eyes/${look.eyes ?? "brown"}.webp`);
    waits.push(et.ready);
    const em = this.eyes!.material as THREE.MeshPhysicalMaterial;
    if (em.map !== et.t) { em.map = et.t; em.needsUpdate = true; }

    const want = [look.hair, look.eyebrows, look.eyelashes, look.body, look.clothes, ...(look.genitals ?? [])].filter((x): x is string => !!x);
    for (const [id, mesh] of this.proxies) if (!want.includes(id)) { this.scene.remove(mesh); mesh.geometry.dispose(); this.proxies.delete(id); }
    const added = await Promise.all(want.filter((id) => !this.proxies.has(id)).map((id) => loadProxy(id).then((p) => ({ id, p })).catch(() => null)));
    for (const a of added) {
      if (!a || this.proxies.has(a.id)) continue;
      const mesh = proxyMesh(a.p, this.skin!);
      if (this.shaped) refit(mesh, this.shaped, this.shape!);
      this.scene.add(mesh);
      this.proxies.set(a.id, mesh);
      if (a.p.texture) waits.push(tex(a.p.texture).ready);
    }
    // A replacement body hides the plain one; clothes hide the skin under them so it can't show through.
    this.body!.visible = !look.body || !this.proxies.has(look.body);
    this.hide(look.clothes ? this.proxies.get(look.clothes)?.userData.proxy as ProxyData | undefined : undefined);
    for (const [, mesh] of this.proxies) tint(mesh, look.hairColor);
    await Promise.all(waits);
  }

  /** Drop the triangles of her skin that a garment covers (its delete list, in base vertices). */
  private hide(garment: ProxyData | undefined) {
    const del = new Set<number>(garment?.del ?? []);
    const key = [...del].length;
    if (key === this.hidden.size && [...del].every((v) => this.hidden.has(v))) return;
    this.hidden = del;
    const human = this.human!;
    const cut = (index: ArrayLike<number>, base: (i: number) => number) => {
      if (!del.size) return Array.from(index);
      const out: number[] = [];
      for (let t = 0; t < index.length; t += 3) {
        const a = index[t], b = index[t + 1], c = index[t + 2];
        if (del.has(base(a)) || del.has(base(b)) || del.has(base(c))) continue;
        out.push(a, b, c);
      }
      return out;
    };
    const g = this.body!.geometry;
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(cut(human.body.index, (i) => human.body.renderToBase[i])), 1));
    for (const [, mesh] of this.proxies) {
      const p = mesh.userData.proxy as ProxyData;
      if (p.kind !== "body") continue;
      // A body proxy's own vertices are pinned to base vertices: hide the ones the garment hides.
      mesh.geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(cut(p.index, (i) => p.refs[i * 3])), 1));
    }
  }

  render() { this.renderer.render(this.scene, this.camera); }

  dispose() {
    for (const [, mesh] of this.proxies) mesh.geometry.dispose();
    this.body?.geometry.dispose(); this.eyes?.geometry.dispose();
    this.pmrem.dispose(); this.renderer.dispose();
  }
}

function proxyMesh(p: ProxyData, skin: THREE.Material): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p.refs.length), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(p.uv, 2));
  g.setIndex(new THREE.BufferAttribute(p.index, 1));
  if (p.kind === "genitals" || p.kind === "body") {
    if (p.weld) g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(p.refs.length), 3));
    // Her own skin: the meshes' UVs land on the part of the skin texture painted for them.
    const mesh = new THREE.Mesh(g, skin);
    mesh.userData.proxy = p;
    return mesh;
  }
  if (p.kind === "clothes") {
    if (p.weld) g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(p.refs.length), 3));
    const mesh = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ map: p.texture ? tex(p.texture).t : null, roughness: 0.8, sheen: 0.3, sheenRoughness: 0.6, side: THREE.DoubleSide }));
    mesh.userData.proxy = p;
    mesh.renderOrder = 1;
    return mesh;
  }
  const hair = p.kind === "hair";
  const map = p.texture ? tex(p.texture).t : null;
  // Hair is cards with soft alpha: a solid pass writes depth where the strands are thick, then a
  // blended pass on top draws the wisps, so the edges are soft without the cards sorting wrong.
  // Brows and lashes are small enough to blend in one pass.
  const mat = new THREE.MeshPhysicalMaterial({
    map, side: THREE.DoubleSide,
    alphaTest: hair ? 0.55 : 0.02, transparent: !hair, depthWrite: hair,
    roughness: hair ? 0.6 : 0.85, sheen: hair ? 0.25 : 0, sheenRoughness: 0.4,
    color: p.kind === "eyelashes" ? 0x1a1411 : 0xffffff,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.userData.proxy = p;
  mesh.renderOrder = hair ? 2 : 3;
  if (hair) {
    const soft = new THREE.Mesh(g, mat.clone());
    Object.assign(soft.material, { alphaTest: 0.04, transparent: true, depthWrite: false });
    soft.renderOrder = 4;
    mesh.add(soft);
  }
  return mesh;
}

function refit(mesh: THREE.Mesh, shaped: Shaped, shape: HumanShape) {
  const p = mesh.userData.proxy as ProxyData;
  const pos = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
  const fitted = fitProxy(p, shaped);
  if (p.id === "body-cock") sizeCock(fitted, p, shape);
  (pos.array as Float32Array).set(fitted);
  pos.needsUpdate = true;
  const nrm = mesh.geometry.getAttribute("normal") as THREE.BufferAttribute | undefined;
  if (p.weld && nrm) { weldedNormals(fitted, p.index, p.weld, nrm.array as Float32Array); nrm.needsUpdate = true; }
  else mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingSphere();
}

/** The cock mesh is one big erection (Slayer227's, about 28 cm), pointing straight out. This bends
 *  and sizes it in place: the shaft is laid along a curve that droops when she's soft, the balls
 *  swing on their own slider, and the ring where it meets the body never moves, so it stays joined. */
function sizeCock(v: Float32Array, p: ProxyData, s: HumanShape) {
  const n = v.length / 3;
  // The body's own vertices are pinned (one reference, full weight); the cock is what isn't.
  const loose: number[] = [];
  for (let i = 0; i < n; i++) if (p.w[i * 3] !== 1 || p.off[i * 3] || p.off[i * 3 + 1] || p.off[i * 3 + 2]) loose.push(i);
  if (!loose.length) return;
  let z0 = Infinity, z1 = -Infinity;
  for (const i of loose) { z0 = Math.min(z0, v[i * 3 + 2]); z1 = Math.max(z1, v[i * 3 + 2]); }
  const L = z1 - z0;
  // The shaft's line and radius, read off its far half.
  let ys = 0, xs = 0, r = 0, k = 0;
  for (const i of loose) if (v[i * 3 + 2] > z0 + 0.6 * L) { ys += v[i * 3 + 1]; xs += v[i * 3]; k++; }
  ys /= k; xs /= k;
  for (const i of loose) if (v[i * 3 + 2] > z0 + 0.6 * L) r = Math.max(r, Math.abs(v[i * 3] - xs));
  // The balls: what hangs well below the shaft near the root. Their centre, for scaling about.
  const ballness = (y: number, z: number) => smooth(ys - 1.0 * r, ys - 2.0 * r, y) * (1 - smooth(z0 + 0.35 * L, z0 + 0.55 * L, z));
  let bx = 0, by = 0, bz = 0, bw = 0;
  for (const i of loose) { const w = ballness(v[i * 3 + 1], v[i * 3 + 2]); bx += v[i * 3] * w; by += v[i * 3 + 1] * w; bz += v[i * 3 + 2] * w; bw += w; }
  if (bw) { bx /= bw; by /= bw; bz /= bw; }

  const hard = clamp01(s.erection ?? 1);
  // 28 cm down to a believable 15 at the middle of the slider, softer ones shorter and a touch thicker.
  const len = 0.55 * (1 + 0.5 * s.penisLength) * (0.86 + 0.14 * hard);
  const girth = 0.62 * (1 + 0.35 * s.penisGirth) * (1.08 - 0.08 * hard);
  const balls = 0.75 * (1 + 0.45 * s.balls);
  // Soft, the shaft leaves the body level and turns down through most of a right angle.
  const droop = (1 - hard) * 1.4 + hard * -0.12;
  const bendEnd = 0.45; // fraction of the (new) length over which the turn happens
  for (const i of loose) {
    const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2];
    const t = z - z0, u = y - ys, w = x - xs;
    // Pin the ring at the body: everything eases in over the first eighth of the length.
    const fix = smooth(0, 0.12 * L, t);
    // The shaft: along the curve, angle growing with distance.
    const T = t * (1 + (len - 1) * fix);
    const g = 1 + (girth - 1) * fix;
    const turn = (q: number) => droop * Math.min(1, q / (bendEnd * L * len || 1));
    // Integrate the curve in a few steps (cheap; it's a few hundred vertices).
    let cy = 0, cz = 0;
    const steps = 6, dq = T / steps;
    for (let j = 0; j < steps; j++) { const ang = turn((j + 0.5) * dq); cy -= Math.sin(ang) * dq; cz += Math.cos(ang) * dq; }
    const ang = turn(T);
    const sy = ys + cy + u * g * Math.cos(ang), sz = z0 + cz + u * g * Math.sin(ang), sx = xs + w * g;
    // The balls: scaled about their centre, and a little lower when they're big.
    const bb = ballness(y, z) * fix;
    const gx = bx + (x - bx) * balls, gy = by + (y - by) * balls - (balls - 0.75) * r * 0.6, gz = bz + (z - bz) * balls;
    v[i * 3] = sx * (1 - bb) + gx * bb; v[i * 3 + 1] = sy * (1 - bb) + gy * bb; v[i * 3 + 2] = sz * (1 - bb) + gz * bb;
  }
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
function smooth(a: number, b: number, x: number) { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }

function tint(mesh: THREE.Mesh, color?: string) {
  const p = mesh.userData.proxy as ProxyData;
  if (p.kind !== "hair" && p.kind !== "eyebrows") return;
  for (const o of [mesh, ...mesh.children] as THREE.Mesh[]) {
    const m = o.material as THREE.MeshPhysicalMaterial;
    m.color.set(color ?? "#3b2a20");
    if (p.kind === "eyebrows") m.color.multiplyScalar(0.75);
    m.sheenColor.copy(m.color).lerp(new THREE.Color(0xffffff), 0.35);
  }
}
