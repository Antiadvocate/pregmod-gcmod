import { check } from "./harness";
import { newGame } from "../src/engine/state";
import { personCard } from "../src/engine/prompts";
import { bodyNow } from "../src/engine/makeup";
import type { Person, SaveState } from "../src/engine/types";

// Every stat the player can set on her is part of the woman the narrator writes, from the next scene.
const base = newGame({ seed: "makeup", starting_slaves: 1, plot: false } as never) as SaveState;
const id = Object.values(base.people).find((p) => p.status === "owned")!.id;
const card = (f: (p: Person) => void) => { const s = structuredClone(base); f(s.people[id]); return personCard(s, s.people[id], ""); };
const before = personCard(base, base.people[id], "");
const edits: [string, (p: Person) => void, RegExp][] = [
  ["height", (p) => { p.body.height_cm = 191; }, /191cm and very tall/],
  ["hair", (p) => { p.body.hair_color = "platinum blonde"; p.body.hair_length = 100; }, /platinum blonde hair down past her waist/],
  ["muscle", (p) => { p.body.muscle = 70; }, /heavily muscled/],
  ["face", (p) => { p.body.face = 95; }, /a stunning face/],
  ["skin", (p) => { p.body.skin = "ebony"; }, /ebony skin/],
  ["hips", (p) => { p.body.hips = 3; }, /enormously wide hips/],
  ["implants", (p) => { p.body.boobs = 1400; p.body.boob_implant = 900; }, /enormous breasts, mostly implant/],
  ["a tattoo", (p) => { p.body.marks.push({ kind: "tattoo", where: "left thigh", what: "the owner's name in script", week: 1 }); }, /ON HER SKIN[^\n]*the owner's name in script/],
  ["collar and shoes", (p) => { p.collar = "steel"; p.shoes = "six-inch heels"; }, /a steel collar around her neck, six-inch heels on her feet/],
  ["chastity", (p) => { p.chastity.anus = true; }, /chastity device locked over her ass/],
  ["temperament", (p) => { p.persona.temperament = { openness: 0.5, conscientiousness: 0.5, extraversion: 0.9, agreeableness: 0.1, neuroticism: 0.5 }; }, /outgoing and talkative[^\n]*prickly and contrary/],
  ["intelligence", (p) => { p.persona.intelligence = "brilliant"; p.persona.education = 95; }, /brilliant[^\n]*highly educated/],
  ["who she wants", (p) => { p.persona.attracted_to = "women"; }, /only ever attracted to women/],
  ["libido", (p) => { p.psyche.libido = 95; }, /wants sex nearly all the time/],
  ["health", (p) => { p.health.illness = 3; p.health.aphrodisiacs = 3; }, /properly ill[^\n]*heavy aphrodisiacs/],
  ["fertility", (p) => { p.womb.sterile = false; p.womb.contraceptives = true; }, /on contraceptives/],
  ["fame", (p) => { p.fame.prestige = 3; }, /famous across the Free Cities/],
  ["combat", (p) => { p.skills.combat = 80; }, /dangerous fighter/],
];
for (const [what, f, re] of edits) { const c = card(f); check(`${what} reaches her card`, c !== before && re.test(c), c.match(/^(BODY|ON HER|HER TEMPERAMENT|HER MIND|DESIRE|HER HEALTH|HER WOMB|ALSO TRUE)[^\n]*/gm)); }
const p = structuredClone(base.people[id]);
p.body.appearance_facts += " Her DNA was rewritten by the Swan program: longer legs.";
check("what was added to her stored body line is kept", /Swan program/.test(bodyNow(p)) && (bodyNow(p).match(/\d+cm/g) ?? []).length === 1);
