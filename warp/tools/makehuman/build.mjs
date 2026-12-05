/**
 * MAKEHUMAN → WARP. Packs MakeHuman's CC0 base mesh, its eyes and the shape targets Warp drives into
 * one small binary the browser reads in a single fetch (public/mh/human.bin + human.json).
 *
 *   node tools/makehuman/build.mjs <path to makehuman/makehuman/data>
 *
 * The source is https://github.com/makehumancommunity/makehuman (assets CC0 since September 2020).
 *
 * Adults only: the baby and child shapes are never read, so the game cannot draw one. A woman of
 * 18 to 25 is drawn at MakeHuman's 25-year-old baseline (age 0.5); see src/lib/mh.ts.
 *
 * Targets are lines of "vertex dx dy dz" with three decimals, so each delta is stored as an int16
 * of the value × 1000: smaller than the text by an order of magnitude and exactly as precise.
 */
import fs from "node:fs";
import path from "node:path";

const DATA = process.argv[2];
if (!DATA || !fs.existsSync(path.join(DATA, "3dobjs/base.obj"))) {
  console.error("usage: node tools/makehuman/build.mjs <makehuman/data dir>");
  process.exit(1);
}
const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../public/mh");
fs.mkdirSync(OUT, { recursive: true });

// ── the base mesh: every vertex (targets index into all of them), the body's faces only ──────────
const obj = fs.readFileSync(path.join(DATA, "3dobjs/base.obj"), "utf8").split("\n");
const V = [], VT = [], faces = [];
let group = "";
for (const line of obj) {
  if (line.startsWith("v ")) { const [, x, y, z] = line.split(/\s+/); V.push(+x, +y, +z); }
  else if (line.startsWith("vt ")) { const [, u, v] = line.split(/\s+/); VT.push(+u, +v); }
  else if (line.startsWith("g ")) group = line.slice(2).trim();
  else if (line.startsWith("f ") && group === "body") faces.push(line.slice(2).trim().split(/\s+/).map((t) => t.split("/").map((n) => +n - 1)));
}
const baseCount = V.length / 3;

/** One render vertex per distinct (position, uv) pair, so UV seams stay seams. */
function unweld(facelist, uvs) {
  const key = new Map(), renderToBase = [], ruv = [], idx = [];
  const at = (v, t) => {
    const k = v * 65536 + t;
    let i = key.get(k);
    if (i === undefined) { i = renderToBase.length; key.set(k, i); renderToBase.push(v); ruv.push(uvs[t * 2], uvs[t * 2 + 1]); }
    return i;
  };
  for (const f of facelist) {
    const r = f.map(([v, t]) => at(v, t));
    for (let k = 1; k + 1 < r.length; k++) idx.push(r[0], r[k], r[k + 1]);
  }
  return { renderToBase, ruv, idx };
}
const body = unweld(faces, VT);

// ── the eyes: a rigid proxy, each of its vertices pinned to one base vertex ────────────────────
const clo = fs.readFileSync(path.join(DATA, "eyes/low-poly/low-poly.mhclo"), "utf8").split("\n").map((l) => l.trim());
const pins = clo.slice(clo.indexOf("verts 0") + 1).filter((l) => /^\d+$/.test(l)).map(Number);
const eobj = fs.readFileSync(path.join(DATA, "eyes/low-poly/low-poly.obj"), "utf8").split("\n");
const EVT = [], efaces = [];
for (const line of eobj) {
  if (line.startsWith("vt ")) { const [, u, v] = line.split(/\s+/); EVT.push(+u, +v); }
  else if (line.startsWith("f ")) efaces.push(line.slice(2).trim().split(/\s+/).map((t) => t.split("/").map((n) => +n - 1)));
}
const eyes = unweld(efaces.map((f) => f.map(([v, t]) => [pins[v], t])), EVT);

// ── the targets Warp drives ────────────────────────────────────────────────────────────────────
const T = path.join(DATA, "targets");
const ADULT = (name) => !/(^|-)(baby|child)(-|$)/.test(name);
const pick = (dir, re = /./) => fs.readdirSync(path.join(T, dir)).filter((f) => f.endsWith(".target") && re.test(f) && ADULT(f)).map((f) => `${dir}/${f}`);
const targetFiles = [
  ...pick("macrodetails", /^(universal|african|asian|caucasian)-/),
  ...pick("breast"),
  ...pick("stomach", /pregnant|tone/),
  ...pick("buttocks"),
  ...pick("hip", /scale-horiz|waist/),
  ...pick("torso", /scale-horiz|muscle/),
  // The face features lib/beauty.ts drives.
  ...pick("chin", /chin-(width|prominent|height|bones|prognathism)-/),
  ...pick("nose", /nose-(scale-horiz|scale-vert|point-width|hump|flaring)-(de|in)cr\.|nose-point-(up|down)\./),
  ...pick("mouth", /mouth-(lowerlip-volume|upperlip-volume|scale-horiz|cupidsbow-(de|in)cr|angles)/),
  ...pick("eyes", /eye-(scale|height2|bag)-(de|in)cr\.|eye-trans-(in|out)\./),
  ...pick("eyebrows", /eyebrows-trans-/),
  ...pick("cheek", /cheek-(bones|volume)/),
  ...pick("forehead", /forehead-scale-vert/),
  ...pick("neck", /neck-double/),
  ...pick("ears", /ear-(scale|flap)-(de|in)cr/),
  ...pick("head", /fat|oval|round|square|triangle|heart|head-age/),
];

const chunks = [];
const manifest = [];
let offset = 0;
for (const rel of targetFiles) {
  const rows = fs.readFileSync(path.join(T, rel), "utf8").split("\n").filter((l) => l && !l.startsWith("#"));
  if (!rows.length) continue; // the neutral combinations are empty files
  const n = rows.length;
  const idx = new Uint16Array(n), d = new Int16Array(n * 3);
  rows.forEach((r, i) => {
    const [v, x, y, z] = r.trim().split(/\s+/);
    idx[i] = +v;
    d[i * 3] = Math.round(+x * 1000); d[i * 3 + 1] = Math.round(+y * 1000); d[i * 3 + 2] = Math.round(+z * 1000);
  });
  const name = rel.replace(/\.target$/, "");
  // A macro target's weight is the product of the factors spelled in its name (MakeHuman's
  // getTargetWeights); a plain target is driven directly by one slider.
  const base = path.basename(name);
  const macro = rel.startsWith("macrodetails") || rel.startsWith("breast/female-") || rel.startsWith("breast/male-");
  const factors = macro ? base.split("-").filter((f) => f !== "universal") : undefined;
  manifest.push({ name, factors, offset, count: n });
  chunks.push(Buffer.from(idx.buffer), Buffer.from(d.buffer));
  offset += n * 2 + n * 6;
}

// ── write ──────────────────────────────────────────────────────────────────────────────────────
const head = [];
let pos = 0;
const put = (label, arr) => { head.push({ label, offset: pos, length: arr.length, type: arr.constructor.name }); const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); pos += b.length; const pad = (4 - (pos % 4)) % 4; pos += pad; return pad ? Buffer.concat([b, Buffer.alloc(pad)]) : b; };
const parts = [
  put("base", new Float32Array(V)),
  put("bodyRenderToBase", new Uint16Array(body.renderToBase)),
  put("bodyUV", new Float32Array(body.ruv)),
  put("bodyIndex", new Uint32Array(body.idx)),
  put("eyeRenderToBase", new Uint16Array(eyes.renderToBase)),
  put("eyeUV", new Float32Array(eyes.ruv)),
  put("eyeIndex", new Uint16Array(eyes.idx)),
];
const targetsAt = pos;
const targetBlob = Buffer.concat(chunks);
fs.writeFileSync(path.join(OUT, "human.bin"), Buffer.concat([...parts, targetBlob]));
fs.writeFileSync(path.join(OUT, "human.json"), JSON.stringify({ source: "MakeHuman 1.x base mesh hm08, CC0", baseCount, arrays: head, targetsAt, targets: manifest }));
const kb = (f) => (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + " KB";
console.log(`${manifest.length} targets, ${body.renderToBase.length} body verts, ${body.idx.length / 3} tris → human.bin ${kb("human.bin")}, human.json ${kb("human.json")}`);
