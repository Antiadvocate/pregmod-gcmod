/**
 * MAKEHUMAN SKELETON AND POSES → WARP. MakeHuman's CC0 default skeleton (163 bones, with fingers and
 * a face), its skin weights, its face pose units, and a set of CC0 community poses and expressions,
 * packed for the browser (public/mh/rig.bin + rig.json, public/mh/poses.json).
 *
 *   node tools/makehuman/rig.mjs <makehuman/makehuman/data> <poses dir> [pose list json]
 *
 * The poses dir holds the community downloads as `<type>__<slug>__<author>__bvh.bvh` and
 * `<type>__<slug>__<author>__mhpose.mhpose` (see public/mh/SOURCES.md). The list says which to ship
 * and what the game calls them; without one, every pose in the folder is packed (for the lab).
 *
 * WHAT A POSE IS HERE. MakeHuman's poses are BVH files whose joints are the skeleton's bones. A BVH
 * rotation is in world-aligned axes at the joint, and MakeHuman turns it into a rotation about the
 * bone's own axes (skeleton.setPose: rest⁻¹ · P · rest). Warp's bones have no rest rotation at all,
 * only a head position, so P is the bone's rotation as it stands: each pose is one quaternion per
 * bone that moves. Most files are written Z-up; they're turned Y-up the way MakeHuman's bvh.py does.
 *
 * Joints are where the bones' heads and tails sit, given as base-mesh vertex groups (mostly small
 * helper cubes inside the body), so the browser finds the skeleton of any shape by averaging them.
 */
import fs from "node:fs";
import path from "node:path";

const DATA = process.argv[2], POSES = process.argv[3], LIST = process.argv[4];
if (!DATA || !POSES) { console.error("usage: node tools/makehuman/rig.mjs <makehuman data> <poses dir> [list.json]"); process.exit(1); }
const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../public/mh");

// ── the skeleton, parents first ─────────────────────────────────────────────────────────────────
const skel = JSON.parse(fs.readFileSync(path.join(DATA, "rigs/default.mhskel"), "utf8"));
const names = [];
const visit = (parent) => {
  for (const [n, b] of Object.entries(skel.bones).sort(([a], [b]) => a.localeCompare(b))) if ((b.parent ?? null) === parent) { names.push(n); visit(n); }
};
visit(null);
const boneIdx = new Map(names.map((n, i) => [n, i]));
const parents = names.map((n) => (skel.bones[n].parent ? boneIdx.get(skel.bones[n].parent) : -1));
const jointNames = [];
const jointIdx = (j) => { let i = jointNames.indexOf(j); if (i < 0) { i = jointNames.length; jointNames.push(j); } return i; };
const heads = names.map((n) => jointIdx(skel.bones[n].head));
const tails = names.map((n) => jointIdx(skel.bones[n].tail));
const jointVerts = [], jointStart = [0];
for (const j of jointNames) { jointVerts.push(...skel.joints[j]); jointStart.push(jointVerts.length); }

// ── skin weights: the four strongest bones per base vertex ──────────────────────────────────────
const W = JSON.parse(fs.readFileSync(path.join(DATA, "rigs/default_weights.mhw"), "utf8")).weights;
const obj = fs.readFileSync(path.join(DATA, "3dobjs/base.obj"), "utf8");
const baseCount = (obj.match(/^v /gm) || []).length;
const per = Array.from({ length: baseCount }, () => []);
for (const [bone, rows] of Object.entries(W)) {
  const b = boneIdx.get(bone);
  if (b === undefined) continue;
  for (const [v, w] of rows) per[v].push([b, w]);
}
const skinIndex = new Uint8Array(baseCount * 4), skinWeight = new Uint8Array(baseCount * 4);
for (let v = 0; v < baseCount; v++) {
  const top = per[v].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((s, [, w]) => s + w, 0);
  if (!sum) { skinIndex[v * 4] = boneIdx.get("root"); skinWeight[v * 4] = 255; continue; }
  let left = 255;
  top.forEach(([b, w], k) => {
    const q = k === top.length - 1 ? left : Math.round((w / sum) * 255);
    skinIndex[v * 4 + k] = b; skinWeight[v * 4 + k] = q; left -= q;
  });
}

// ── BVH: frame 0 of a file, as a world-aligned rotation per joint ───────────────────────────────
const D = Math.PI / 180;
const qmul = (a, b) => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
]; // [w, x, y, z]
const qaxis = (axis, ang) => { const s = Math.sin(ang / 2), q = [Math.cos(ang / 2), 0, 0, 0]; q[1 + axis] = s; return q; };

function readBvh(file, frame = 0) {
  const tok = fs.readFileSync(file, "utf8").split(/\s+/).filter(Boolean);
  let i = 0;
  const joints = [];
  const stack = [];
  while (tok[i] !== "MOTION") {
    const t = tok[i++];
    if (t === "ROOT" || t === "JOINT") { const j = { name: tok[i++], parent: stack.at(-1) ?? null, channels: [], offset: [0, 0, 0] }; joints.push(j); stack.push(j); }
    else if (t === "End") { i++; stack.push({ end: true }); }
    else if (t === "OFFSET") { const o = [+tok[i++], +tok[i++], +tok[i++]]; const top = stack.at(-1); if (!top.end) top.offset = o; }
    else if (t === "CHANNELS") { const n = +tok[i++]; stack.at(-1).channels = tok.slice(i, i + n); i += n; }
    else if (t === "}") stack.pop();
  }
  i++; // MOTION
  while (tok[i] !== "Time:") i++;
  i++; i++; // the frame time
  const nch = joints.reduce((s, j) => s + j.channels.length, 0);
  i += frame * nch;
  for (const j of joints) j.values = j.channels.map(() => +tok[i++]);
  // Z-up or Y-up, guessed MakeHuman's way: which way does the upper leg (or spine) run?
  const byName = new Map(joints.map((j) => [j.name, j]));
  const ref = ["lowerleg02.L", "upperleg02.L", "spine01", "spine02", "spine03", "head"].map((n) => byName.get(n)).find((j) => j && joints.some((c) => c.parent === j));
  const child = ref && joints.find((c) => c.parent === ref);
  const zup = child ? Math.abs(child.offset[1]) <= Math.abs(child.offset[2]) : false;
  const out = {};
  for (const j of joints) {
    let q = [1, 0, 0, 0];
    j.channels.forEach((c, k) => {
      if (!c.endsWith("rotation")) return;
      let axis = "XYZ".indexOf(c[0]), ang = j.values[k] * D;
      if (zup) { if (axis === 1) { axis = 2; ang = -ang; } else if (axis === 2) axis = 1; }
      q = qmul(q, qaxis(axis, ang));
    });
    if (q[0] < 0) q = q.map((x) => -x);
    out[j.name] = q;
  }
  return out;
}

const r4 = (x) => Math.round(x * 1e4) / 1e4;
/** A pose as [bone index, x, y, z, w] rows, only the bones that move. */
function packPose(rot, keep = () => true) {
  const rows = [];
  for (const [n, q] of Object.entries(rot)) {
    const b = boneIdx.get(n);
    if (b === undefined || !keep(n)) continue;
    if (1 - Math.abs(q[0]) < 2e-5) continue;
    rows.push([b, r4(q[1]), r4(q[2]), r4(q[3]), r4(q[0])]);
  }
  return rows;
}

// ── face pose units, for expressions and blinking ──────────────────────────────────────────────
const unitsMeta = JSON.parse(fs.readFileSync(path.join(DATA, "poseunits/face-poseunits.json"), "utf8"));
const units = {};
unitsMeta.framemapping.forEach((name, f) => { if (f) units[name] = packPose(readBvh(path.join(DATA, "poseunits/face-poseunits.bvh"), f)); });

// ── the poses and expressions shipped ──────────────────────────────────────────────────────────
const files = fs.readdirSync(POSES);
const find = (type, slug, ext) => files.find((f) => f.startsWith(`${type}__${slug}__`) && f.endsWith(ext));
const list = LIST ? JSON.parse(fs.readFileSync(LIST, "utf8")) : {
  poses: Object.fromEntries(files.filter((f) => f.startsWith("pose__") && f.endsWith(".bvh")).map((f) => [f.split("__")[1], { from: f.split("__")[1] }])),
  expressions: Object.fromEntries(files.filter((f) => f.endsWith(".mhpose")).map((f) => [f.split("__")[1], { from: f.split("__")[1] }])),
};
const credits = [];
const poses = {};
for (const [id, p] of Object.entries(list.poses)) {
  const f = find("pose", p.from, ".bvh") ?? find("expression", p.from, ".bvh");
  if (!f) { console.warn("no pose", p.from); continue; }
  try { poses[id] = packPose(readBvh(path.join(POSES, f))); credits.push(`pose ${p.from} by ${f.split("__")[2]}`); }
  catch (e) { console.warn("bad pose", f, e.message); }
}
const expressions = {};
for (const [id, p] of Object.entries(list.expressions)) {
  const f = find("expression", p.from, ".mhpose") ?? find("pose", p.from, ".mhpose");
  if (!f) { console.warn("no expression", p.from); continue; }
  const m = JSON.parse(fs.readFileSync(path.join(POSES, f), "utf8"));
  if (!m.unit_poses) continue;
  expressions[id] = Object.fromEntries(Object.entries(m.unit_poses).filter(([u, w]) => units[u] && w > 0.005).map(([u, w]) => [u, r4(w)]));
  credits.push(`expression ${p.from} by ${f.split("__")[2]}`);
}

// ── write ──────────────────────────────────────────────────────────────────────────────────────
const head = [];
let pos = 0;
const parts = [];
const put = (label, arr) => {
  head.push({ label, offset: pos, length: arr.length, type: arr.constructor.name });
  let b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
  pos += b.length;
  const pad = (4 - (pos % 4)) % 4;
  if (pad) { b = Buffer.concat([b, Buffer.alloc(pad)]); pos += pad; }
  parts.push(b);
};
put("skinIndex", skinIndex);
put("skinWeight", skinWeight);
put("jointVerts", new Uint16Array(jointVerts));
put("jointStart", new Uint32Array(jointStart));
fs.writeFileSync(path.join(OUT, "rig.bin"), Buffer.concat(parts));
fs.writeFileSync(path.join(OUT, "rig.json"), JSON.stringify({ source: "MakeHuman default skeleton and weights, CC0", baseCount, bones: names, parents, heads, tails, arrays: head }));
fs.writeFileSync(path.join(OUT, "poses.json"), JSON.stringify({ units, expressions, poses }));
const kb = (f) => (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + " KB";
console.log(`${names.length} bones, ${jointNames.length} joints, ${Object.keys(poses).length} poses, ${Object.keys(expressions).length} expressions, ${Object.keys(units).length} face units → rig.bin ${kb("rig.bin")}, poses.json ${kb("poses.json")}`);
if (LIST) fs.writeFileSync(path.join(OUT, "poses-credits.txt"), credits.join("\n") + "\n");
