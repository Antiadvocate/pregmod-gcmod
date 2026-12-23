/**
 * THE CORE LOOP, AND THE THING AT THE END OF IT.
 *
 * The claim these tests exist to protect is that an act is not an increment: the same hour lands
 * three different ways depending on who it is being done to, and the difference is legible in the
 * numbers rather than only in the prose. If this file goes green-to-red the game has quietly
 * become a stat tracker with a narrator attached.
 */
import { check } from "./harness.ts";
import { newGame } from "../src/engine/state.ts";
import { generatePerson } from "../src/engine/generate.ts";
import { newMemory } from "../src/engine/memory.ts";
import { refresh, read } from "../src/engine/obedience.ts";
import { resolveAct, affinity, canDo, actDirective, matchesTaste } from "../src/engine/intimacy.ts";
import { ACT_BY_ID, FETISHES } from "../src/data/intimacy.ts";
import { ascend, nextRung, renounce, romanceOf, shiftDominion, herReach, keeperRunsTheWeek, theKeeper } from "../src/engine/romance.ts";
import { generateAsk, grantAsk, refuseAsk } from "../src/engine/asks.ts";
import { DYNAMIC_EFFECTS, resolveDynamic } from "../src/engine/dynamic.ts";
import { personCard, NARRATOR_SYSTEM } from "../src/engine/prompts.ts";
import { visualSignature, scenePrompt } from "../src/engine/portrait.ts";
import { goTo, openPlaces, isPublic, groundShove } from "../src/engine/places.ts";
import { PLACE_BY_ID } from "../src/data/places.ts";

{
  const idsFor = (id: string) => FETISHES.filter(f => matchesTaste(f.id,ACT_BY_ID[id])).map(f => f.id).sort().join();
  check("all declared matches refer to actions in the catalog",FETISHES.every(f=>f.acts.every(id=>!!ACT_BY_ID[id])));
  check("a pedicure counts as service without establishing erotic foot interest",idsFor("pedicure")==="goddess",idsFor("pedicure"));
  check("direction matters when the action has the same subject",!matchesTaste("footworship",ACT_BY_ID["make her worship"]) &&
    !matchesTaste("denial",ACT_BY_ID["deny her"]) && matchesTaste("denial",ACT_BY_ID["lock you"]));
  check("a shared tag never awards unrelated progress",!matchesTaste("sph",ACT_BY_ID["spit"]) &&
    !matchesTaste("cuckoldress",ACT_BY_ID["mock your cock"]) && !matchesTaste("keyholder",ACT_BY_ID["oral"]));
}

function planted(seed: string, opts: { fetish?: string; flaw?: string; quirk?: string } = {}) {
  const s = newGame({ seed, starting_slaves: 1 });
  const p = Object.values(s.people)[0];
  p.age = 24; p.physical_age = 24;
  p.persona.fetishes = opts.fetish ? [{ name: opts.fetish, strength: 80, known: true }] : [{ name: "none", strength: 0, known: true }];
  p.persona.flaw = opts.flaw ? { id: opts.flaw, known: true, worn: 0 } : undefined;
  p.persona.quirk = opts.quirk ? { id: opts.quirk, known: true } : undefined;
  p.body.vagina = 2; p.body.anus = 1; p.body.boobs = 500;
  p.chastity = { vagina: false, anus: false, penis: false };
  p.psyche.relaxation = 0;
  s.memory[p.id] = s.memory[p.id] ?? newMemory();
  refresh(p, s.memory[p.id]);
  return { s, p };
}

/* ── the same act, three women ──────────────────────────────────────────────────────────────── */
{
  const into = planted("into", { fetish: "buttslut" });
  const hates = planted("hates", { flaw: "hates anal" });
  const neither = planted("neither");

  const a = resolveAct(into.s, into.p, "anal");
  const b = resolveAct(hates.s, hates.p, "anal");
  const c = resolveAct(neither.s, neither.p, "anal");
  if ("error" in a || "error" in b || "error" in c) {
    check("the same act resolves for all three", false, { a, b, c });
  } else {
    check("the woman who is into it wants it", a.landing === "wanted", a);
    check("the woman with the flaw hates it", b.landing === "hated", b);
    check("and the third one is having a Tuesday", c.landing === "willing" || c.landing === "nothing" || c.landing === "endured", c);
    check("wanting it moves the bond up and hating it moves it down", a.bond > 0 && b.bond < 0, { a: a.bond, b: b.bond });
    check("hating it costs her far more resentment", b.resentment > c.resentment * 2, { hated: b.resentment, ordinary: c.resentment });
    check("and it lands on the nervous system in opposite directions", a.relaxation > b.relaxation, { a: a.relaxation, b: b.relaxation });
    check("all three got better at it either way", (a.trained.anal ?? 0) > 0 && (b.trained.anal ?? 0) > 0);
  }
}

/* ── firsts, discovery, and the long road ───────────────────────────────────────────────────── */
{
  const { s, p } = planted("first", { fetish: "cumslut" });
  p.persona.fetishes[0].known = false;
  const first = resolveAct(s, p, "oral");
  check("a first is marked as one", !("error" in first) && first.first);
  check("and it goes into the bank as a core memory", (s.memory[p.id]?.episodic ?? []).some((m) => m.core));
  check("doing the thing she is into is how you find out she is into it", p.persona.fetishes[0].known, p.persona.fetishes[0]);

  const second = resolveAct(s, p, "oral");
  check("the second time is not a first", !("error" in second) && !second.first);
  check("and the count is kept", (p.acts?.oral ?? 0) === 2, p.acts);
}

{
  // The most expensive road in the game: keep going and the flaw wears through into its mirror.
  const { s, p } = planted("wear", { flaw: "hates anal" });
  for (let i = 0; i < 130; i++) resolveAct(s, p, "anal");
  check("a flaw worked at for long enough converts into the matching quirk",
    p.persona.quirk?.id === "painal queen" && !p.persona.flaw, { quirk: p.persona.quirk, flaw: p.persona.flaw });
  check("and it cost her the entire way there", p.bond.resentment > 50, p.bond.resentment);
}

{
  // A fetish fed forever stops being a preference.
  const { s, p } = planted("para", { fetish: "buttslut" });
  for (let i = 0; i < 100; i++) resolveAct(s, p, "anal");
  check("a fetish fed long enough becomes a paraphilia", p.persona.paraphilia === "anal addict", p.persona.paraphilia);
}


/* ── the directive the narrator gets ────────────────────────────────────────────────────────── */
{
  const { s, p } = planted("directive", { flaw: "hates oral" });
  const out = resolveAct(s, p, "oral");
  if (!("error" in out)) {
    const d = actDirective(s, p, out);
    check("the directive tells the narrator how it landed", /She hates it/.test(d), d.slice(0, 200));
    check("and asks for it written explicitly", /explicit/i.test(d));
    check("and asks for the chosen act to be the whole scene", /from start to finish/i.test(d) && /whole scene/i.test(d));
  }
}

/* ── the ladder ─────────────────────────────────────────────────────────────────────────────── */
{
  // The gate that bites: a woman held by fear cannot be courted, however obedient she looks.
  const { s, p } = planted("terror");
  p.bond = { ...p.bond, bond: 10, fear: 95, resentment: 20, hope: 30, weeks_since_kindness: 1, weeks_since_cruelty: 1 };
  refresh(p, s.memory[p.id]);
  const rom = romanceOf(p);
  rom.standing = "kept";
  rom.since_week = 0;
  s.arcology.week = 40;
  const next = nextRung(s, p);
  check("terror does not get you past kept", !next?.ready, next?.blocked);
  check("and the wall says exactly why", (next?.blocked ?? []).some((b) => /fear/.test(b)), next?.blocked);

  // The same woman, held by the bond instead. Attachment is pinned: an avoidant nervous system
  // converts closeness into visibly less compliance (obedience.ts), so leaving it to the roll makes
  // this a test of what the forge happened to produce rather than of the gate.
  p.persona.attachment.style = "secure";
  p.bond = { ...p.bond, bond: 70, fear: 5, resentment: 5, hope: 60, weeks_since_kindness: 1, weeks_since_cruelty: 30 };
  for (let i = 0; i < 6; i++) {
    s.memory[p.id].episodic.push({ id: `m${i}`, content: "something good", week: 30 + i, importance: 8, charge: "warm", decay: 1, source: "lived" });
  }
  p.psyche.relaxation = 4;
  refresh(p, s.memory[p.id]);
  const better = nextRung(s, p);
  check("the bond does", !!better?.ready, better?.blocked);

  // And the same bond in an avoidant body reads as less, which is the attachment model doing its
  // job rather than a bug — she gets there, it just takes more.
  p.persona.attachment.style = "avoidant";
  refresh(p, s.memory[p.id]);
  check("the same bond in an avoidant body is not yet enough", !nextRung(s, p)?.ready, nextRung(s, p)?.blocked);
  p.bond.bond = 100;
  p.bond.hope = 95;
  p.psyche.relaxation = 6;
  refresh(p, s.memory[p.id]);
  check("but it is reachable, it just costs more", !!nextRung(s, p)?.ready, nextRung(s, p)?.blocked);
}

{
  // Time is a gate on its own: the road cannot be run in a fortnight.
  const { s, p } = planted("hurry");
  const rom = romanceOf(p);
  rom.standing = "favourite";
  rom.since_week = s.arcology.week;
  p.bond = { ...p.bond, bond: 90, fear: 0, resentment: 0, hope: 90 };
  p.psyche.relaxation = 6;
  refresh(p, s.memory[p.id]);
  check("a rung will not open the same week the last one did", !nextRung(s, p)?.ready, nextRung(s, p)?.blocked);
}

{
  // Breaking a public promise is the most expensive act in the game.
  const { s, p } = planted("betray", {});
  const other = generatePerson({ seed: "witness", age: 25 });
  s.people[other.id] = other; s.memory[other.id] = newMemory();
  const rom = romanceOf(p);
  rom.standing = "betrothed";
  const hopeBefore = other.bond.hope;
  const repBefore = s.arcology.rep;
  const lines = renounce(s, p, "you changed your mind");
  check("taking back a public promise wrecks her", p.bond.hope < 20 && p.bond.resentment > 20, { hope: p.bond.hope, resentment: p.bond.resentment });
  check("and it costs standing", s.arcology.rep < repBefore);
  check("and every other woman in the house files it", other.bond.hope < hopeBefore && lines.length >= 2, { was: hopeBefore, now: other.bond.hope });
  check("she is back to being property", p.romance?.standing === "property");
}

/* ── dominion, asks, and the inversion ──────────────────────────────────────────────────────── */
{
  const { s, p } = planted("dominion");
  const rom = romanceOf(p);
  rom.standing = "favourite";
  shiftDominion(s, p, 90, "test");
  check("she cannot take standing the rung does not give her", rom.dominion <= -20, rom.dominion);
  rom.standing = "wife";
  shiftDominion(s, p, 200, "test");
  check("a wife can", rom.dominion > 50, rom.dominion);
  check("and the reach opens as she goes", herReach(p).policy && herReach(p).assignments);
}

{
  const { s, p } = planted("asks");
  p.bond = { ...p.bond, bond: 60, fear: 5, resentment: 5, hope: 60 };
  p.health.energy = 10;
  refresh(p, s.memory[p.id]);
  const ask = generateAsk(s, p);
  check("she asks for something when she has the standing to", !!ask, ask);
  if (ask) {
    const before = romanceOf(p).dominion;
    grantAsk(s, ask);
    check("doing what she asks moves who is deciding", romanceOf(p).dominion > before, { before, now: romanceOf(p).dominion });

    const ask2 = generateAsk(s, p);
    if (ask2) {
      const mid = romanceOf(p).dominion;
      refuseAsk(s, ask2, true);
      check("putting her in her place moves it back and costs her hope", romanceOf(p).dominion < mid && p.bond.resentment > 5);
    }
  }
  // A woman with nothing does not ask for anything, and the silence is the information.
  const mute = planted("mute").p;
  mute.bond = { ...mute.bond, bond: -60, fear: 90, resentment: 80, hope: 0 };
  refresh(mute);
  check("a woman held only by fear does not ask for anything", generateAsk(s, mute) === null);
}

{
  // The far end: she runs it, and what she does with it comes off her own record.
  const cold = planted("cold");
  cold.p.persona.conscience = 0.1;
  const other = generatePerson({ seed: "underling", age: 22 });
  other.bond.read = { devotion: -40, trust: -20, label: "resistant" };
  cold.s.people[other.id] = other;
  cold.s.memory[other.id] = newMemory();
  cold.s.arcology.facilities["cellblock"].level = 1;
  cold.s.arcology.facilities["cellblock"].capacity = 4;
  const rom = romanceOf(cold.p);
  rom.standing = "keeper"; rom.dominion = 100;
  cold.s.player.owned_by = cold.p.id;
  check("the engine knows who is running the place", theKeeper(cold.s)?.id === cold.p.id);
  let moved = false;
  for (let i = 0; i < 12; i++) {
    cold.s.arcology.week++;
    const out = keeperRunsTheWeek(cold.s);
    if (out.lines.some((l) => /cellblock/.test(l.text))) moved = true;
  }
  check("a cold woman handed the arcology runs a cold arcology", moved);

  const warm = planted("warm");
  warm.p.persona.conscience = 0.9;
  const hurt = generatePerson({ seed: "hurt", age: 22 });
  hurt.health.health = -50;
  warm.s.people[hurt.id] = hurt;
  warm.s.memory[hurt.id] = newMemory();
  warm.s.arcology.facilities["spa"].level = 1;
  warm.s.arcology.facilities["spa"].capacity = 4;
  const rom2 = romanceOf(warm.p);
  rom2.standing = "keeper"; rom2.dominion = 100;
  warm.s.player.owned_by = warm.p.id;
  let pulled = false;
  for (let i = 0; i < 12; i++) {
    warm.s.arcology.week++;
    if (keeperRunsTheWeek(warm.s).lines.some((l) => /took .* off work/.test(l.text))) pulled = true;
  }
  check("and a warm one runs a warm one", pulled);
}

/* ── the guardrail on generated events ──────────────────────────────────────────────────────── */
{
  const { s, p } = planted("dyn");
  const e = { id: "e1", kind: "dynamic", person: p.id, seed: "", options: [], week: 1, severity: "notable" as const };
  s.events.push(e);
  const before = JSON.stringify(s.people);
  resolveDynamic(s, e, "d0:definitely_not_a_real_effect:9999");
  check("an effect a model invented does nothing at all", JSON.stringify(s.people) === before);
  check("every effect in the closed table is callable", Object.entries(DYNAMIC_EFFECTS).every(([, def]) => {
    try { def.run(s, p, 3); return true; } catch { return false; }
  }));
}

/* ── the rooms ──────────────────────────────────────────────────────────────────────────────── */
{
  const { s, p } = planted("rooms");
  s.arcology.facilities["brothel"].level = 1;
  s.arcology.facilities["brothel"].capacity = 4;
  p.facility = "brothel";
  s.arcology.facilities["brothel"].workers.push(p.id);

  const open = openPlaces(s).map((x) => x.id);
  check("only rooms that exist are open", open.includes("penthouse") && open.includes("brothel_floor") && !open.includes("arcade_hall"), open);

  const { place } = goTo(s, "brothel_floor");
  check("going somewhere puts you in the room with whoever works it", s.scene.present.includes(p.id) && place.id === "brothel_floor");
  check("and the room decides whether what happens is in front of people", isPublic(s));
  goTo(s, "penthouse");
  check("the suite does not", !isPublic(s));

  // The same act, in front of the arcology, costs her more than it does upstairs.
  const priv = resolveAct(s, p, "oral", { public: false });
  const pub = resolveAct(s, p, "oral", { public: true });
  if (!("error" in priv) && !("error" in pub)) {
    check("doing it in public costs her more", pub.resentment > priv.resentment && pub.relaxation < priv.relaxation, { priv, pub });
  }
}

{
  // THE ROOM GOT THERE FIRST — and it habituates, which is the difference between this and a
  // haunted house.
  const { s, p } = planted("ground");
  const bad = { id: "x", content: "the worst afternoon of her life", week: 2, importance: 9, charge: "sharp" as const, decay: 1, source: "lived" as const, where: "the cellblock" };
  s.memory[p.id].episodic.push({ ...bad }, { ...bad, id: "y", week: 3 });
  s.arcology.week = 30;
  s.arcology.facilities["cellblock"].level = 1;
  const g = groundShove(s, p, PLACE_BY_ID["cellblock_floor"]);
  check("walking into a room she has a history with lands before anybody speaks", g.shove < -0.3, g);
  check("and it is bounded — a fifth of a bad conversation", Math.abs(g.shove) <= 1.2);

  // Now she has been in it constantly. It stops announcing itself.
  for (let i = 0; i < 8; i++) {
    s.memory[p.id].episodic.push({ ...bad, id: `r${i}`, week: 28, importance: 4 });
  }
  const habituated = groundShove(s, p, PLACE_BY_ID["cellblock_floor"]);
  check("a room she is in every day stops doing it to her", Math.abs(habituated.shove) < Math.abs(g.shove), { was: g.shove, now: habituated.shove });

  // And it is personal: the same room is inert for somebody it never happened to.
  const other = generatePerson({ seed: "stranger", age: 25 });
  s.people[other.id] = other;
  s.memory[other.id] = newMemory();
  check("and it is hers, not the room's", groundShove(s, other, PLACE_BY_ID["cellblock_floor"]).shove === 0);
}

/* ── the pictures ───────────────────────────────────────────────────────────────────────────── */
{
  const { s, p } = planted("art");
  const sig = visualSignature(p, "natural");
  check("a person can be described to a sampler", sig.length > 20 && /\d+-year-old/.test(sig), sig);
  const tagged = visualSignature(p, "tags");
  check("and in the other dialect", tagged.startsWith("1girl,"), tagged);

  p.body.visual_signature = "LOCKED CLAUSE";
  s.scene.present = [p.id];
  const scene = scenePrompt(s, { act: "vaginal" });
  check("the locked clause is reused verbatim rather than re-derived", scene.prompt.includes("LOCKED CLAUSE"), scene.prompt);
  check("and the seed is held for the same room and cast", scenePrompt(s, { act: "oral" }).seed === scene.seed);
  check("a two-hander bars the crowd in the negative", /crowd/.test(scene.negative), scene.negative);
}

{
  // "you massage, kiss and suck her feet — she nothing it" went into a real scene.
  const { s, p } = planted("landed-words");
  const line = DYNAMIC_EFFECTS.act.run(s, p, "vaginal");
  check("an act from an event says how it landed in words", !/she (nothing|willing|wanted|endured|hated) it/.test(line) && / — /.test(line), line);
}

{
  // What a player can read never carries the model's instructions, and her card carries words, not scores.
  const { s, p } = planted("plain-notes");
  check("effect notes are plain words, with what to fill in kept apart", Object.values(DYNAMIC_EFFECTS).every((e) => !/value is|\bids?\b|—|negative to/.test(e.note)), Object.values(DYNAMIC_EFFECTS).map((e) => e.note));
  const card = personCard(s, p);
  check("her card says how she feels about you in words, without a score", /TOWARD YOU: [a-z ,]+\./.test(card) && !/TOWARD YOU:[^\n]*\d/.test(card), card.split("\n").find((l) => l.startsWith("TOWARD")));
  check("and the narrator is told nobody talks game", NARRATOR_SYSTEM.includes("Meta/game terminology"));
}

import { weeklyDesires } from "../src/engine/sexlife.ts";
import { preferencePair } from "../src/engine/kinks.ts";
import { requestedDirection, reversed } from "../src/engine/partnerRoles.ts";
{
  const { s, p } = planted("multiple discoveries");
  p.psyche.state = "intact";
  p.assignment = "rest";
  p.facility = undefined;
  p.persona.fetishes = ["footworship", "goddess", "findom"].map((name, i) => ({ name, known: false, strength: 80 - i * 10 }));
  check("the third preference gets a turn", preferencePair(p, 1).some(f => f.name === "findom"));
  check("a specific request takes priority", preferencePair(p, 0, "findom")[0].name === "findom");
  const o = resolveAct(s, p, "worship feet");
  check("one action reveals both matches", !("error" in o) && o.discoveredIds?.length === 2 && !!o.discovered?.includes("foot worship") && o.discovered.includes("goddess"));
  const [a,b,c] = p.persona.fetishes;
  const before = [a.strength, b.strength];
  weeklyDesires(s, p);
  check("weekly credit stays with matching interests", a.strength === before[0]+1 && b.strength === before[1]+1 && !c.known && c.strength === 60);
}
{
  const { s, p } = planted("direction");
  p.body.dick = 4; p.body.balls = 3; p.health.drugs = []; p.health.recovery_weeks = 0;
  s.player.body.vagina = null; s.player.body.dick = 4;
  for (const id of ["penetrative", "ride her", "peg you", "breed her back"]) {
    const o = resolveAct(s, p, id);
    const text = "error" in o ? "" : actDirective(s,p,o);
    check(id + " keeps the player receiving", text.includes("PLAYER receives") && text.includes("route is anal") && !text.includes("Write the owner doing") && !("error" in o) && !o.strain);
  }
  check("player request and continuation", requestedDirection("I want you to fuck me.") === "receive" && requestedDirection("Keep going!", "ride") === "ride");
  check("negation and changes clear direction", !requestedDirection("Don't fuck me", "receive") && !requestedDirection("I fuck her", "receive"));
  check("detect reversal only in narration", reversed("You enter her.", "receive") && !reversed('"You enter her." She shakes her head.', "ride") && !reversed("She enters you.", "receive"));
}
