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
import { fitProxy, loadHuman, loadProxy, scatter, shapeHuman, skinFor, type HumanData, type HumanShape, type ProxyData, type Shaped } from "../lib/mh";

export interface Look {
  hair?: string;        // proxy id, e.g. "hair-long01"
  hairColor?: string;   // css colour
  eyebrows?: string;
  eyelashes?: string;
  skin?: string;        // skin id; defaults to skinFor(shape)
  eyes?: string;        // eye colour id, e.g. "brown"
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
  framing?: "face" | "full";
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
    for (const [, mesh] of w.proxies) refit(mesh, shaped);
    stats.current.shapeMs = Math.round(performance.now() - t);
    // Frame her: the face fills a portrait; the whole of her fits a full view.
    const top = shaped.top;
    const target = framing === "face" ? new THREE.Vector3(0, top - 1.25, 0) : new THREE.Vector3(0, top / 2, 0);
    const span = framing === "face" ? 3.4 : top * 1.12;
    const dist = span / 2 / Math.tan(THREE.MathUtils.degToRad(w.camera.fov / 2));
    if (!w.controls || !w.camera.userData.framed || w.camera.userData.framed !== framing) {
      w.camera.position.set(framing === "face" ? -dist * 0.22 : 0, target.y + (framing === "face" ? 0.25 : 0.6), dist);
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
    const em = w.eyes.material as THREE.MeshPhysicalMaterial;
    const emap = tex(`./mh/eyes/${look.eyes ?? "brown"}.webp`);
    if (em.map !== emap) { em.map = emap; em.needsUpdate = true; }
  }, [ready, look.skin, look.eyes, shape]);

  useEffect(() => {
    const w = world.current;
    if (!ready || !w) return;
    let dead = false;
    const want = [look.hair, look.eyebrows, look.eyelashes].filter((x): x is string => !!x);
    for (const [id, mesh] of w.proxies) if (!want.includes(id)) { w.scene.remove(mesh, ...mesh.children); mesh.geometry.dispose(); w.proxies.delete(id); }
    for (const id of want) {
      if (w.proxies.has(id)) continue;
      void loadProxy(id).then((p) => {
        if (dead || !world.current || world.current.proxies.has(id)) return;
        const mesh = proxyMesh(p);
        if (world.current.shaped) refit(mesh, world.current.shaped);
        world.current.scene.add(mesh);
        world.current.proxies.set(id, mesh);
        tint(mesh, look.hairColor);
      });
    }
    for (const [, mesh] of w.proxies) tint(mesh, look.hairColor);
    return () => { dead = true; };
  }, [ready, look.hair, look.eyebrows, look.eyelashes, look.hairColor]);

  return <div ref={host} className={className} style={{ width: "100%", height: "100%", position: "relative", touchAction: orbit ? "none" : undefined }} />;
}

function proxyMesh(p: ProxyData): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p.refs.length), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(p.uv, 2));
  g.setIndex(new THREE.BufferAttribute(p.index, 1));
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

function refit(mesh: THREE.Mesh, shaped: Shaped) {
  const p = mesh.userData.proxy as ProxyData;
  const pos = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
  (pos.array as Float32Array).set(fitProxy(p, shaped));
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingSphere();
}

function tint(mesh: THREE.Mesh, color?: string) {
  const p = mesh.userData.proxy as ProxyData;
  if (p.kind === "eyelashes") return;
  for (const o of [mesh, ...mesh.children] as THREE.Mesh[]) {
    const m = o.material as THREE.MeshPhysicalMaterial;
    m.color.set(color ?? "#3b2a20");
    if (p.kind === "eyebrows") m.color.multiplyScalar(0.75);
    m.sheenColor.copy(m.color).lerp(new THREE.Color(0xffffff), 0.35);
  }
}
