/**
 * SOCIETY — the city's habits move with what you do, the court writes laws from them, and a walk
 * through the city shows it and feeds back into it.
 */
import { check } from "./harness.ts";
import "../src/data/story/index.ts";
import { newGame } from "../src/engine/state.ts";
import { endWeek } from "../src/engine/week.ts";
import { cultureOf, drivers, pushNorm, tickCulture } from "../src/engine/culture.ts";
import { courtOf, inForce, lawsOf, tickCourt } from "../src/engine/court.ts";
import { resolveEvent } from "../src/engine/events.ts";
import { applyDeed, concludeMoment, type Deed } from "../src/engine/deeds.ts";
import { momentsOf, playMoment } from "../src/engine/moments.ts";
import { places, startWalk, walkScene } from "../src/engine/walk.ts";
import { digest } from "../src/engine/prompts.ts";
import type { SaveState } from "../src/engine/types.ts";

// The court hears citizens' petitions, so these games have the door open to them.
const game = (seed: string) => { const s = newGame({ seed, starting_slaves: 4, plot: false } as never) as SaveState; s.citizen_access = "open"; return s; };
const deed = (s: SaveState, tags: string[], pub: boolean, summary: string): Deed => ({ id: `d${s.arcology.week}-${tags[0]}`, week: s.arcology.week, summary, tags, public: pub, witnesses: [], effects: [], source: "test" });

{
  const s = game("soc-deed");
  const before = cultureOf(s).norms.reversal;
  const d = deed(s, ["owner_enslaved"], true, "You knelt in the plaza and gave yourself to Mira as her slave.");
  (s.deeds ??= []).push(d);
  tickCulture(s);
  const after = cultureOf(s).norms.reversal;
  check("a public deed moves the city", after - before >= 8, { before, after });
  check("and the breakdown says it was you", drivers(s, "reversal").some((x) => x.why.startsWith("you: ") && /Mira/.test(x.why)), drivers(s, "reversal"));
  tickCulture(s);
  check("a deed only counts once", cultureOf(s).pushes.filter((p) => p.why.includes("Mira")).length === 2, cultureOf(s).pushes.filter((p) => p.why.includes("Mira")).length);
  const priv = game("soc-private");
  (priv.deeds ??= []).push(deed(priv, ["owner_enslaved"], false, "You gave yourself to Mira in private."));
  const b2 = cultureOf(priv).norms.reversal;
  tickCulture(priv);
  check("a private one moves it less", cultureOf(priv).norms.reversal - b2 < after - before);
}

{
  const s = game("soc-court");
  s.citizen_access = "open";
  pushNorm(s, "reversal", 120, "you: knelt to Mira in the plaza");
  courtOf(s).last = -10;
  const lines = tickCourt(s);
  const e = s.events.find((x) => x.kind === "court_enact_collar_covenant");
  check("the court drafts the law the city is living by", !!e, { lines, events: s.events.map((x) => x.kind) });
  check("the petition names what you did", !!e && /names you: knelt to Mira/.test(e.seed), e?.seed);
  resolveEvent(s, e!, "sign");
  check("signing puts it in force", inForce(s, "collar_covenant") && lawsOf(s)[0].by === "you");
  check("the narrator is told the city's habits and the laws", /PUBLIC BEHAVIOR/.test(digest(s)) && /Collar Covenant/.test(digest(s)));
}

{
  const s = game("soc-ignore");
  pushNorm(s, "cruelty", 120, "you: caned a slave at the fountain");
  courtOf(s).last = -10;
  tickCourt(s);
  check("a cruel city gets the Public Discipline Act before the court", s.events.some((x) => x.kind === "court_enact_public_discipline"));
  s.arcology.week += 2;
  tickCourt(s);
  check("an unanswered case waits for you; nothing is enacted", !inForce(s, "public_discipline") && s.events.some((x) => x.kind === "court_enact_public_discipline"));
  s.arcology.week += 8;
  tickCourt(s);
  check("after eight weeks it lapses, and still nothing changes", !inForce(s, "public_discipline") && !s.events.some((x) => x.kind === "court_enact_public_discipline"));
  // You sign it yourself.
  s.arcology.week += 20; courtOf(s).last = -99;
  tickCourt(s);
  const pd = s.events.find((x) => x.kind === "court_enact_public_discipline");
  if (pd) resolveEvent(s, pd, "sign");
  check("it's law only when you sign it", inForce(s, "public_discipline") && lawsOf(s)[0].by === "you");
  // The city turns gentle: the Welfare Code replaces it.
  pushNorm(s, "cruelty", -200, "you: freed the arcade");
  s.arcology.week += 4;
  tickCourt(s);
  const e = s.events.find((x) => x.kind.startsWith("court_"));
  check("when the city swings back, the court hears it", !!e, s.events.map((x) => x.kind));
  if (e?.kind === "court_repeal_public_discipline") { resolveEvent(s, e, "repeal"); s.arcology.week += 4; tickCourt(s); }
  const w = s.events.find((x) => x.kind === "court_enact_welfare_code");
  check("the opposite law comes up", !!w, s.events.map((x) => x.kind));
  if (w) resolveEvent(s, w, "sign");
  check("and the old one is gone", inForce(s, "welfare_code") && !inForce(s, "public_discipline"));
  const her = Object.values(s.people).find((p) => p.status === "owned")!;
  her.assignment = "be confined in the arcade";
  const cash = s.arcology.cash;
  tickCourt(s);
  check("the Welfare Code fines your arcade", s.arcology.cash < cash, { cash, now: s.arcology.cash });
  lawsOf(s)[0].exempt = true;
  const cash2 = s.arcology.cash;
  tickCourt(s);
  check("unless your household is exempt", s.arcology.cash === cash2);
}

{
  const s = game("soc-veto");
  pushNorm(s, "exposure", 150, "the clubs");
  courtOf(s).last = -10;
  tickCourt(s);
  const e = s.events.find((x) => x.kind === "court_enact_nudity_ordinance")!;
  const standing = s.arcology.public_standing;
  resolveEvent(s, e, "veto");
  check("a veto costs standing", s.arcology.public_standing < standing);
  check("and pushes the city back", cultureOf(s).norms.exposure < 100);
  s.arcology.week += 4; tickCourt(s);
  check("a vetoed law doesn't come straight back", !s.events.some((x) => x.kind === "court_enact_nudity_ordinance"));
  s.arcology.week += 16; tickCourt(s);
  check("but it does come back", s.events.some((x) => x.kind === "court_enact_nudity_ordinance"));
}

{
  const s = game("soc-walk");
  check("you can walk the concourse", places(s)[0].id === "concourse" && places(s).length >= 2, places(s).map((p) => p.id));
  const c = cultureOf(s);
  for (const k of Object.keys(c.norms) as (keyof typeof c.norms)[]) c.norms[k] = 0;
  c.norms.cruelty = 95;
  const seen = places(s).map((pl) => walkScene(s, pl)).join("\n");
  check("a cruel city looks cruel on the street", /caning|chained to a railing/.test(seen), seen.slice(0, 400));
  c.norms.cruelty = -95;
  const gentle = places(s).map((pl) => walkScene(s, pl)).join("\n");
  check("a gentle one looks gentle", /says sorry|turn to stare/.test(gentle));
  lawsOf(s).push({ id: "barefoot_statute", week: 1, by: "court" });
  let law = false;
  for (let i = 0; i < 6 && !law; i++) { s.turn++; law = places(s).some((pl) => /Barefoot Statute/.test(walkScene(s, pl))); }
  check("a law in force is on the street", law);

  const her = Object.values(s.people).find((p) => p.status === "owned" && p.age >= 18)!;
  const id = startWalk(s, "concourse", her.id);
  const m = momentsOf(s).find((x) => x.id === id)!;
  check("a walk opens as a moment", m.source === "walk" && m.walk === "concourse" && m.log.length === 2);
  const r = await playMoment(s, id, "Step in and stop the man caning his slave");
  check("the walk answers without a model", r.ok && r.prose.length > 40, r.prose);
  check("with things to do next", m.options.length === 4);
  const d = await concludeMoment(s, m);
  check("ending a walk leaves a public deed", !!d && d.public, d);
}

{
  // Doctrines pull the city on their own.
  const s = game("soc-doctrine");
  s.arcology.doctrines["degradationist"] = { adoption: 100, decoration: 0, research: false, policies: {} } as never;
  for (let i = 0; i < 40; i++) { s.arcology.week++; tickCulture(s); }
  check("a degradationist city grows cruel", cultureOf(s).norms.cruelty > 30, cultureOf(s).norms.cruelty);
  check("history is kept for the chart", cultureOf(s).history.length === 40);
}

{
  // A long run: laws arrive by themselves and nothing breaks.
  const s = game("soc-run");
  s.arcology.doctrines["paternalist"] = { adoption: 90, decoration: 0, research: false, policies: {} } as never;
  // A content household: slaves who resist get forced every week (engine/compliance), and the city hears it as cruelty.
  for (const p of Object.values(s.people)) if (p.status === "owned") Object.assign(p.bond, { bond: 70, fear: 0, resentment: 0, hope: 60 });
  for (let w = 0; w < 60; w++) {
    endWeek(s);
    for (const e of s.events.filter((x) => x.kind.startsWith("court_"))) resolveEvent(s, e, "court");
    if (s.story) s.story.pending = undefined;
  }
  check("over a year, the court writes something", courtOf(s).record.length > 0, { norms: cultureOf(s).norms, record: courtOf(s).record });
  applyDeed(s, deed(s, ["cruelty"], true, "You whipped a slave in the plaza."));
}

{
  // Society events come up in an ordinary run, and campaigns and speeches move the city.
  const { CIVIC_EVENTS, startCampaign, speech, canSpeak } = await import("../src/engine/civic.ts");
  const s = game("soc-civic");
  // The paperwork among them (festivals, clinics, satire) is off unless asked for.
  s.business_events = "on";
  let seen = 0;
  for (let w = 0; w < 30; w++) {
    endWeek(s);
    for (const e of s.events.filter((x) => x.kind.startsWith("civic_") || x.kind.startsWith("court_"))) { if (e.kind.startsWith("civic_")) seen++; resolveEvent(s, e, (CIVIC_EVENTS.find((d) => d.id === e.kind)?.options[0].id) ?? "court"); }
    if (s.story) s.story.pending = undefined;
  }
  check("society events happen in a normal run", seen >= 2, seen);
  const t = game("soc-camp");
  const before = cultureOf(t).norms.feet;
  startCampaign(t, "washings");
  for (let w = 0; w < 6; w++) endWeek(t);
  check("a campaign moves its habit", cultureOf(t).norms.feet - before > 8, cultureOf(t).norms.feet - before);
  check("and the breakdown names it", drivers(t, "feet").some((d) => /campaign/.test(d.why)));
  const said = speech(t, "cruelty", -1);
  check("a speech moves the city and waits a fortnight", !!said && !canSpeak(t));
}

{
  // Laws you write.
  const { writeLaw, customLawRep, lawsBrief: brief } = await import("../src/engine/court.ts");
  const { suggestPush } = await import("../src/data/customlaws.ts");
  const s = game("soc-custom");
  s.arcology.rep = 500;
  const draft = { name: "The Kneeling Act", text: "Every citizen kneels when a slave of the owner's household passes, and washes her feet if she asks.", push: [{ norm: "reversal" as const, dir: 1 as const }, { norm: "feet" as const, dir: 1 as const }], effects: ["prestige", "tax"] };
  check("you need the reputation", !writeLaw(s, draft).ok);
  s.arcology.rep = 5000;
  const res = writeLaw(s, draft);
  check("with it, you can write a law", res.ok && lawsOf(s).some((l) => l.id.startsWith("custom_")) && !/[Tt]he The/.test(res.line), res.line);
  check("the wording suggests which way it leans", suggestPush(draft.text).some((p) => p.norm === "feet"));
  check("the narrator reads it", /Kneeling Act: Every citizen kneels/.test(brief(s)) && /Kneeling Act/.test(digest(s)), brief(s));
  check("the next one needs more", customLawRep(s) > 2000);
  const before = { rev: cultureOf(s).norms.reversal, cash: s.arcology.cash };
  for (let w = 0; w < 6; w++) { s.arcology.week++; tickCulture(s); tickCourt(s); }
  check("it pulls the city and runs every week", cultureOf(s).norms.reversal > before.rev && s.arcology.cash > before.cash, { rev: cultureOf(s).norms.reversal, cash: s.arcology.cash - before.cash });
  check("it's on the street", places(s).some((pl) => { for (let i = 0; i < 8; i++) { s.turn++; if (/Kneeling Act/.test(walkScene(s, pl))) return true; } return false; }));
  pushNorm(s, "reversal", -300, "the city turned against it");
  courtOf(s).last = -99; s.events = [];
  tickCourt(s);
  check("if the city turns hard against it, the court hears a repeal", s.events.some((e) => e.kind.startsWith("court_repeal_custom_")), s.events.map((e) => e.kind));
}

{
  // A law you write is felt: the household hears, the report says how it's kept, events come about it.
  const { writeLaw } = await import("../src/engine/court.ts");
  const s = game("soc-lawlife");
  s.arcology.rep = 9000;
  writeLaw(s, { name: "Sole Tithe", text: "Every slave shows her soles to any citizen who asks, and the citizen pays a coin for the looking.", push: [{ norm: "feet", dir: 1 }, { norm: "exposure", dir: 1 }], effects: ["tax"] });
  const her = Object.values(s.people).find((p) => p.status === "owned" && p.age >= 18)!;
  check("your slaves hear about it", s.memory[her.id].episodic.some((m) => /Sole Tithe/.test(m.content)));
  check("so does the city", s.rumors.some((r) => /Sole Tithe/.test(r.content)));
  const lines: string[] = [];
  const kinds = new Set<string>();
  for (let w = 0; w < 8; w++) {
    const rep = endWeek(s);
    lines.push(...rep.lines.map((l) => l.text));
    for (const e of s.events.filter((x) => x.kind.startsWith("law_"))) { kinds.add(e.kind); check("law events quote the law", /Sole Tithe/.test(e.seed), e.seed); resolveEvent(s, e, e.kind === "law_breach" ? "example" : e.kind === "law_household" ? "punish" : e.kind === "law_protest" ? "listen" : e.kind === "law_abroad" ? "boast" : "attend"); }
    s.events = s.events.filter((e) => !e.kind.startsWith("civic_") && !e.kind.startsWith("hh_"));
    if (s.story) s.story.pending = undefined;
  }
  check("the week after, the city answers it with an event", kinds.size >= 1, [...kinds]);
  check("the report says how the city is keeping it", lines.some((l) => /Sole Tithe/.test(l)), lines.filter((l) => /Sole|law/i.test(l)).slice(0, 4));
}

{
  // A law the city's habits are against is still kept when the city likes you and the patrols are out.
  const { writeLaw } = await import("../src/engine/court.ts");
  const { lawPulse, compliance } = await import("../src/engine/lawlife.ts");
  const { LAW_BY_ID } = await import("../src/data/laws.ts");
  const s = game("soc-lawlove");
  s.arcology.rep = 20000; s.arcology.security = 100; s.arcology.public_standing = 5;
  s.arcology.policies["curfew"] = 1; s.arcology.policies["surveillance"] = 1;
  writeLaw(s, { name: "No Respite", text: "Slaves work every hour the owner's household is awake.", push: [{ norm: "personhood", dir: -1 }], effects: ["subsidy"] });
  pushNorm(s, "personhood", 60, "the city values its slaves");
  const l = LAW_BY_ID[lawsOf(s).find((x) => x.id.startsWith("custom_"))!.id];
  check("the city's habits are against it", compliance(s, l).norms < 0, compliance(s, l));
  check("but it's kept, because they like you", compliance(s, l).total > 0, compliance(s, l));
  s.arcology.week += 1;
  const lines = lawPulse(s);
  check("and the report doesn't say it's defied", lines.length > 0 && !lines.some((x) => /ignored|defaced|defying/.test(x)), lines);
  const before = compliance(s, l).norms;
  for (let w = 0; w < 6; w++) { s.arcology.week++; lawPulse(s); }
  check("the city comes round to it over time", compliance(s, l).norms > before, { before, after: compliance(s, l).norms });
}

{
  // Propaganda for a law: the more you spend, the further it goes; a million swings a habit end to end.
  const { writeLaw } = await import("../src/engine/court.ts");
  const { propaganda, compliance } = await import("../src/engine/lawlife.ts");
  const { LAW_BY_ID } = await import("../src/data/laws.ts");
  const s = game("soc-propaganda");
  s.arcology.rep = 9000;
  writeLaw(s, { name: "Cock Forward", text: "Every slave presents herself when a citizen asks.", push: [{ norm: "exposure", dir: 1 }], effects: [] });
  const id = lawsOf(s).find((x) => x.id.startsWith("custom_"))!.id;
  pushNorm(s, "exposure", -300, "the city is prudish");
  s.arcology.cash = 500;
  check("you need the cash", /you have/i.test(propaganda(s, id, 1000000)) && cultureOf(s).norms.exposure === -100);
  s.arcology.cash = 50000;
  const small = propaganda(s, id, 50000);
  check("a small campaign moves it a little", Math.round(cultureOf(s).norms.exposure) === -90 && s.arcology.cash === 0, { small, n: cultureOf(s).norms.exposure });
  const before = compliance(s, LAW_BY_ID[id]).total;
  s.arcology.cash = 2000000;
  propaganda(s, id, 1000000);
  check("a million one-shots it", cultureOf(s).norms.exposure === 100 && s.arcology.cash === 1000000, cultureOf(s).norms.exposure);
  check("and the city keeps it", compliance(s, LAW_BY_ID[id]).total > before + 100, compliance(s, LAW_BY_ID[id]));
}

{
  // On a walk, your laws are always being lived: done to your slave if they're about slaves.
  const { writeLaw } = await import("../src/engine/court.ts");
  const { walkContext } = await import("../src/engine/walk.ts");
  const s = game("soc-walklaw");
  s.arcology.rep = 9000;
  writeLaw(s, { name: "Kneeling Act", text: "Every citizen kneels when a slave of the owner's household passes.", push: [{ norm: "reversal", dir: 1 }], effects: [] });
  cultureOf(s).norms.reversal = 40;
  const her = Object.values(s.people).find((p) => p.status === "owned" && p.age >= 18)!;
  let every = true, toHer = true;
  for (let i = 0; i < 6; i++) {
    s.turn++;
    const scene = walkScene(s, places(s)[0], her);
    if (!/Kneeling Act/.test(scene)) every = false;
    if (!new RegExp(`${her.name}[^.]*(?:stops|look|know)|for her|${her.name} walks|when they see ${her.name}|${her.name}'s collar`).test(scene)) toHer = false;
  }
  check("every walk shows your law being kept", every);
  check("and applied to the slave with you", toHer);
  check("the walk narrator is told to show it", /THE OWNER'S OWN LAWS[\s\S]*Kneeling Act/.test(walkContext(s, "concourse")));
  cultureOf(s).norms.reversal = -80;
  check("a law the city hates is shown dodged and enforced", /patrol|your law, not ours/.test(walkScene(s, places(s)[0], her)));
}

{
  // What happens on one walk stays in that place.
  const { applyDeed } = await import("../src/engine/deeds.ts");
  const { walkContext } = await import("../src/engine/walk.ts");
  const { digest: dg } = await import("../src/engine/prompts.ts");
  const s = game("soc-walkfacts");
  const pl = places(s);
  const here = pl[0].id, there = (pl[1] ?? pl[0]).id;
  applyDeed(s, { id: "dw", week: 1, summary: "You ate at Luigi's on the concourse and tipped the waiter Marco in front of everyone.", tags: [], public: true, witnesses: [], effects: [], source: "walk", where: here, fact: "Luigi's restaurant on the concourse serves the owner for free." });
  check("a walk's lasting fact doesn't become a world fact", !s.canon.some((c) => /Luigi/.test(c)) && !/Luigi's restaurant on the concourse serves/.test(dg(s)));
  check("it comes back when you walk there again", /Luigi/.test(walkContext(s, here)));
  if (there !== here) check("but not when you walk somewhere else", !/Luigi/.test(walkContext(s, there)));
}

{
  // The Compare screen: your arcology beside its neighbours and the Old World, read from the save.
  const { societies, household, contrast, figureFor } = await import("../src/engine/compare.ts");
  const s = game("soc-compare");
  const all = societies(s);
  check("yours, the neighbours, and the Old World", all[0].kind === "yours" && all.at(-1)!.kind === "oldworld" && all.length === s.arcology.neighbours.length + 2, all.map((x) => x.name));
  check("a neighbour keeps the same character each time you look", JSON.stringify(societies(s)[1].doctrines) === JSON.stringify(all[1].doctrines) && all[1].doctrines.length === 2, all[1].doctrines);
  check("the neighbours aren't all the same city", new Set(all.slice(1, -1).map((x) => JSON.stringify(x.norms))).size > 1);
  pushNorm(s, "exposure", 200, "the city goes naked");
  const open = household(societies(s)[0]);
  check("an open city's slaves go naked and barefoot", open.slave?.clothes === "no clothing" && open.slave?.shoes === "barefoot", open.slave);
  check("the Old World has no slaves to draw", !household(all.at(-1)!).slave && figureFor(all.at(-1)!, "slave") === null);
  check("the figures wear what the household says", figureFor(societies(s)[0], "slave")!.clothes === "no clothing");
  const c = contrast(societies(s)[0], all.at(-1)!);
  check("beside the Old World, the citizen comparison still runs", c.ours.length + c.theirs.length > 0 && ![...c.ours, ...c.theirs].some((l) => /Their slaves/.test(l)), c);
}

{
  // The Compare screen tells each household's day as a story, from the same numbers.
  const { societies } = await import("../src/engine/compare.ts");
  const { dayInTheLife, castOf, moving } = await import("../src/engine/comparestory.ts");
  const { writeLaw } = await import("../src/engine/court.ts");
  const s = game("soc-story");
  s.arcology.rep = 9000;
  writeLaw(s, { name: "Open Hands", text: "A slave may not be struck in a public place.", push: [{ norm: "cruelty", dir: -1 }], effects: [] });
  const all = societies(s);
  const [yours, near, old] = [all[0], all[1], all.at(-1)!];
  const day = dayInTheLife(s, yours, near, yours);
  const c = castOf(yours);
  check("five scenes, with the family named", day.length === 5 && day.join(" ").includes(c.wife) && day.join(" ").includes(c.slave), day);
  check("your own law is on the street", /Open Hands/.test(day[1]), day[1]);
  check("the cousin writes from the other place", day.at(-1)!.includes(near.name), day.at(-1));
  check("the same day tells the same story", JSON.stringify(dayInTheLife(s, yours, near, yours)) === JSON.stringify(day));
  const ow = dayInTheLife(s, old, yours, yours);
  check("the Old World has no slave, only a debt worker", /owes the man who brought her/.test(ow.join(" ")) && !/her owners/.test(ow.join(" ")), ow);
  pushNorm(s, "cruelty", 200, "the city turns cruel");
  check("a cruel city's morning has the cane in it", /cane/.test(dayInTheLife(s, societies(s)[0], near, yours)[0]));
  check("moving reads as a sentence", /^If the .+ packed up and moved from /.test(moving(near, yours)), moving(near, yours));
  const { writeBrief, readWritten } = await import("../src/engine/comparestory.ts");
  const b = writeBrief(s, yours, near);
  check("the narrator gets every law word for word, and the family", b.user.includes(c.wife) && b.user.includes('"A slave may not be struck in a public place."') && /binding and literal/.test(b.system) && /children/.test(b.system));
  const w = readWritten(yours, JSON.stringify({ citizen_clothes: "no clothing", citizen_shoes: "barefoot", husband: "nothing", slave_clothes: "a ballgown of stars", slave_collar: "a silk ribbon", slave_shoes: "barefoot", slaves: 9, story: ["one paragraph of the morning, long enough", "the street, where the law is kept by all", "the slave's day, with her errands and the grocer", "dinner", "a letter"] }));
  check("the narrator's clothes are used when they're in the wardrobe", w?.outfits.citizen_clothes === "no clothing" && w?.outfits.slave_collar === "a silk ribbon", w);
  check("and anything it made up falls back to the game's choice", !!w && w.outfits.slave_clothes !== "a ballgown of stars" && w.outfits.slaves === 5, w?.outfits);
  check("a garbled answer is refused", readWritten(yours, "I'd rather not.") === null);
}

{
  // The laws' own words beat the habits: a law that says citizens can't be dressed undresses them.
  const { societies, household, figureFor } = await import("../src/engine/compare.ts");
  const { dayInTheLife } = await import("../src/engine/comparestory.ts");
  const { writeLaw } = await import("../src/engine/court.ts");
  const s = game("soc-lawdress");
  s.arcology.rep = 9000;
  pushNorm(s, "exposure", -200, "the city is prudish");
  check("a prudish city dresses its citizens", household(societies(s)[0]).citizen.clothes !== "no clothing");
  writeLaw(s, { name: "Open Skin", text: "Citizens cannot be dressed in public.", push: [], effects: ["prestige"] });
  const x = societies(s)[0];
  check("until a law says they can't be", household(x).citizen.clothes === "no clothing" && figureFor(x, "citizen")!.clothes === "no clothing", household(x).citizen);
  check("the husband too", /nothing/.test(household(x).husband));
  check("and the story says so", /(Nobody on the concourse is dressed, citizens included|Every citizen on the concourse is naked)/.test(dayInTheLife(s, x, societies(s)[1], x)[1]));
  writeLaw(s, { name: "Covered Chattel", text: "Every slave must be covered from neck to knee.", push: [], effects: ["prestige"] });
  pushNorm(s, "exposure", 400, "the city goes open");
  check("a law covering slaves beats an open city's habits", household(societies(s)[0]).slave?.clothes !== "no clothing", household(societies(s)[0]).slave);
  const { lawDress } = await import("../src/engine/compare.ts");
  const said = (text: string) => lawDress({ ...societies(s)[0], laws: [{ name: "T", text }] });
  check("'may not wear shoes' is bare feet, not bare skin", said("Slaves may not wear shoes.").slave === undefined && said("Slaves may not wear shoes.").barefoot === true);
  check("'may not wear clothing' is naked", said("Slaves may not wear clothing on the concourse.").slave === "naked");
  check("'nobody may be dressed' covers citizens and slaves", said("Nobody may be dressed above the tenth floor.").citizen === "naked" && said("Nobody may be dressed above the tenth floor.").slave === "naked");
}

{
  // Dress codes: earned from laws, doctrines and habits together, and the page says which.
  const { dressCodeFor } = await import("../src/data/dresscodes.ts");
  const { LAW_BY_ID } = await import("../src/data/laws.ts");
  const { societies, household } = await import("../src/engine/compare.ts");
  const { decreeLaw } = await import("../src/engine/court.ts");
  const flat = { cruelty: 0, exposure: 0, personhood: 0, reversal: 0, feet: 0, manumission: 0, modification: 0, order: 0 };
  const office = dressCodeFor({ laws: ["decency_statute"], doctrines: ["professionalism"], norms: { ...flat, exposure: -30 }, prosperity: 60 });
  check("a law, a doctrine and a habit add up to one look", office.code.id === "office" && office.because.length === 3, office.because);
  const mixed = dressCodeFor({ laws: ["welfare_code"], doctrines: ["degradationist"], norms: flat, prosperity: 60 });
  check("a law outweighs a doctrine, and the doctrine still pulls", mixed.code.id === "livery" && mixed.runnerUp?.code.id === "chattel", mixed);
  check("nothing shaping a city means street clothes", dressCodeFor({ laws: [], doctrines: [], norms: flat, prosperity: 40 }).code.id === "street");
  const s = game("soc-dress");
  s.arcology.neighbours[0].doctrines = ["degradationist", "subjugationist"];
  const near = societies(s).filter((x) => x.kind === "neighbour");
  check("every neighbour's laws come from its own habits", near.every((x) => x.lawIds.every((id) => { const l = LAW_BY_ID[id]; return (x.norms[l.norm] - l.at) * l.dir >= 0; })), near.map((x) => x.lawIds));
  check("a cruel neighbour's court has passed cruel laws", near[0].lawIds.includes("public_discipline") && near[0].lawIds.includes("chattel_act"), near[0].lawIds);
  s.arcology.rep = 20000;
  decreeLaw(s, "nudity_ordinance");
  const mine = household(societies(s)[0]);
  check("a law you pass changes how your city dresses", mine.dress?.code.id === "open" && mine.dress.because.includes("the Nudity Ordinance"), mine.dress);
}
