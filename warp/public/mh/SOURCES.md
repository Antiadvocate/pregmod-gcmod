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

To rebuild: `node tools/makehuman/build.mjs <makehuman/makehuman/data>` and
`node tools/makehuman/assets.mjs <unzipped system assets>` (needs ffmpeg with libwebp).
