/**
 * Shared by assets.mjs and clothes.mjs: fitting data for one MakeHuman proxy (.mhclo + .obj),
 * packed as a small .bin + .json, and its texture cut to WebP. See assets.mjs for what the numbers mean.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

export const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../public/mh");

export const webp = (src, dst, { grey = false, alpha = false, size = 1024 } = {}) => {
  const vf = [`scale=${size}:${size}:flags=lanczos`];
  // Luminance into all three channels, a little brighter, alpha left alone (format=gray would drop it).
  if (grey) vf.push("format=rgba", "colorchannelmixer=.36:.71:.13:0:.36:.71:.13:0:.36:.71:.13:0:0:0:0:1");
  const args = ["-y", "-loglevel", "error", "-i", src, "-vf", vf.join(","), "-c:v", "libwebp", "-quality", "82"];
  if (alpha) args.push("-pix_fmt", "yuva420p");
  execFileSync("ffmpeg", [...args, dst]);
};

// ── proxies ────────────────────────────────────────────────────────────────────────────────────
export function readObj(file) {
  const V = [], VT = [], F = [];
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (line.startsWith("v ")) { const [, x, y, z] = line.split(/\s+/); V.push(+x, +y, +z); }
    else if (line.startsWith("vt ")) { const [, u, v] = line.split(/\s+/); VT.push(+u, +v); }
    else if (line.startsWith("f ")) F.push(line.slice(2).trim().split(/\s+/).map((t) => t.split("/").map((n) => +n - 1)));
  }
  return { V, VT, F };
}

export function packProxy(kind, name, dir, file = `${name}.mhclo`, id = `${kind}-${name}`, opts = {}) {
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
  const objFile = /^obj_file\s+(.+?)\s*$/m.exec(clo.join("\n"))?.[1] ?? `${name}.obj`;
  const some = (want, ext) => (fs.existsSync(path.join(dir, want)) ? want : fs.readdirSync(dir).find((f) => f.endsWith(ext)) ?? want);
  const { VT, F } = readObj(path.join(dir, some(objFile, ".obj")));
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
    // Only the lines that are indices and ranges: some files put "verts 0" and the vertex rows after it.
    const rows = [];
    for (const l of clo.slice(at0 + 1)) { if (!/^[\d\s-]*$/.test(l)) break; rows.push(l); }
    const toks = rows.join(" ").split(/\s+/).filter(Boolean);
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
  // Community clothes name their material file in the .mhclo; the texture may be any case, or missing
  // (a plain colour). Their textures keep alpha: lace, mesh and sheer stockings are holes in it.
  const matFile = opts.mat ?? `${name}.mhmat`;
  const mat = kind === "genitals" || kind === "body" ? "" : fs.readFileSync(path.join(dir, some(matFile, ".mhmat")), "utf8");
  let tex = opts.tex ?? /^diffuseTexture\s+(.+?)\s*$/m.exec(mat)?.[1];
  if (tex) {
    const base = path.basename(tex.replace(/\\/g, "/")).toLowerCase();
    tex = fs.readdirSync(dir).find((f) => f.toLowerCase() === base);
  }
  const extra = {};
  const color = /^diffuseColor\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/m.exec(mat);
  if (opts.community && color && (+color[1] < 0.98 || +color[2] < 0.98 || +color[3] < 0.98) && !tex) extra.color = [+color[1], +color[2], +color[3]];
  const zd = /^z_depth\s+(\d+)/m.exec(clo.join("\n"));
  if (zd) extra.zDepth = +zd[1];
  if (tex) webp(path.join(dir, tex), path.join(OUT, "proxies", `${id}.webp`), { grey: kind === "hair" || kind === "eyebrows", alpha: kind !== "clothes" || !!opts.community, size: opts.size ?? 1024 });
  fs.writeFileSync(path.join(OUT, "proxies", `${id}.json`), JSON.stringify({ id, kind, name, scale, arrays, texture: tex ? `${id}.webp` : null, ...extra }));
  return { id, kind, name, verts: r2p.length };
}

