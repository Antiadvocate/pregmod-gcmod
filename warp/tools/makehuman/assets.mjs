/**
 * MAKEHUMAN SYSTEM ASSETS → WARP. Skins, hair, eyebrows and eyelashes from MakeHuman's CC0 system
 * asset pack (files.makehumancommunity.org/asset_packs/makehuman_system_assets), packed for the
 * browser: one small .bin + .json per proxy, so a figure fetches only the hair she wears, and the
 * 2048px PNG textures cut to 1024px WebP.
 *
 *   node tools/makehuman/assets.mjs <unzipped makehuman_system_assets dir> [<genitals dir>]
 *
 * The optional second folder holds CC0 community assets from the MakeHuman asset repository
 * (see public/mh/SOURCES.md): wolgade's skins painted with genitals, laid out like the system skins,
 * which replace them; and the genital meshes, which are drawn in the body's own skin.
 *
 * Needs ffmpeg with libwebp on the PATH. Hair and brow textures are made greyscale on the way through, so the
 * game can tint them to any colour instead of shipping one texture per shade.
 *
 * A proxy vertex is fitted to the body the way MakeHuman does it: a weighted sum of three body
 * vertices plus an offset scaled by how far two reference vertices have moved apart on each axis
 * (MakeHuman's proxy.getCoords). Rigid proxies ("verts 0" followed by one index) pin to one vertex.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const SRC = process.argv[2];
const GEN = process.argv[3];
if (!SRC || !fs.existsSync(path.join(SRC, "skins"))) {
  console.error("usage: node tools/makehuman/assets.mjs <makehuman_system_assets dir>");
  process.exit(1);
}
const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../public/mh");
fs.mkdirSync(path.join(OUT, "skins"), { recursive: true });
fs.mkdirSync(path.join(OUT, "proxies"), { recursive: true });

const webp = (src, dst, { grey = false, alpha = false } = {}) => {
  const vf = ["scale=1024:1024:flags=lanczos"];
  // Luminance into all three channels, a little brighter, alpha left alone (format=gray would drop it).
  if (grey) vf.push("format=rgba", "colorchannelmixer=.36:.71:.13:0:.36:.71:.13:0:.36:.71:.13:0:0:0:0:1");
  const args = ["-y", "-loglevel", "error", "-i", src, "-vf", vf.join(","), "-c:v", "libwebp", "-quality", "82"];
  if (alpha) args.push("-pix_fmt", "yuva420p");
  execFileSync("ffmpeg", [...args, dst]);
};

// ── skins: adult women and men, by age and ancestry ────────────────────────────────────────────
const skins = [];
for (const dir of fs.readdirSync(path.join(SRC, "skins"))) {
  if (!/^(young|middleage|old)_(african|asian|caucasian)_(female|male)$/.test(dir)) continue;
  const mat = fs.readFileSync(path.join(SRC, "skins", dir, `${dir}.mhmat`), "utf8");
  const tex = /^diffuseTexture\s+(\S+)/m.exec(mat)?.[1];
  if (!tex) continue;
  const painted = GEN && path.join(GEN, "gskins", `${dir}.png`);
  webp(painted && fs.existsSync(painted) ? painted : path.join(SRC, "skins", dir, tex), path.join(OUT, "skins", `${dir}.webp`));
  skins.push(dir);
}

// ── eye colours ────────────────────────────────────────────────────────────────────────────────
fs.mkdirSync(path.join(OUT, "eyes"), { recursive: true });
const eyes = [];
for (const f of fs.readdirSync(path.join(SRC, "eyes/materials"))) {
  const m = /^(.+)_eye\.png$/.exec(f);
  if (!m) continue;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(SRC, "eyes/materials", f), "-vf", "scale=512:512:flags=lanczos", "-c:v", "libwebp", "-quality", "88", path.join(OUT, "eyes", `${m[1]}.webp`)]);
  eyes.push(m[1]);
}

// ── proxies ────────────────────────────────────────────────────────────────────────────────────
function readObj(file) {
  const V = [], VT = [], F = [];
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (line.startsWith("v ")) { const [, x, y, z] = line.split(/\s+/); V.push(+x, +y, +z); }
    else if (line.startsWith("vt ")) { const [, u, v] = line.split(/\s+/); VT.push(+u, +v); }
    else if (line.startsWith("f ")) F.push(line.slice(2).trim().split(/\s+/).map((t) => t.split("/").map((n) => +n - 1)));
  }
  return { V, VT, F };
}

function packProxy(kind, name, dir = path.join(SRC, kind, name), file = `${name}.mhclo`, id = `${kind}-${name}`) {
  const clo = fs.readFileSync(path.join(dir, file), "utf8").split("\n").map((l) => l.trim());
  const scale = {};
  for (const ax of ["x", "y", "z"]) {
    const m = new RegExp(`^${ax}_scale\\s+(\\d+)\\s+(\\d+)\\s+([\\d.]+)`).exec(clo.find((l) => l.startsWith(`${ax}_scale`)) ?? "");
    if (m) scale[ax] = [+m[1], +m[2], +m[3]];
  }
  // Other keys (a material line) can sit between "verts 0" and the first vertex row.
  let start = clo.indexOf("verts 0") + 1;
  while (start < clo.length && !/^\d/.test(clo[start])) start++;
  const fit = [];
  for (let i = start; i < clo.length; i++) {
    const n = clo[i].split(/\s+/).filter(Boolean).map(Number);
    if (!n.length || Number.isNaN(n[0])) break;
    fit.push(n.length === 1 ? [n[0], n[0], n[0], 1, 0, 0, 0, 0, 0] : n);
  }
  const objFile = /^obj_file\s+(\S+)/m.exec(clo.join("\n"))?.[1] ?? `${name}.obj`;
  const { VT, F } = readObj(path.join(dir, objFile));
  // One render vertex per (proxy vertex, uv) pair.
  const key = new Map(), r2p = [], uv = [], idx = [];
  const at = (v, t) => {
    const k = v * 1048576 + (t ?? 0);
    let i = key.get(k);
    if (i === undefined) { i = r2p.length; key.set(k, i); r2p.push(v); uv.push(VT[t * 2] ?? 0, VT[t * 2 + 1] ?? 0); }
    return i;
  };
  for (const f of F) { const r = f.map(([v, t]) => at(v, t)); for (let k = 1; k + 1 < r.length; k++) idx.push(r[0], r[k], r[k + 1]); }
  const refs = new Uint16Array(r2p.length * 3), w = new Float32Array(r2p.length * 3), off = new Float32Array(r2p.length * 3);
  r2p.forEach((p, i) => { const f = fit[p]; refs.set(f.slice(0, 3), i * 3); w.set(f.slice(3, 6), i * 3); off.set(f.slice(6, 9), i * 3); });
  const index = r2p.length > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
  // Which proxy vertex each render vertex came from, so normals can be smoothed across UV seams.
  const weld = r2p.length > 65535 ? new Uint32Array(r2p) : new Uint16Array(r2p);
  // Clothes list the base vertices they cover ("delete_verts" then numbers and "a - b" ranges).
  const del = [];
  const at0 = clo.indexOf("delete_verts");
  if (at0 >= 0) {
    const toks = clo.slice(at0 + 1).join(" ").split(/\s+/).filter(Boolean);
    for (let i = 0; i < toks.length; i++) {
      if (toks[i + 1] === "-") { for (let v = +toks[i]; v <= +toks[i + 2]; v++) del.push(v); i += 2; }
      else if (/^\d+$/.test(toks[i])) del.push(+toks[i]);
    }
  }
  const parts = [refs, w, off, new Float32Array(uv), index, weld, ...(del.length ? [new Uint16Array(del)] : [])];
  const arrays = []; let pos = 0; const bufs = [];
  for (const a of parts) {
    arrays.push({ offset: pos, length: a.length, type: a.constructor.name });
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); bufs.push(b); pos += b.length;
    const pad = (4 - (pos % 4)) % 4; if (pad) { bufs.push(Buffer.alloc(pad)); pos += pad; }
  }
  fs.writeFileSync(path.join(OUT, "proxies", `${id}.bin`), Buffer.concat(bufs));
  // Genitals are drawn in the body's skin (their UVs land on its texture), so they ship no texture.
  const mat = kind === "genitals" || kind === "body" ? "" : fs.readFileSync(path.join(dir, `${name}.mhmat`), "utf8");
  const tex = /^diffuseTexture\s+(\S+)/m.exec(mat)?.[1];
  if (tex) webp(path.join(dir, tex), path.join(OUT, "proxies", `${id}.webp`), { grey: kind === "hair" || kind === "eyebrows", alpha: kind !== "clothes" });
  fs.writeFileSync(path.join(OUT, "proxies", `${id}.json`), JSON.stringify({ id, kind, name, scale, arrays, texture: tex ? `${id}.webp` : null }));
  return { id, kind, name, verts: r2p.length };
}

const proxies = [];
// MakeHuman's own outfits, for women and men whose clothes cover them.
const CLOTHES = ["female_casualsuit01", "female_casualsuit02", "female_elegantsuit01", "female_sportsuit01", "male_casualsuit01", "male_casualsuit03", "male_elegantsuit01", "male_worksuit01"];
for (const name of CLOTHES) if (fs.existsSync(path.join(SRC, "clothes", name, `${name}.mhclo`))) proxies.push(packProxy("clothes", name));

for (const kind of ["hair", "eyebrows", "eyelashes"]) {
  for (const name of fs.readdirSync(path.join(SRC, kind))) {
    if (!fs.existsSync(path.join(SRC, kind, name, `${name}.mhclo`))) continue;
    proxies.push(packProxy(kind, name));
  }
}

// ── genitals (CC0 community assets): labia in three lengths ──────────────────────
const GENITALS = [
  ["labia-short", "labia_short", "BetterSimplifiedVulvaShorterLabia.mhclo"],
  ["labia-medium", "labia_medium", "BetterSimplifiedVulvaMediumLabia.mhclo"],
  ["labia-long", "labia_long", "BetterSimplifiedVulvaLongerLabia.mhclo"],
];
// Bodies with genitals built in: the base body with a cleft (spamrakuen after wolgade) and with a
// cock (Slayer227). Each replaces the plain body; the labia sit on the first.
const BODIES = [
  ["vulva", "female_simpl", "female_generic_with_simplified_genitals_fixed.proxy"],
  ["cock", "erect", "Male_Gen-Heal1.proxy"],
];
if (GEN) {
  for (const [name, dir, file] of GENITALS) if (fs.existsSync(path.join(GEN, dir, file))) proxies.push(packProxy("genitals", name, path.join(GEN, dir), file));
  for (const [name, dir, file] of BODIES) if (fs.existsSync(path.join(GEN, dir, file))) proxies.push(packProxy("body", name, path.join(GEN, dir), file));
}

fs.writeFileSync(path.join(OUT, "assets.json"), JSON.stringify({ source: "MakeHuman system assets, CC0", skins, eyes, proxies }, null, 1));
const total = (d) => fs.readdirSync(d).reduce((s, f) => s + fs.statSync(path.join(d, f)).size, 0);
console.log(`${skins.length} skins (${(total(path.join(OUT, "skins")) / 1048576).toFixed(1)} MB), ${proxies.length} proxies (${(total(path.join(OUT, "proxies")) / 1048576).toFixed(1)} MB)`);
