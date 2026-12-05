/**
 * COMMUNITY CLOTHES → WARP. CC0 garments from the MakeHuman community asset repository
 * (makehumancommunity.org, each credited in public/mh/SOURCES.md), packed like the system assets so
 * the game can dress a figure in the outfit she's wearing: a bikini, a kimono, a maid's dress, and
 * the stockings and heels that go with it, layered.
 *
 *   node tools/makehuman/clothes.mjs <clothes dir>
 *
 * The folder holds one subfolder per garment (its .mhclo, .obj, .mhmat and textures) named by the
 * id the game uses. tools/makehuman/clothes.json lists the ones shipped, { id: { title, user, nid,
 * tex?, license? } } (tex: a texture in the folder to use instead of the one its material names). Each becomes
 * proxies/clothes-c-<id>.*; the garments are added to assets.json and listed in clothes-credits.txt.
 */
import fs from "node:fs";
import path from "node:path";
import { OUT, packProxy } from "./pack.mjs";

const DIR = process.argv[2];
if (!DIR) { console.error("usage: node tools/makehuman/clothes.mjs <clothes dir>"); process.exit(1); }
// The garments shipped (the ones lib/mhperson's OUTFITS use) and their credits.
const meta = JSON.parse(fs.readFileSync(new URL("./clothes.json", import.meta.url), "utf8"));
const only = process.argv[3] ? new Set(process.argv[3].split(",")) : null;

const packed = [], credits = [];
for (const [key, m] of Object.entries(meta).sort(([a], [b]) => a.localeCompare(b))) {
  if (only && !only.has(key)) continue;
  const dir = path.join(DIR, key);
  const clo = fs.readdirSync(dir).find((f) => f.endsWith(".mhclo"));
  if (!clo) { console.warn("no .mhclo in", key); continue; }
  const text = fs.readFileSync(path.join(dir, clo), "utf8");
  const mat = /^material\s+(.+?)\s*$/m.exec(text)?.[1] ?? fs.readdirSync(dir).find((f) => f.endsWith(".mhmat"));
  try {
    packed.push(packProxy("clothes", key, dir, clo, `clothes-c-${key}`, { mat: path.basename(mat), community: true, size: 768, tex: m.tex }));
    credits.push(`${key}: "${m.title.trim()}" by ${m.user}, ${m.license ?? "CC0"} (makehumancommunity.org node ${m.nid})`);
  } catch (e) { console.warn("bad garment", key, e.message); }
}

const list = JSON.parse(fs.readFileSync(path.join(OUT, "assets.json"), "utf8"));
const ids = new Set(packed.map((p) => p.id));
list.proxies = [...list.proxies.filter((p) => !ids.has(p.id)), ...packed];
fs.writeFileSync(path.join(OUT, "assets.json"), JSON.stringify(list, null, 1));
if (!only) fs.writeFileSync(path.join(OUT, "clothes-credits.txt"), credits.join("\n") + "\n");
console.log(`${packed.length} garments`);
