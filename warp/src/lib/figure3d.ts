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
import { expressionRows, jointPositions, loadPoses, loadRig, proxyWeights, qmul, type PoseLib, type Quat, type RigData } from "./mhrig";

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
  /** Proxy ids, worn together, e.g. ["clothes-c-satin_top", "clothes-c-satin_bottom", "clothes-c-stockings01"]. */
  clothes?: string[];
}

export type Framing = "face" | "bust" | "hips" | "full" | "feet" | "feetSide";

/** What her body is doing: a pose from the library (lib/mhrig), a face, and small turns on top
 *  (breath, sway, a blink) by bone name, each a quaternion in world-aligned axes. */
export interface Posture {
  pose?: string;
  /** A named expression from the library, or face pose units and their weights (lib/face3d). */
  expression?: string | Record<string, number>;
}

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
  rig?: RigData;
  lib?: PoseLib;
  bones: THREE.Bone[] = [];
  skeleton?: THREE.Skeleton;
  /** Her posed extent and where her head is, for the camera. */
  bounds = new THREE.Box3();
  headAt = new THREE.Vector3();
  private rest: THREE.Vector3[] = [];
  private posture: Posture = {};
  private poseQ = new Map<number, Quat>();
  private exprQ = new Map<number, Quat>();
  private lift = 0;
  /** A pose change, eased in on a live stage: where the bones were, and when it started. */
  private from?: { q: Map<number, Quat>; lift: number; at: number };
  /** Ease pose changes over this many ms (0: jump, as a photograph should). */
  fadeMs = 0;
  private joints?: Float32Array;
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
    const [human, rig, lib] = await Promise.all([loadHuman(), loadRig(), loadPoses()]);
    this.human = human; this.rig = rig; this.lib = lib;
    // The bones: no rest rotation, only where each one's head sits (set per shape in setShape).
    this.bones = rig.bones.map((n) => Object.assign(new THREE.Bone(), { name: n }));
    rig.parents.forEach((p, i) => (p < 0 ? this.scene.add(this.bones[i]) : this.bones[p].add(this.bones[i])));
    this.rest = this.bones.map(() => new THREE.Vector3());
    this.skeleton = new THREE.Skeleton(this.bones);
    this.skin = new THREE.MeshPhysicalMaterial({
      roughness: 0.52, metalness: 0, sheen: 0.18, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffd6c8),
      specularIntensity: 0.45, specularColor: new THREE.Color(0xfff0e8),
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(human.body.renderToBase.length * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(human.body.renderToBase.length * 3), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(human.body.uv, 2));
    g.setIndex(new THREE.BufferAttribute(human.body.index, 1));
    skinFromBase(g, rig, human.body.renderToBase);
    this.body = this.skinned(g, this.skin);
    const eg = new THREE.BufferGeometry();
    eg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(human.eyes.renderToBase.length * 3), 3));
    eg.setAttribute("uv", new THREE.BufferAttribute(human.eyes.uv, 2));
    eg.setIndex(new THREE.BufferAttribute(human.eyes.index, 1));
    skinFromBase(eg, rig, human.eyes.renderToBase);
    this.eyes = this.skinned(eg, new THREE.MeshPhysicalMaterial({ map: tex("./mh/eyes/brown.webp").t, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 }));
    this.scene.add(this.body, this.eyes);
  }

  /** A mesh that moves with her bones. Bound at the origin, so its bind matrix is the identity. */
  skinned(g: THREE.BufferGeometry, m: THREE.Material): THREE.SkinnedMesh {
    const mesh = new THREE.SkinnedMesh(g, m);
    mesh.bind(this.skeleton!, new THREE.Matrix4());
    // Bounds of a posed body aren't the rest bounds; she's small enough never to need culling.
    mesh.frustumCulled = false;
    return mesh;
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
    // The skeleton of this shape, in rest, then whatever she was doing.
    const joints = (this.joints = jointPositions(this.rig!, shaped.pos));
    const rig = this.rig!;
    rig.heads.forEach((j, i) => this.rest[i].set(joints[j * 3], joints[j * 3 + 1], joints[j * 3 + 2]));
    this.bones.forEach((b, i) => {
      const p = rig.parents[i];
      b.position.copy(this.rest[i]);
      if (p >= 0) b.position.sub(this.rest[p]);
      b.quaternion.identity();
      b.scale.setScalar(1);
    });
    this.bones[0].updateMatrixWorld(true);
    this.skeleton!.calculateInverses();
    this.applyPosture();
    // Beauty reads in the skin as well as the bones: a smoother, more even sheen.
    const b = shape.beauty ?? 0;
    this.skin!.roughness = 0.52 - 0.07 * b; this.skin!.sheen = 0.18 + 0.06 * b;
  }

  /** What she's doing: a pose and a face. Grounds her (feet, knees or seat on the floor). */
  setPosture(p: Posture) {
    const same = p.pose === this.posture.pose && JSON.stringify(p.expression) === JSON.stringify(this.posture.expression);
    if (this.fadeMs && this.shaped && p.pose !== this.posture.pose) this.from = { q: new Map(this.bones.map((b, i) => [i, [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w] as Quat])), lift: this.lift, at: performance.now() };
    this.posture = p;
    if (!same && this.shaped) this.applyPosture();
  }

  /** One frame of a live figure: small turns on top of the pose (by bone index) and a face. */
  live(turns: Map<number, Quat>, face?: Record<string, number>) {
    if (!this.shaped) return;
    if (face) this.exprQ = expressionRows(this.lib!, face);
    this.moveBones(turns);
  }

  private applyPosture() {
    const lib = this.lib!;
    this.poseQ = new Map((lib.poses[this.posture.pose ?? ""] ?? []).map(([b, x, y, z, w]) => [b, [x, y, z, w] as Quat]));
    const e = this.posture.expression;
    this.exprQ = expressionRows(lib, typeof e === "string" ? lib.expressions[e] ?? {} : e ?? {});
    // Ground and measure the pose she's going to, not the blend on the way there.
    const from = this.from;
    this.from = undefined;
    this.lift = 0;
    this.moveBones();
    // Ground her: the lowest point of the posed body on the floor.
    const human = this.human!, r2b = human.body.renderToBase;
    const v = new THREE.Vector3();
    this.bounds.makeEmpty();
    for (let i = 0; i < r2b.length; i += 5) this.bounds.expandByPoint(this.posedBase(r2b[i], v));
    this.lift = -this.bounds.min.y;
    this.bounds.translate(new THREE.Vector3(0, this.lift, 0));
    this.moveBones();
    // The middle of her head: halfway up the head bone, carried by it.
    const rig = this.rig!, hi = rig.byName.get("head")!, j = this.joints!;
    const at = (k: number) => new THREE.Vector3(j[k * 3], j[k * 3 + 1], j[k * 3 + 2]);
    this.headAt.copy(at(rig.heads[hi])).lerp(at(rig.tails[hi]), 0.5)
      .applyMatrix4(this.skeleton!.boneInverses[hi]).applyMatrix4(this.bones[hi].matrixWorld);
    this.from = from;
    if (from) this.moveBones();
  }

  /** The pose, the face and any small turns on top, onto the bones. */
  moveBones(extra?: Map<number, Quat>) {
    // Mid-change, the pose is a blend of where she was and where she's going, eased.
    let k = 1;
    if (this.from) {
      k = Math.min(1, (performance.now() - this.from.at) / this.fadeMs);
      k = k * k * (3 - 2 * k);
      if (k >= 1) this.from = undefined;
    }
    const tmp = new THREE.Quaternion(), to = new THREE.Quaternion();
    this.bones.forEach((b, i) => {
      let q: Quat = this.poseQ.get(i) ?? [0, 0, 0, 1];
      if (this.from && k < 1) {
        const f = this.from.q.get(i) ?? [0, 0, 0, 1];
        tmp.set(f[0], f[1], f[2], f[3]).slerp(to.set(q[0], q[1], q[2], q[3]), k);
        q = [tmp.x, tmp.y, tmp.z, tmp.w];
      }
      const x = extra?.get(i);
      if (x) q = qmul(x, q);
      const e = this.exprQ.get(i);
      if (e) q = qmul(e, q);
      b.quaternion.set(q[0], q[1], q[2], q[3]);
    });
    // Breasts bigger than MakeHuman's biggest: the breast bones scaled, from where they leave her chest.
    const bs = this.shape?.breastScale ?? 1;
    for (const n of ["breast.L", "breast.R"]) { const i = this.rig!.byName.get(n); if (i !== undefined) this.bones[i].scale.setScalar(bs); }
    // Her shoe size: the feet scaled from the ankle, toes and all.
    const fs = this.shape?.footScale ?? 1;
    for (const n of ["foot.L", "foot.R"]) { const i = this.rig!.byName.get(n); if (i !== undefined) this.bones[i].scale.setScalar(fs); }
    this.bones[0].position.copy(this.rest[0]);
    this.bones[0].position.y += this.from && k < 1 ? this.from.lift + (this.lift - this.from.lift) * k : this.lift;
    this.bones[0].updateMatrixWorld(true);
  }

  /** Where a base vertex is in the current pose, on the CPU (for grounding and framing). */
  private posedBase(v: number, out: THREE.Vector3): THREE.Vector3 {
    const pos = this.shaped!.pos, rig = this.rig!, inv = this.skeleton!.boneInverses;
    const p = new THREE.Vector3(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]), t = new THREE.Vector3();
    out.set(0, 0, 0);
    for (let s = 0; s < 4; s++) {
      const w = rig.skinWeight[v * 4 + s] / 255;
      if (!w) continue;
      const b = rig.skinIndex[v * 4 + s];
      t.copy(p).applyMatrix4(inv[b]).applyMatrix4(this.bones[b].matrixWorld);
      out.addScaledVector(t, w);
    }
    return out;
  }

  /** Where the camera stands for each framing. Returns the point it looks at. */
  frame(framing: Framing, turn = 0): THREE.Vector3 {
    if (framing === "feet" || framing === "feetSide") return this.frameFeet(framing === "feetSide", turn);
    const b = this.bounds, size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3());
    const tall = Math.max(4, size.y);
    const head = this.headAt;
    const target =
      framing === "face" ? head.clone().add(new THREE.Vector3(0, -0.15, 0))
        : framing === "bust" ? head.clone().add(new THREE.Vector3(0, -1.35, 0))
          : framing === "hips" ? new THREE.Vector3(mid.x, (this.bones[0].getWorldPosition(new THREE.Vector3())).y, mid.z)
            : mid.clone();
    // The span is how much of her shows; the picture must also be wide enough for her at that framing
    // (seen from the front: her depth counts for a little, for when she's turned).
    const span = framing === "face" ? 3.4 : framing === "bust" ? 6.2 : framing === "hips" ? (this.shaped?.top ?? 16.6) * 0.32 : tall * 1.08;
    const wide = framing === "full" ? Math.max(0.42, Math.max(size.x, size.z * 0.55) / tall) * 1.05 : framing === "hips" ? 1.1 : 0.85;
    const dist = (span * Math.max(1, wide / Math.max(0.05, this.camera.aspect))) / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const side = framing === "face" || framing === "bust" ? -0.22 : 0;
    const a = Math.atan2(side, 1) + turn;
    this.camera.position.set(target.x + Math.sin(a) * dist, target.y + (framing === "face" ? 0.25 : framing === "full" ? 0.6 : 0.15), target.z + Math.cos(a) * dist);
    this.camera.lookAt(target);
    return target;
  }

  /** Her feet, close: from above and in front, or low from the inside of her right foot. */
  private frameFeet(side: boolean, turn: number): THREE.Vector3 {
    const at = (n: string) => this.bones[this.rig!.byName.get(n)!].getWorldPosition(new THREE.Vector3());
    const ankles = at("foot.L").add(at("foot.R")).multiplyScalar(0.5);
    const toes = at("toe3-1.L").add(at("toe3-1.R")).multiplyScalar(0.5);
    const target = side ? at("foot.R").lerp(at("toe3-1.R"), 0.5).setY(this.bounds.min.y + 0.35) : ankles.clone().lerp(toes, 0.55).setY(this.bounds.min.y + 0.25);
    // Wide enough for both feet, however far apart she stands.
    const span = side ? 2.6 : Math.max(3.2, at("toe3-1.L").distanceTo(at("toe3-1.R")) + 2.2);
    const dist = (span * Math.max(1, 1.1 / Math.max(0.05, this.camera.aspect))) / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const dir = side ? new THREE.Vector3(-1, 0.28, 0.12) : new THREE.Vector3(0, 1.6, 0.75);
    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).normalize();
    this.camera.position.copy(target).addScaledVector(dir, dist);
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

    const want = [look.hair, look.eyebrows, look.eyelashes, look.body, ...(look.clothes ?? []), ...(look.genitals ?? [])].filter((x): x is string => !!x);
    for (const [id, mesh] of this.proxies) if (!want.includes(id)) { this.scene.remove(mesh); mesh.geometry.dispose(); this.proxies.delete(id); }
    const added = await Promise.all(want.filter((id) => !this.proxies.has(id)).map((id) => loadProxy(id).then((p) => ({ id, p })).catch(() => null)));
    for (const a of added) {
      if (!a || this.proxies.has(a.id)) continue;
      const mesh = proxyMesh(a.p, this.skin!, this);
      if (this.shaped) refit(mesh, this.shaped, this.shape!);
      this.scene.add(mesh);
      this.proxies.set(a.id, mesh);
      if (a.p.texture) waits.push(tex(a.p.texture).ready);
    }
    // A replacement body hides the plain one; clothes hide the skin under them so it can't show through.
    this.body!.visible = !look.body || !this.proxies.has(look.body);
    this.hide((look.clothes ?? []).map((id) => this.proxies.get(id)?.userData.proxy as ProxyData | undefined));
    for (const [, mesh] of this.proxies) tint(mesh, look.hairColor);
    await Promise.all(waits);
  }

  /** Drop the triangles of her skin that a garment covers (its delete list, in base vertices). */
  private hide(garments: (ProxyData | undefined)[]) {
    const del = new Set<number>();
    for (const g of garments) for (const v of g?.del ?? []) del.add(v);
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

function proxyMesh(p: ProxyData, skin: THREE.Material, stage: FigureStage): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p.refs.length), 3));
  const sw = proxyWeights(stage.rig!, p);
  g.setAttribute("skinIndex", new THREE.BufferAttribute(sw.index, 4));
  g.setAttribute("skinWeight", new THREE.BufferAttribute(sw.weight, 4));
  g.setAttribute("uv", new THREE.BufferAttribute(p.uv, 2));
  g.setIndex(new THREE.BufferAttribute(p.index, 1));
  if (p.kind === "genitals" || p.kind === "body") {
    if (p.weld) g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(p.refs.length), 3));
    // Her own skin: the meshes' UVs land on the part of the skin texture painted for them.
    const mesh = stage.skinned(g, skin);
    mesh.userData.proxy = p;
    return mesh;
  }
  if (p.kind === "clothes") {
    if (p.weld) g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(p.refs.length), 3));
    // Community garments keep their texture's alpha (lace, mesh, sheer stockings): cut out where it's
    // clear, so the layers under it and her skin show through, without sorting troubles.
    const community = p.id.startsWith("clothes-c-");
    const mat = new THREE.MeshPhysicalMaterial({ map: p.texture ? tex(p.texture).t : null, roughness: 0.8, sheen: 0.3, sheenRoughness: 0.6, side: THREE.DoubleSide, alphaTest: community ? 0.3 : 0 });
    if (p.color) mat.color.setRGB(p.color[0], p.color[1], p.color[2], THREE.LinearSRGBColorSpace);
    const mesh = stage.skinned(g, mat);
    mesh.userData.proxy = p;
    mesh.renderOrder = 1 + (p.zDepth ?? 50) / 1000;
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
  const mesh = stage.skinned(g, mat);
  mesh.userData.proxy = p;
  mesh.renderOrder = hair ? 2 : 3;
  if (hair) {
    const soft = stage.skinned(g, mat.clone());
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
  // The balls: near the root, below the shaft and outside its radius (the shaft's own root is inside it).
  const ballness = (x: number, y: number, z: number) =>
    smooth(1.05 * r, 1.7 * r, Math.hypot(x - xs, y - ys)) * smooth(ys + 0.2 * r, ys - 0.5 * r, y) * (1 - smooth(z0 + 0.38 * L, z0 + 0.55 * L, z));
  // They grow from the top of the sac, behind the root, so bigger ones hang lower and further out.
  const px = xs, py = ys - 0.9 * r, pz = z0 + 0.12 * L;

  const hard = clamp01(s.erection ?? 1);
  // Her length in the game's centimetres when she has one (the mesh is in decimetres, and about 28 cm
  // long); otherwise the slider, 15 cm at the middle. Thickness keeps the proportions of a real one.
  // Soft, it's shorter and a touch thicker.
  const want = s.penisCm !== undefined ? s.penisCm / 10 / L : 0.55 * (1 + 0.5 * s.penisLength);
  const len = want * (0.86 + 0.14 * hard);
  const girth = want * 1.13 * (1 + 0.3 * s.penisGirth) * (1.08 - 0.08 * hard);
  // The balls: the mesh's scrotum is about two testicles wide; scale it to hers.
  let wx0 = Infinity, wx1 = -Infinity;
  for (const i of loose) if (ballness(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]) > 0.5) { wx0 = Math.min(wx0, v[i * 3]); wx1 = Math.max(wx1, v[i * 3]); }
  const meshW = wx1 > wx0 ? wx1 - wx0 : 0.8;
  const balls = s.ballsCm !== undefined ? ((1.5 * s.ballsCm + 1) / 10) / meshW : 0.75 * (1 + 0.45 * s.balls);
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
    // The balls, from where they were (not where the shaft took them), the skin where they meet her held.
    const bb = ballness(x, y, z);
    const hold = smooth(0, 0.06 * L, t);
    const gx = x + (px + (x - px) * balls - x) * hold, gy = y + (py + (y - py) * balls - y) * hold, gz = z + (pz + (z - pz) * balls - z) * hold;
    v[i * 3] = sx * (1 - bb) + gx * bb; v[i * 3 + 1] = sy * (1 - bb) + gy * bb; v[i * 3 + 2] = sz * (1 - bb) + gz * bb;
  }
}

/** Skin weights for a mesh whose render vertices are base vertices. */
function skinFromBase(g: THREE.BufferGeometry, rig: RigData, renderToBase: Uint16Array) {
  const n = renderToBase.length, index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const v = renderToBase[i] * 4;
    for (let s = 0; s < 4; s++) { index[i * 4 + s] = rig.skinIndex[v + s]; weight[i * 4 + s] = rig.skinWeight[v + s] / 255; }
  }
  g.setAttribute("skinIndex", new THREE.BufferAttribute(index, 4));
  g.setAttribute("skinWeight", new THREE.BufferAttribute(weight, 4));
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
