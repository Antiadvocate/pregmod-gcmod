# Product

<!-- impeccable:product-schema 1 -->

Scope: **Warp** (`warp/`), the phone-friendly React rebuild of Free Cities / pregmod. The classic SugarCube game (`src/`, `css/`, `themes/`) is out of scope for design work.

## Platform

web

## Users

One player: the owner of this repo, plus anyone they choose to share a build with. Not a public release. The player knows Free Cities well and is building the game they want to play. Mostly played on a phone, in short sessions; desktop has to work but comes second.

## Product Purpose

An adult text-and-systems game: you own an arcology and the women in it. Each run starts from a different past (six origins, optional twists, three drawn ambitions), deals stories from a shuffled deck, and after two in-game years reads the whole run back as an epilogue. Success is a run that feels authored around what the player actually did, and an interface that gets out of the way on a phone.

## Positioning

A rebuild of Free Cities whose engine decides what happens and remembers it (the chronicle, canon, continuity), with an optional language model writing the words on top. Everything works with no model configured; a model replaces looked-up text with scenes written from the real cast, the city's state and what already happened.

## Operating Context

- Mobile web, one hand, short sessions; the bottom sheet and tab bar are the main controls on a phone.
- On wider screens: layout modes (side by side, scroll sideways, one column), families across the top or down a rail, a three-pane "be with her" view.
- Long prose sits next to dense systems screens (budget, roster, war room, genome), so the same app has to serve reading and operating.
- Settings → Graphics has full / still / off tiers for weaker phones.

## Capabilities and Constraints

- React + Vite + Tailwind in `warp/`; styles live mostly in `warp/src/index.css`.
- Must work fully offline from any model. A model, if configured in Settings, writes scenes, events and dialogue.
- Explicit sexual content is the core of the game and stays as written; design work does not sanitise it.
- Drawn figures, faces and rooms animate as part of the fiction (reactions, beats, room loops) and respect reduced motion and the graphics tiers.
- Text a model reads is governed by the `warp-prompt-voice` skill; UI copy changes should not touch prompt text.

## Brand Commitments

- Name: Warp. Lineage: Free Cities / pregmod, and it should still read as that game.
- Voice: loose, plain, second person, in the original game's register; no marketing tone.

## Evidence on Hand

- `warp/README.md`: the full feature description.
- Existing UI in `warp/src/views/` and `warp/src/index.css`.
- No testimonials, metrics or players to cite; none should be invented.

## Product Principles

1. The engine keeps what has to be true; the words can change around it.
2. Phone first: every screen has to work one-handed on a small screen before it gets a desktop layout.
3. Reading and operating are different jobs; a scene and a budget should not look like the same document.
4. Nothing depends on a model being configured.

## Accessibility & Inclusion

Respect `prefers-reduced-motion` and the in-game graphics tiers. Inputs stay at 16px or above on phones so iOS doesn't zoom.
