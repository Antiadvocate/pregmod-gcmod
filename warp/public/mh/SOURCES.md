# Where these files come from

Everything in this folder is generated from MakeHuman assets released under CC0 1.0
(public domain dedication), so there is no attribution requirement. Credit anyway:
MakeHuman Community, https://www.makehumancommunity.org

- `human.bin`, `human.json`: base mesh hm08, its eyes and the shape targets, from
  https://github.com/makehumancommunity/makehuman (`makehuman/data`). Packed by
  `tools/makehuman/build.mjs`. Baby and child targets are deliberately left out.
- `skins/`, `eyes/`, `proxies/`, `assets.json`: skins, eye colours, hair, eyebrows and
  eyelashes from the MakeHuman system assets pack,
  https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip
  Packed by `tools/makehuman/assets.mjs` (textures cut to 1024px WebP; hair and brow
  textures made greyscale so they can be tinted).

- Genitals, all CC0 community assets from the MakeHuman asset repository
  (http://www.makehumancommunity.org, "User contributed assets"; the downloader's index is
  http://www.makehumancommunity.org/sites/default/files/assets.json):
  - `skins/*`: wolgade's "… with Genitals" skins (one per age, ancestry and sex), which
    replace the system skins of the same name: same layout, with the genitals painted.
  - `proxies/body-vulva.*`: "Female generic with simplified genitals (fixed)" by spamrakuen,
    after wolgade's topology: the base body with a cleft.
  - `proxies/genitals-labia-*`: "RealisticLabiaShorter / Medium / Longer" by beebo123.
  - `proxies/body-cock.*`: "Erect Penis [Only Works With Males]" by Slayer227: the base body
    with a cock, bent soft or hard and sized at runtime (src/views/HumanView.tsx, sizeCock).
  The AGPL genitalia proxies in the same repository are deliberately not used.

- `rig.bin`, `rig.json`: MakeHuman's default skeleton (163 bones) and its skin weights, and
  `poses.json`'s face pose units, from `makehuman/data` (`rigs/`, `poseunits/`). Packed by
  `tools/makehuman/rig.mjs`.
- `poses.json`'s poses, all CC0 community assets from the same repository (the list and the names
  the game gives them are `tools/makehuman/poses.json`; `poses-credits.txt` is written beside it):
  StandingNatural, StandingModest, StandingAtAttention and SittingFloor2 by callharvey3d;
  "sohh embarrassed" by sohh; Standing10 by Anrico; PD_Fashion01 and "Hand on Shoulder 01" by
  punkduck; erotic02 by gpedroso; "Elvs Classic Zombies~ Eating 1" by Elvaerwyn; "Arms Akimbo"
  by DredNicolson; "standing holding wine glass" by Mindfront; "Sit On Ground 01" by wolgade.

- `proxies/clothes-c-*`: 69 community garments from the same repository, listed CC0 there (one, the
  strappy lace thong, says CC BY 4.0 in its own file, and is credited that way), one per author
  in `clothes-credits.txt`. Many files carry the MakeClothes exporter's stock "license AGPL3"
  comment, which is the tool's header, not the uploader's licence. Which garments make which
  wardrobe outfit is `OUTFITS` in `src/lib/mhperson.ts`; only those are shipped.

To rebuild: `node tools/makehuman/build.mjs <makehuman/makehuman/data>` and
`node tools/makehuman/assets.mjs <unzipped system assets> [<genitals dir>]` (needs ffmpeg with
libwebp), and `node tools/makehuman/rig.mjs <makehuman/makehuman/data> <poses dir> tools/makehuman/poses.json`
(the poses dir holds the downloads as `pose__<slug>__<author>__bvh.bvh`). The genitals dir holds the downloads above as `gskins/<skin>.png`, `female_simpl/`,
`labia_short/`, `labia_medium/`, `labia_long/` and `erect/`. Clothes: `node tools/makehuman/clothes.mjs <clothes dir>`,
with one folder per garment named as in `tools/makehuman/clothes.json` (the shipped list and credits).
