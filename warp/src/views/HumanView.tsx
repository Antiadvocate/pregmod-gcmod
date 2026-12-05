/**
 * HER, IN THREE DIMENSIONS. Draws a MakeHuman body (lib/mh) with skin, eyes, brows, lashes and hair,
 * lit like a portrait: a warm key, a soft fill from the room, and a cool rim to lift her off the
 * dark. `framing` puts the camera on her face or her whole figure; `orbit` lets you turn her.
 *
 * The meshes are built once and reshaped in place when `shape` changes, so dragging a slider is a
 * rewrite of one position buffer, not a rebuild.
 */
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { fitProxy, loadHuman, loadProxy, scatter, shapeHuman, skinFor, weldedNormals, type HumanData, type HumanShape, type ProxyData, type Shaped } from "../lib/mh";

export interface Look {
  hair?: string;        // proxy id, e.g. "hair-long01"
  hairColor?: string;   // css colour
  eyebrows?: string;
  eyelashes?: string;
  skin?: string;        // skin id; defaults to skinFor(shape)
  eyes?: string;        // eye colour id, e.g. "brown"
  body?: string;        // a body proxy that replaces the plain body, e.g. "body-vulva" or "body-cock"
  genitals?: string[];  // proxy ids drawn in her own skin, e.g. ["genitals-labia-medium"]
}

export interface Stats { loadMs: number; shapeMs: number; fps: number }

const texLoader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();
function tex(url: string, srgb = true) {
  let t = texCache.get(url);
  if (!t) {
    t = texLoader.load(url);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texCache.set(url, t);
  }
  return t;
}

export default function HumanView({ shape, look, framing = "face", orbit = false, className, onStats }: {
  shape: HumanShape;
  look: Look;
  framing?: "face" | "hips" | "full";
  orbit?: boolean;
  className?: string;
  onStats?: (s: Stats) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<{
    renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls?: OrbitControls;
    body: THREE.Mesh; eyes: THREE.Mesh; proxies: Map<string, THREE.Mesh>; human: HumanData; shaped?: Shaped; frames: number; t0: number;
  } | null>(null);
  const [ready, setReady] = useState(false);
  const stats = useRef<Stats>({ loadMs: 0, shapeMs: 0, fps: 0 });
  const shapeRef = useRef(shape);
  shapeRef.current = shape;

  // ── the stage, once ─────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    const el = host.current!;
    let dead = false;
    const t0 = performance.now();
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.7;
    const key = new THREE.DirectionalLight(0xfff1e6, 2.2); key.position.set(-6, 14, 12); scene.add(key);
    const rim = new THREE.DirectionalLight(0xa8c4ff, 2.2); rim.position.set(8, 10, -10); scene.add(rim);
    const under = new THREE.DirectionalLight(0xffd8c8, 0.3); under.position.set(0, -6, 8); scene.add(under);
    const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 200);

    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const w = world.current;
      if (!w) return;
      w.controls?.update();
      renderer.render(scene, camera);
      w.frames++;
      const now = performance.now();
      if (now - w.t0 > 1000) { stats.current.fps = Math.round((w.frames * 1000) / (now - w.t0)); w.frames = 0; w.t0 = now; onStats?.({ ...stats.current }); }
    };
    const resize = () => {
      const { width, height } = el.getBoundingClientRect();
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = "100%"; renderer.domElement.style.height = "100%";
      camera.aspect = width / Math.max(1, height); camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(el);

    loadHuman().then(async (human) => {
      if (dead) return;
      stats.current.loadMs = Math.round(performance.now() - t0);
      const skinMat = new THREE.MeshPhysicalMaterial({
        roughness: 0.52, metalness: 0, sheen: 0.18, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffd6c8),
        specularIntensity: 0.45, specularColor: new THREE.Color(0xfff0e8),
      });
      const bodyGeo = new THREE.BufferGeometry();
      bodyGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(human.body.renderToBase.length * 3), 3));
      bodyGeo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(human.body.renderToBase.length * 3), 3));
      bodyGeo.setAttribute("uv", new THREE.BufferAttribute(human.body.uv, 2));
      bodyGeo.setIndex(new THREE.BufferAttribute(human.body.index, 1));
      const body = new THREE.Mesh(bodyGeo, skinMat);
      const eyeGeo = new THREE.BufferGeometry();
      eyeGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(human.eyes.renderToBase.length * 3), 3));
      eyeGeo.setAttribute("uv", new THREE.BufferAttribute(human.eyes.uv, 2));
      eyeGeo.setIndex(new THREE.BufferAttribute(human.eyes.index, 1));
      const eyes = new THREE.Mesh(eyeGeo, new THREE.MeshPhysicalMaterial({ map: tex("./mh/eyes/brown.webp"), roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 }));
      scene.add(body, eyes);
      let controls: OrbitControls | undefined;
      if (orbit) { controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.enablePan = false; }
      world.current = { renderer, scene, camera, controls, body, eyes, proxies: new Map(), human, frames: 0, t0: performance.now() };
      resize();
      setReady(true);
      raf = requestAnimationFrame(loop);
    });
    return () => {
      dead = true; cancelAnimationFrame(raf); ro.disconnect();
      world.current?.controls?.dispose();
      renderer.dispose(); pmrem.dispose(); el.removeChild(renderer.domElement);
      world.current = null;
    };
    // The stage is built once; orbit is fixed for a view's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── her shape ───────────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    const w = world.current;
    if (!ready || !w) return;
    const t = performance.now();
    const shaped = shapeHuman(w.human, shape);
    w.shaped = shaped;
    const g = w.body.geometry;
    scatter(shaped.pos, w.human.body.renderToBase, g.getAttribute("position").array as Float32Array);
    scatter(shaped.nrm, w.human.body.renderToBase, g.getAttribute("normal").array as Float32Array);
    g.getAttribute("position").needsUpdate = true; g.getAttribute("normal").needsUpdate = true;
    g.computeBoundingSphere();
    const eg = w.eyes.geometry;
    scatter(shaped.pos, w.human.eyes.renderToBase, eg.getAttribute("position").array as Float32Array);
    eg.getAttribute("position").needsUpdate = true; eg.computeVertexNormals(); eg.computeBoundingSphere();
    for (const [, mesh] of w.proxies) refit(mesh, shaped, shape);
    stats.current.shapeMs = Math.round(performance.now() - t);
    // Frame her: the face fills a portrait; the whole of her fits a full view.
    const top = shaped.top;
    const target = framing === "face" ? new THREE.Vector3(0, top - 1.25, 0) : framing === "hips" ? new THREE.Vector3(0, top * 0.5, 0) : new THREE.Vector3(0, top / 2, 0);
    const span = framing === "face" ? 3.4 : framing === "hips" ? top * 0.32 : top * 1.12;
    const dist = span / 2 / Math.tan(THREE.MathUtils.degToRad(w.camera.fov / 2));
    if (!w.controls || !w.camera.userData.framed || w.camera.userData.framed !== framing) {
      w.camera.position.set(framing === "face" ? -dist * 0.22 : 0, target.y + (framing === "face" ? 0.25 : framing === "hips" ? 0 : 0.6), dist);
      w.camera.userData.framed = framing;
    }
    w.camera.lookAt(target);
    w.controls?.target.copy(target);
  }, [ready, shape, framing]);

  // ── what she looks like on the surface ──────────────────────────────────────────────────────
  useEffect(() => {
    const w = world.current;
    if (!ready || !w) return;
    const skin = look.skin ?? skinFor(shape);
    const m = w.body.material as THREE.MeshPhysicalMaterial;
    const map = tex(`./mh/skins/${skin}.webp`);
    if (m.map !== map) { m.map = map; m.needsUpdate = true; }
    // Beauty reads in the skin as well as the bones: a smoother, more even sheen.
    const b = shape.beauty ?? 0;
    m.roughness = 0.52 - 0.07 * b; m.sheen = 0.18 + 0.06 * b;
    const em = w.eyes.material as THREE.MeshPhysicalMaterial;
    const emap = tex(`./mh/eyes/${look.eyes ?? "brown"}.webp`);
    if (em.map !== emap) { em.map = emap; em.needsUpdate = true; }
  }, [ready, look.skin, look.eyes, shape]);

  useEffect(() => {
    const w = world.current;
    if (!ready || !w) return;
    let dead = false;
    const want = [look.hair, look.eyebrows, look.eyelashes, look.body, ...(look.genitals ?? [])].filter((x): x is string => !!x);
    // The plain body stays until a replacement has loaded, so she never blinks out.
    if (!look.body) w.body.visible = true;
    for (const [id, mesh] of w.proxies) if (!want.includes(id)) { w.scene.remove(mesh, ...mesh.children); mesh.geometry.dispose(); w.proxies.delete(id); }
    for (const id of want) {
      if (w.proxies.has(id)) continue;
      void loadProxy(id).then((p) => {
        if (dead || !world.current || world.current.proxies.has(id)) return;
        const mesh = proxyMesh(p, world.current.body.material as THREE.Material);
        if (world.current.shaped) refit(mesh, world.current.shaped, shapeRef.current);
        world.current.scene.add(mesh);
        world.current.proxies.set(id, mesh);
        if (p.kind === "body") world.current.body.visible = false;
        tint(mesh, look.hairColor);
      });
    }
    for (const [, mesh] of w.proxies) tint(mesh, look.hairColor);
    return () => { dead = true; };
  }, [ready, look.hair, look.eyebrows, look.eyelashes, look.hairColor, look.body, (look.genitals ?? []).join()]);

  return <div ref={host} className={className} style={{ width: "100%", height: "100%", position: "relative", touchAction: orbit ? "none" : undefined }} />;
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
  const hair = p.kind === "hair";
  const map = p.texture ? tex(p.texture) : null;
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
  if (p.weld && nrm) { weldedNormals(fitted, mesh.geometry.index!.array, p.weld, nrm.array as Float32Array); nrm.needsUpdate = true; }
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
  if (p.kind === "eyelashes" || p.kind === "genitals" || p.kind === "body") return;
  for (const o of [mesh, ...mesh.children] as THREE.Mesh[]) {
    const m = o.material as THREE.MeshPhysicalMaterial;
    m.color.set(color ?? "#3b2a20");
    if (p.kind === "eyebrows") m.color.multiplyScalar(0.75);
    m.sheenColor.copy(m.color).lerp(new THREE.Color(0xffffff), 0.35);
  }
}
