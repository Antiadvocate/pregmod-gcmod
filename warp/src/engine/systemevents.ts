/**
 * EVENTS THAT COME OUT OF WHAT YOU'VE BUILT — menials, leases, gene programs, your laws, public works
 * and research each throw up their own trouble, weighted by how much of it you have.
 *
 * These join the ordinary event pool (engine/events), with its cap and its six-week rest per kind.
 */
import type { SaveState } from "./types";
import { clamp } from "./psyche";
import { registerEvents, type EventDef } from "./events";
import { pushNorm } from "./culture";
import { lawsOf } from "./court";
import { LAW_BY_ID } from "../data/laws";
import { pushWithLaw } from "./lawlife";
import { menialsOf, menialPrice } from "./menials";
import { genomeOf, citizenShare } from "./genome";
import { WORKS, levelOf } from "./works";
import { globeOf } from "./globe";

const std = (s: SaveState, by: number) => { s.arcology.public_standing = clamp(s.arcology.public_standing + by, -10, 10); };
const custom = (s: SaveState) => lawsOf(s).map((x) => LAW_BY_ID[x.id]).filter((l) => l && l.id.startsWith("custom_"));
const topWork = (s: SaveState) => WORKS.filter((w) => levelOf(s, w.id) >= 2).sort((a, b) => levelOf(s, b.id) - levelOf(s, a.id))[0];

export const SYSTEM_EVENTS: EventDef[] = [
  {
    id: "sys_menial_strike", severity: "notable", endogenous: true,
    candidates: (s) => (s.menials && s.menials.owned >= 100 && s.menials.treatment === "harsh" ? [{}] : []),
    weight: (s) => 1 + (s.menials?.owned ?? 0) / 800,
    seed: (s) => `A gang of your menials on the ${menialsOf(s).jobs.farms ? "farms" : "labour lines"} sat down at dawn and won't get up, and the strange thing is that nobody is shouting, they just sit there in their rows with the numbers on their wrists and look at the overseers, and wait to see what happens.`,
    options: [
      { id: "flog", label: "Flog the front row", resolve: (s) => { const m = menialsOf(s); m.owned = Math.max(0, m.owned - 3); pushNorm(s, "cruelty", 2, "you had striking menials flogged"); return "Three of them don't survive it, and the rest are back at work well before noon, and by evening the story of it has gone all round the verge."; } },
      { id: "rations", label: "Better rations, and standard keeping", resolve: (s) => { menialsOf(s).treatment = "standard"; pushNorm(s, "personhood", 0.5, "you gave the striking menials better rations"); return "The rations improve and the whips go back in the store, and they get up off the ground and go back to work, slower than they were before, but every one of them alive."; } },
      { id: "sell", label: "Sell the whole gang on", resolve: (s) => { const m = menialsOf(s); const n = Math.min(m.owned, 40); m.owned -= n; for (const j of Object.keys(m.jobs) as (keyof typeof m.jobs)[]) m.jobs[j] = Math.min(m.jobs[j], m.owned); const cash = Math.round(n * menialPrice(s) * 0.6); s.arcology.cash += cash; return `Forty of them go back to the trade at a loss, for ¤${cash.toLocaleString()}, and whoever comes in to replace them has heard all about why.`; } },
    ],
  },
  {
    id: "sys_leased_abuse", severity: "notable", endogenous: true,
    candidates: (s) => ((s.menials?.jobs.lease ?? 0) >= 20 ? [{}] : []),
    weight: (s) => 0.8 + (s.menials?.jobs.lease ?? 0) / 400,
    seed: () => "A citizen who leases one of your menials beat her so badly that she died on his kitchen floor, and he's sent the body back with a note asking for a replacement and complaining, as an afterthought, that she was slow.",
    options: [
      { id: "fine", label: "Fine him three times her price", resolve: (s) => { const c = menialPrice(s) * 3; s.arcology.cash += c; pushNorm(s, "cruelty", -1, "you fined the citizen who killed a leased menial"); return `He pays ¤${c.toLocaleString()} and is furious about it, and word gets round every household on the lease list, so that each of them handles theirs a little more carefully from then on, out of regard for their wallets if nothing else.`; } },
      { id: "cost", label: "Charge him her price, then send a replacement", resolve: (s) => { s.arcology.cash += menialPrice(s); return "He pays her price and gets another one sent round, and the paperwork, when it's filed, calls it wear and tear."; } },
      { id: "cancel", label: "Cancel his lease, and name him", resolve: (s) => { const m = menialsOf(s); m.jobs.lease = Math.max(0, m.jobs.lease - 1); std(s, 0.4); pushNorm(s, "personhood", 1, "you shamed a citizen publicly for killing a leased menial"); return "His name goes up on the civic board for everyone to read, and within the month he's packed up and moved to a neighbouring arcology where nobody knows it."; } },
    ],
  },
  {
    id: "sys_gene_black_market", severity: "notable", endogenous: true,
    candidates: (s) => (s.genome ? genomeOf(s).edits.filter((e) => e.target !== "slaves" && citizenShare(s, e) < 0.85).map((e) => ({ facility: e.id })) : []),
    weight: () => 1.2,
    seed: (s, c) => { const e = genomeOf(s).edits.find((x) => x.id === c.facility); return `A back-room clinic out in the verge sells a knock-off of the ${e?.name ?? "gene"} program to newcomers who can't afford yours, and it's cheaper and faster and nobody has the least idea what else it does, though three of its customers are in the city hospital with fevers, which is a start.`; },
    options: [
      { id: "raid", label: "Raid it", resolve: (s) => { s.arcology.crime = clamp(s.arcology.crime - 3, 0, 100); std(s, -0.2); return "Security takes the clinic apart, and the doctor along with it, and the newcomers who paid him are left out of pocket and angry about it."; } },
      { id: "license", label: "License it, and take a cut", resolve: (s, ev) => { const e = genomeOf(s).edits.find((x) => x.id === ev.facility); if (e) e.citizens += Math.round(s.arcology.population * 0.05); s.arcology.cash += 4000; return "The doctor gets a licence and an inspector and a tax bill, and the fevers stop, and a few hundred more citizens end up taking the program than would have otherwise."; } },
      { id: "ignore", label: "Leave it", resolve: (s) => { std(s, -0.3); return "It keeps selling, the fevers go on, and people start saying your program makes you sick."; } },
    ],
  },
  {
    id: "sys_law_tourist", severity: "notable", endogenous: false,
    candidates: (s) => custom(s).map((l) => ({ facility: l!.id })),
    weight: () => 1,
    seed: (s, c) => { const l = LAW_BY_ID[c.facility ?? ""]; return `A tourist from the Old World was arrested under the ${l?.name}, which says "${l?.text}" and she says nobody told her, and now her embassy is on the phone and there's a camera crew waiting outside the civic hall to see what you'll do.`; },
    options: [
      { id: "example", label: "The law is the law", resolve: (s, e) => { const l = LAW_BY_ID[e.facility ?? ""]; if (l) pushWithLaw(s, l, 3, `a tourist was punished under the ${l.name}`); s.arcology.rep = Math.max(0, s.arcology.rep - 150); std(s, 0.4); return "She's punished exactly as a citizen would be, and the Old World papers are furious about it, and your citizens are rather proud of it, as it happens."; } },
      { id: "deport", label: "Deport her quietly", resolve: (s) => { s.arcology.rep = Math.max(0, s.arcology.rep - 30); return "She's on the next boat out, and the camera crew ends up spending the afternoon filming an empty doorway."; } },
      { id: "tour", label: "Release her with a guided tour", resolve: (s, e) => { const l = LAW_BY_ID[e.facility ?? ""]; if (l) pushWithLaw(s, l, -1, `a tourist was let off under the ${l.name}`); s.arcology.rep += 200; return "She leaves with a guidebook and a story she tells on television, and bookings out of her country go up afterwards."; } },
    ],
  },
  {
    id: "sys_works_accident", severity: "notable", endogenous: false,
    candidates: (s) => (topWork(s) ? [{}] : []),
    weight: () => 0.8,
    seed: (s) => `There's been an accident at the ${topWork(s)?.name.toLowerCase()}. A platform gave way during the night shift and four workers are in hospital, and the contractor blames the arcology while the arcology's engineer blames the contractor, and they're both waiting for you to decide which of them is right.`,
    options: [
      { id: "pay", label: "Pay the families, and fix it properly", note: "¤5,000", resolve: (s) => { s.arcology.cash -= 5000; std(s, 0.5); return "The families get paid before they've even thought to ask, and the platform is rebuilt to twice the standard it was before."; } },
      { id: "blame", label: "Blame the contractor", resolve: (s) => { s.arcology.rep = Math.max(0, s.arcology.rep - 60); return "The contractor is fired and promptly sues, and when the next job comes up nobody else in the city wants it."; } },
    ],
  },
  {
    id: "sys_research_spy", severity: "notable", endogenous: false,
    candidates: (s) => (s.globe && Object.values(globeOf(s).tech).some((t) => t.done) ? s.arcology.neighbours.filter((n) => n.attitude < 10).map((n) => ({ facility: n.id })) : []),
    weight: () => 0.7,
    seed: (s, c) => { const n = s.arcology.neighbours.find((x) => x.id === c.facility); return `Security has caught an engineer from ${n?.name} copying your research files onto a drive the size of a fingernail, and she hasn't said a single word since they took her.`; },
    options: [
      { id: "trial", label: "A public trial", resolve: (s, e) => { const n = s.arcology.neighbours.find((x) => x.id === e.facility); if (n) n.attitude = clamp(n.attitude - 12, -100, 100); pushNorm(s, "order", 2, "you tried a foreign spy in public"); return `The trial runs on every screen in the arcology for a week and she's convicted on the last day of it. ${n?.name ?? "Her employers"} recall their ambassador that same afternoon, which surprises nobody who watched the trial.`; } },
      { id: "trade", label: "Trade her back", resolve: (s, e) => { const n = s.arcology.neighbours.find((x) => x.id === e.facility); if (n) n.attitude = clamp(n.attitude + 10, -100, 100); s.arcology.cash += 8000; return `${n?.name ?? "They"} pay ¤8,000 for her along with a promise not to ask why, and relations are warmer afterwards than they have been in months.`; } },
      { id: "keep", label: "Keep her", resolve: (s) => { s.arcology.rep += 50; return "She disappears into your household's paperwork, and her employers, for reasons of their own, never once ask after her."; } },
    ],
  },
];

registerEvents(SYSTEM_EVENTS);
