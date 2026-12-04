/**
 * THE CITY THIS WEEK — scenes from ordinary life, written into every week report.
 *
 * The week report used to be the bookkeeping: the ledger, the weather, who died. This is the city
 * living with what you've made of it. Every week the game gathers what is true right now (each
 * law and how well it's kept, the dress code, what the gene programs do, the menials at work, the
 * public works, finished research, the weather, the wars abroad, the city's habits) into
 * candidate scenes, each set somewhere in the arcology, and picks five from different places.
 * A scene it showed in the last four weeks sits out. About one in three ends with a small choice,
 * with small consequences, which does not use up the week's event slots.
 *
 * The game writes these, for free. The narrator writes the week in full only when asked
 * (cityProseBrief): it is one model call, and it is never made on its own.
 */
import type { SaveState } from "./types";
import { clamp } from "./psyche";
import { rng } from "./rng";
import { cultureOf, cultureBrief, NORM_IDS, normLine, pushNorm } from "./culture";
import { lawsOf } from "./court";
import { LAW_BY_ID, type LawDef } from "../data/laws";
import { compliance, pushWithLaw } from "./lawlife";
import { household, societies } from "./compare";
import { genomeOf, citizenShare, slaveShare, traitsFor } from "./genome";
import { menialsOf, perHousehold } from "./menials";
import { levelOf } from "./works";
import { globeOf } from "./globe";
import { worldOf } from "./world";
import { REGION_BY_ID } from "../data/districts";
import { WEATHER } from "../data/world";
import { directionBrief } from "./direction";

export interface SceneOption { id: string; label: string; outcome: string; do: { cash?: number; standing?: number; rep?: number; crime?: number; population?: number; norm?: [string, number]; law?: [string, number] } }
export interface Scene { key: string; where: string; text: string; options?: SceneOption[]; picked?: string; result?: string }

interface Candidate extends Scene { w: number }

const WHERE = { spire: "The spire", concourse: "The concourse", residential: "The residential floors", verge: "The verge", docks: "The docks", farms: "The farms", clinics: "The clinics", market: "The market", plaza: "The plaza", works: "The works" } as const;
const LAW_PLACE: Record<string, string> = { cruelty: WHERE.market, exposure: WHERE.concourse, personhood: WHERE.market, reversal: WHERE.plaza, feet: WHERE.concourse, manumission: WHERE.plaza, modification: WHERE.clinics, order: WHERE.residential };

function lawScenes(s: SaveState, r: ReturnType<typeof rng>): Candidate[] {
  const out: Candidate[] = [];
  const ls = lawsOf(s).map((x) => LAW_BY_ID[x.id]).filter((l): l is LawDef => !!l);
  for (const l of ls) {
    const k = compliance(s, l).total;
    const where = LAW_PLACE[l.norm] ?? WHERE.concourse;
    const q = `"${l.text}"`;
    const custom = l.id.startsWith("custom_");
    if (k > 30) {
      out.push({ key: `law-kept:${l.id}`, where, w: custom ? 4.5 : 1.5, text: r.pick([
        `A tourist asks a shopkeeper why everyone does it. "It's the ${l.name}," she says, as if that explains everything, and points at the brass plaque by the door, which says ${q}`,
        `The ${l.name} is kept so completely by now that nobody can remember anyone ever arguing about it, and a schoolteacher on the ${where.toLowerCase().replace(/^the /, "")} uses it as her example of a good law when the children ask what laws are for.`,
        `A man from the Old World breaks the ${l.name} without knowing it exists, and three citizens correct him at once, politely but all talking over each other, until one of them gives up and simply reads it out to him, and it says ${q}`,
      ]) });
    } else if (k > 0) {
      out.push({ key: `law-grudge:${l.id}`, where, w: custom ? 4.5 : 1.5, text: `Two neighbours argue about the ${l.name} over the railing, one saying it's the owner's business and the other saying it's hers, and they go at it for half an hour and then both go inside and keep it anyway, because it says ${q}` });
    } else {
      out.push({ key: `law-broken:${l.id}`, where, w: custom ? 5 : 2, text: `A patrol catches a man openly breaking the ${l.name} in front of a crowd, though it says ${q} and it's on a plaque two doors down. He says he's never heard of it, and the patrol looks up at your cameras and waits to be told what you'd like done with him.`,
        options: [
          { id: "fine", label: "Fine him, loudly", outcome: "He pays, and the crowd stays to watch him do it, counting the notes along with him.", do: { cash: 300, law: [l.id, 2] } },
          { id: "stocks", label: "The stocks, for a day", outcome: "He spends the day in the stocks with the law pinned to his chest, and nobody on that floor so much as thinks about breaking it again for the rest of the month.", do: { law: [l.id, 4], standing: -0.2 } },
          { id: "warn", label: "A warning", outcome: "He's let go with a warning, and by evening everyone on the floor knows the law is the kind of thing you can talk your way out of.", do: { law: [l.id, -2], standing: 0.2 } },
        ] });
    }
  }
  return out;
}

function dressScene(s: SaveState, r: ReturnType<typeof rng>): Candidate[] {
  const yours = societies(s)[0];
  const d = household(yours).dress;
  if (!d || !d.because.length) return [];
  return [{ key: `dress:${d.code.id}`, where: WHERE.concourse, w: 1.5, text: r.pick([
    `The tailors on the commercial ring are doing a roaring trade in ${d.code.name.toLowerCase()}, and you can see why if you stand on the concourse for five minutes. ${d.code.look} There's a buyer from a neighbouring arcology sitting at a café table taking notes, and trying not to look as though he is.`,
    `A girl just off the boat from the Old World stands on the concourse in the wrong clothes, staring at everyone, until a woman takes pity on her and steers her by the elbow to a shop that sells what people wear here.`,
  ]) }];
}

function geneScenes(s: SaveState, r: ReturnType<typeof rng>): Candidate[] {
  const out: Candidate[] = [];
  const kind = s.world?.weather.kind;
  for (const e of genomeOf(s).edits) {
    const c = citizenShare(s, e), sl = slaveShare(s, e);
    if (c + sl < 0.2) continue;
    const who = c >= sl ? "citizens" : "your slaves";
    const res = e.spec.resist;
    if ((res.heat ?? 0) > 0 && (kind === "heatwave" || kind === "hot")) out.push({ key: `gene-heat:${e.id}`, where: WHERE.verge, w: 4, text: `It's ${kind === "heatwave" ? "a heatwave" : "hot"}, and the ${e.name} program shows, because the edited ${who} work right through the afternoon on the outer decks while the unedited sit in the shade with wet cloths on their necks and watch them do it.` });
    if ((res.cold ?? 0) > 0 && (kind === "freeze" || kind === "cold")) out.push({ key: `gene-cold:${e.id}`, where: WHERE.verge, w: 4, text: `The freeze bursts pipes all over the outer blocks, and the ${who} the ${e.name} program reached are out fixing them in their shirtsleeves while everyone else watches from behind the glass in three jumpers.` });
    if ((res.disease ?? 0) > 0) out.push({ key: `gene-fever:${e.id}`, where: WHERE.clinics, w: 1.5, text: `The fever ward at the clinic has only two beds filled, and both are newcomers the ${e.name} program never reached; a nurse says, to anyone who'll listen, that it used to be forty.` });
    if ((res.pollution ?? 0) > 0) out.push({ key: `gene-air:${e.id}`, where: WHERE.works, w: 1.5, text: `On a smog day the ${e.name} program's people jog the upper track without masks, and the tourists photograph them doing it.` });
    if (e.spec.health) out.push({ key: `gene-health:${e.id}`, where: WHERE.plaza, w: 1.2, text: `Men in their seventies do pull-ups on the bars in the plaza, showing off to each other, and everyone walking past knows perfectly well which program paid for that.` });
    // Every trait the program gave them, in its own words, somewhere it would show.
    for (const t of traitsFor(e.spec, c >= sl ? "citizens" : "slaves")) {
      const place = t.tag === "senses" ? WHERE.residential : t.tag === "strength" || t.tag === "endurance" ? WHERE.works : t.tag === "intellect" ? WHERE.market : t.tag === "beauty" ? WHERE.concourse : t.tag === "fertility" ? WHERE.clinics : r.pick([WHERE.plaza, WHERE.concourse, WHERE.verge, WHERE.docks]);
      const lead = r.pick([
        `You can tell the ${e.name} program's ${who} by their ${t.name}.`,
        `A visitor from a neighbouring arcology asks about the ${t.name}, and three people explain the ${e.name} program at once.`,
        `The ${t.name} the ${e.name} program gave ${who} has become ordinary.`,
      ]);
      out.push({ key: `gene-trait:${e.id}:${t.name}`, where: place, w: 2.5, text: `${lead} ${t.what}` });
    }
    // And what they look like now, when the program changed that.
    const looks = [e.spec.skin && `${e.spec.skin} skin`, e.spec.hair && `${e.spec.hair} hair`, e.spec.eyes && `${e.spec.eyes} eyes`, e.spec.height && (e.spec.height > 0 ? "the extra height" : "the lost height")].filter(Boolean) as string[];
    if (looks.length) out.push({ key: `gene-look:${e.id}`, where: WHERE.concourse, w: 1.5, text: r.pick([
      `The ${e.name} program's ${looks.join(" and ")} are everywhere on the concourse now, and the newcomers without them are the ones people look at twice.`,
      `There's a children's drawing competition on the concourse, and every family in the pictures has the ${looks.join(" and ")} of the ${e.name} program.`,
    ]) });
    if (e.target !== "slaves" && c < 0.8) out.push({ key: `gene-wait:${e.id}`, where: WHERE.clinics, w: 2, text: `There's a queue outside the gene clinic of newcomers who arrived after the ${e.name} program ran, asking how they can get it. The receptionist has a price list, and most of them read it and leave.`,
      options: [
        { id: "free", label: "A free clinic day, on the city", outcome: "The queue goes round the block and the clinic stays open until midnight, and it's the most popular thing you've done in months.", do: { cash: -6000, standing: 0.8 } },
        { id: "price", label: "Keep the price", outcome: "The queue thins out, and the ones who stay and pay are the ones who mean to stay in the city too.", do: { rep: 50 } },
      ] });
  }
  return out;
}

function menialScenes(s: SaveState, r: ReturnType<typeof rng>): Candidate[] {
  const m = s.menials ? menialsOf(s) : null;
  if (!m || !m.owned) return [];
  const out: Candidate[] = [];
  if (m.jobs.farms) out.push({ key: "men-farms", where: WHERE.farms, w: 1.5, text: `${m.jobs.farms.toLocaleString()} of your menials are on the hydroponic racks from before dawn, and the overseer calls them by the numbers on their wrists because he's never needed anything else, and the tomatoes are in the market by nine.` });
  if (m.jobs.lease) out.push({ key: "men-lease", where: WHERE.residential, w: 1.5, text: r.pick([
    `A citizen's leased menial walks his children to school a step behind them, carrying their bags, and he's had her for a year now and still doesn't know her name, because the number on her wrist has always been enough for him.`,
    `The households that lease your menials complain about the price every time and renew anyway, and there's a waiting list for the ones who can cook.`]) });
  if (m.treatment === "harsh" && m.owned > 50) out.push({ key: "men-harsh", where: WHERE.works, w: 2.5, text: `A menial in the labour gang collapses at the end of a double shift and doesn't get up. The overseer wants to know whether to send her to the clinic or to the incinerator.`,
    options: [
      { id: "clinic", label: "The clinic", outcome: "She's back on the line in a week, and the whole gang saw you send her to the clinic rather than the other place.", do: { cash: -300, norm: ["cruelty", -0.5] } },
      { id: "replace", label: "Replace her", outcome: "Another number comes up from the pens to take her place, and the gang saw that too, and they work the next shift without a word.", do: { norm: ["cruelty", 1] } },
    ] });
  if (m.jobs.public) out.push({ key: "men-public", where: WHERE.concourse, w: 1.2, text: `Your menials in public use stand at their posts on the concourse, and the citizens use them on the way to work the way they'd use a drinking fountain, hardly breaking stride.` });
  if (m.jobs.sanitation) out.push({ key: "men-sanit", where: WHERE.verge, w: 1, text: `A crew of your menials works the ducts of the verge with scrapers and hoses, and for once the air on the lower floors smells of bleach instead of the works.` });
  return out;
}

const WORK_SCENES: Record<string, string> = {
  hydroponics: "The market has fresh greens from the hydroponic towers for the first time in years, and the old women buy them just to hold them.",
  scrubbers: "The scrubber towers hum all night, and one morning a child in the verge sees a clear sky for the first time in her life and asks her mother what it is.",
  police: "A new police station opens on the residential floors, and the shopkeepers bring the officers coffee for the whole first week, which is about how long that sort of gratitude lasts.",
  housing: "Families move into the new prefab blocks with everything they own on their backs, and by Friday there are curtains up in every window.",
  amenities: "The new park is full on Sunday, with picnics, a string quartet, and a slave walking a citizen's dogs.",
  civic_media: "The civic media office's evening bulletin is on every screen in the city now, and people catch themselves humming its jingle without ever having meant to learn it.",
  hospital: "Your household's hospital wing has a waiting room with fresh flowers in it, which nobody in the household quite believes the first time they see it.",
  comforts: "The servants' quarters have hot water now, and the slaves take turns in the showers and come out singing.",
  climate_fund: "The climate fund pays for a mangrove planting in the Old World, and the photographs run in a dozen papers with your arcology's name in the caption, which is rather the point.",
};
function workScenes(s: SaveState): Candidate[] {
  return Object.entries(WORK_SCENES).filter(([id]) => levelOf(s, id) > 0).map(([id, text]) => ({ key: `works:${id}:${levelOf(s, id)}`, where: id === "hydroponics" ? WHERE.market : id === "police" || id === "housing" ? WHERE.residential : id === "amenities" ? WHERE.plaza : WHERE.works, w: 1.3, text }));
}

function worldScenes(s: SaveState, r: ReturnType<typeof rng>): Candidate[] {
  const out: Candidate[] = [];
  const w = worldOf(s);
  const def = WEATHER[w.weather.kind];
  if (def && w.weather.kind !== "clear") out.push({ key: `weather:${w.weather.kind}`, where: WHERE.verge, w: 1, text: `${def.line}${def.effect && def.effect !== "no effect" ? ` The verge always feels it first, and this time that means ${def.effect}.` : " The verge's windows are grey all day, and the lifts are full of people complaining about it to strangers, which is how you know it's really bad."}` });
  for (const [id, run] of Object.entries(w.regions)) {
    if (run.state !== "war" && run.state !== "collapse") continue;
    const reg = REGION_BY_ID[id];
    out.push({ key: `refugees:${id}:${run.since}`, where: WHERE.docks, w: 2.5, text: `A fishing boat from ${reg?.name ?? "the war"} ties up at the docks with forty people on a deck built for eight, and the harbour master, who has no idea what to do with them, wants you to tell him.`,
      options: [
        { id: "in", label: "Let them in", outcome: "They're housed in a warehouse and then in the verge, and some of them have found work by the end of the month.", do: { population: 40, crime: 1, rep: 100 } },
        { id: "buy", label: "Buy the ones worth buying", outcome: "A broker goes through them with a clipboard and takes the ones worth having, and the rest are sent back out on the tide.", do: { cash: -2000, norm: ["personhood", -0.5] } },
        { id: "away", label: "Turn them away", outcome: "The boat is towed back out past the breakwater.", do: { rep: -100 } },
      ] });
  }
  const tech = globeOf(s).tech;
  if (tech.solar_skin?.done) out.push({ key: "tech-solar", where: WHERE.spire, w: 1, text: "The solar skin on the spire catches the sunrise and turns the whole arcology gold for a minute, and the ships out at sea have started using it to find the harbour." });
  if (tech.fusion?.done) out.push({ key: "tech-fusion", where: WHERE.works, w: 1, text: "A tour group from a neighbouring arcology is shown round the fusion hall and told nothing at all, and their engineer takes a photograph anyway, and security takes the camera off him on the way out." });
  const hostile = s.arcology.neighbours.filter((n) => n.attitude <= -30);
  if (hostile.length) out.push({ key: `hostile:${hostile[0].id}`, where: WHERE.docks, w: 1.2, text: `Customs finds a crate from ${hostile[0].name} with a false bottom and nothing in it but a camera, so somebody over there badly wants to know what you're building.` });
  return out;
}

function habitScenes(s: SaveState, r: ReturnType<typeof rng>): Candidate[] {
  const n = cultureOf(s).norms;
  const strong = NORM_IDS.filter((k) => Math.abs(n[k]) >= 35);
  return strong.map((k) => ({ key: `habit:${k}:${Math.sign(n[k])}`, where: r.pick([WHERE.plaza, WHERE.concourse, WHERE.market]), w: 1, text: `${normLine(k, n[k])} You see it three times on the way from the lift to the fountain.` }));
}

function householdScenes(s: SaveState): Candidate[] {
  const out: Candidate[] = [];
  for (const p of Object.values(s.people).filter((x) => x.status === "owned" && ["whore", "public servant", "be an idol", "serve in the club"].includes(x.assignment)).slice(0, 2)) {
    out.push({ key: `hh:${p.id}:${p.assignment}`, where: p.assignment === "be an idol" ? WHERE.plaza : WHERE.concourse, w: 1.2, text: p.assignment === "be an idol" ? `${p.name}'s face is on the screen above the plaza, and a teenage girl below it is copying her hair.` : `${p.name} is working the concourse. A regular brings her a coffee first, every time.` });
  }
  const per = s.menials ? perHousehold(s) : 0;
  if (per >= 2) out.push({ key: "hh-slaves", where: WHERE.residential, w: 1, text: `On the residential floors every household has its slaves, ${per.toFixed(1)} a household on average, and in the mornings the corridors are full of them hurrying about on errands with their owners' lists in their hands.` });
  return out;
}

/* ── ordinary life: always something, somewhere ──────────────────────────────────────────────── */

type Life = { key: string; where: string; when?: (s: SaveState) => boolean; text: (s: SaveState, r: ReturnType<typeof rng>) => string };
const rich = (s: SaveState) => s.arcology.prosperity >= 90;
const poor = (s: SaveState) => s.arcology.prosperity < 45;
const LIFE: Life[] = [
  { key: "spire-lift", where: WHERE.spire, text: (s) => `The express lift to the spire is booked solid with people who want a word with the owner's staff. Most of them want a permit, and one wants to sell ${s.arcology.name} a racehorse.` },
  { key: "spire-party", where: WHERE.spire, when: rich, text: () => "A party two floors below the penthouse goes on until the sun comes up over the sea, and the noise complaints are filed in the morning, very politely, by people who weren't invited." },
  { key: "spire-cleaners", where: WHERE.spire, text: () => "Window cleaners hang off the spire in harnesses all morning, and from down in the plaza they look like beads on a string." },
  { key: "spire-view", where: WHERE.spire, text: (s) => `On a clear evening you can see ${s.arcology.neighbours[0]?.name ?? "the next arcology"} from the observation deck, and couples go up there to argue about which city is better.` },
  { key: "conc-busker", where: WHERE.concourse, text: (_s, r) => `A busker by the fountain plays ${r.pick(["an Old World love song", "a cello suite", "something on a steel drum", "a song about the owner, not entirely kind"])}, and the hat in front of her fills slowly through the afternoon.` },
  { key: "conc-sale", where: WHERE.concourse, when: (s) => !poor(s), text: () => "A shoe shop on the concourse has a sale, and the queue at nine in the morning goes past the fountain." },
  { key: "conc-closed", where: WHERE.concourse, when: poor, text: () => "Two more shopfronts on the concourse are papered over this week, and the landlord's notice on the door is already curling at the corners." },
  { key: "conc-rumour", where: WHERE.concourse, when: (s) => s.rumors.length > 0, text: (s) => { const r = [...s.rumors].sort((a, b) => b.salience - a.salience)[0]; return `Everyone on the concourse is saying the same thing this week, that ${r.content.replace(/^"|"$/g, "")}, though nobody's quite sure who said it first.`; } },
  { key: "conc-slave-errand", where: WHERE.concourse, text: () => "A slave carrying a cake box through the lunchtime crowd keeps it perfectly level the whole way, and several people stop to watch her do it, as if it were a street act." },
  { key: "res-noise", where: WHERE.residential, text: (_s, r) => `A dispute on the ${r.int(20, 80)}th floor about a neighbour's music has reached its third week and its fourth written complaint, though both households' slaves are friends and meet on the stairs to laugh about it.` },
  { key: "res-wedding", where: WHERE.residential, text: () => "A wedding party fills the corridor of the residential floors with rice and paper flowers, and the cleaners, who are slaves, are still sweeping up at midnight." },
  { key: "res-crime", where: WHERE.residential, when: (s) => s.arcology.crime >= 35, text: () => "Someone has been breaking into storage lockers on the residential floors, and residents have started padlocking their doors from the outside when they go to work." },
  { key: "res-safe", where: WHERE.residential, when: (s) => s.arcology.crime < 20, text: () => "A woman on the residential floors leaves her door open all afternoon while she airs the flat, and nobody passing thinks anything of it." },
  { key: "res-crowded", where: WHERE.residential, when: (s) => s.arcology.population > 1500, text: (s) => `The lifts on the residential floors are full every morning now, with ${Math.round(s.arcology.population).toLocaleString()} people and not enough cars, and a man has started selling coffee to the queue.` },
  { key: "verge-market", where: WHERE.verge, text: () => "The night market in the verge sells fried squid, second-hand phones and Old World cigarettes, and half the arcology comes down after midnight and then pretends it didn't." },
  { key: "verge-kids", where: WHERE.verge, text: () => "Children in the verge have chalked a hopscotch grid the length of a service corridor, and the maintenance crew steps carefully around it." },
  { key: "verge-poor", where: WHERE.verge, when: poor, text: () => "The soup kitchen in the verge runs out by eleven this week, and the ones at the back of the queue go and stand outside the next one." },
  { key: "docks-ship", where: WHERE.docks, text: (_s, r) => `A ${r.pick(["container ship", "bulk carrier", "rusting tanker", "white yacht"])} from ${r.pick(["the Gulf", "the Northern Cities", "the Archipelago", "somewhere it won't name"])} ties up at dawn, and the stevedores bet each other on what's in the sealed containers.` },
  { key: "docks-fish", where: WHERE.docks, text: () => "The fishing boats come in low in the water, and the fish market on the quay is shouting by six." },
  { key: "docks-smuggle", where: WHERE.docks, when: (s) => s.arcology.crime >= 30, text: () => "Customs finds two crates of Old World medicine in a shipment labelled machine parts, and the importer says it's a clerical error, though everyone knows what fever pills go for in the verge." },
  { key: "market-price", where: WHERE.market, text: (s) => `The price of bread is up again at the market${s.world?.economy.phase === "boom" ? ", though nobody much minds in a boom" : s.world?.economy.phase === "crash" ? ", and the stallholders are giving credit to regulars" : ""}. A stallholder writes the new price on a slate and sighs.` },
  { key: "market-slave-sale", where: WHERE.market, text: () => "At the small slave auction off the market square, a middle-aged cook goes for more than a young beauty, and the crowd murmurs about it all afternoon." },
  { key: "market-season", where: WHERE.market, text: (s) => { const w = Math.floor(((s.arcology.week - 1) % 52) / 13); return ["Spring strawberries at the market, flown in at a price only the spire pays.", "Summer: the ice seller does better business than the jeweller.", "Autumn: the market smells of roasting chestnuts, a stallholder's Old World habit.", "Winter: the market stalls sell scarves to citizens and blankets to their slaves."][w]; } },
  { key: "plaza-chess", where: WHERE.plaza, text: () => "Two old men have played chess on the same bench in the plaza every afternoon for a year, and this week, finally, one of them won." },
  { key: "plaza-speech", where: WHERE.plaza, text: (s) => `A man on a crate in the plaza gives a speech about the owner. It's ${s.arcology.public_standing >= 3 ? "full of praise, and people applaud" : s.arcology.public_standing <= -3 ? "angry, and people listen longer than he expected" : "confused, and people drift away"}.` },
  { key: "plaza-kneel", where: WHERE.plaza, when: (s) => cultureOf(s).norms.reversal >= 20, text: () => "In the plaza an owner kneels to fix his slave's sandal strap, and a couple at a café table smile at each other." },
  { key: "clinic-queue", where: WHERE.clinics, text: () => "The clinic's waiting room is full of coughs and paperwork, and a slave waits for her owner's prescription with a number in her hand." },
  { key: "clinic-surgery", where: WHERE.clinics, when: (s) => cultureOf(s).norms.modification >= 20, text: () => "The cosmetic surgery on the clinic floor is booked three months out, and the billboard outside shows a before and an after, though nobody ever looks at the before." },
  { key: "farm-dawn", where: WHERE.farms, text: () => "The farms under the arcology are lit pink by the grow lamps before dawn, and the first crates go up in the service lifts while the city sleeps." },
  { key: "works-shift", where: WHERE.works, text: () => "The shift change at the works is a river of people going one way and another river going the other. A food cart does its whole day's trade in twenty minutes." },
  { key: "works-smog", where: WHERE.works, when: (s) => (s.world?.pollution ?? 0) > 30, text: (s) => `The air by the works tastes of metal, and the pollution meter on the wall reads ${Math.round(s.world?.pollution ?? 0)}, and someone has drawn a skull next to it.` },
];
function lifeScenes(s: SaveState, r: ReturnType<typeof rng>): Candidate[] {
  return LIFE.filter((l) => !l.when || l.when(s)).map((l) => ({ key: `life:${l.key}`, where: l.where, w: 0.6, text: l.text(s, r) }));
}

/** This week's scenes: five from different places, none shown in the last four weeks. */
export function cityThisWeek(s: SaveState, n = 5): Scene[] {
  const r = rng(`citylife:${s.id}:${s.arcology.week}`);
  const seen = (s.citylife_seen ??= {});
  const all = [...lawScenes(s, r), ...dressScene(s, r), ...geneScenes(s, r), ...menialScenes(s, r), ...workScenes(s), ...worldScenes(s, r), ...habitScenes(s, r), ...householdScenes(s), ...lifeScenes(s, r)]
    .filter((c) => s.arcology.week - (seen[c.key] ?? -99) >= 4);
  const out: Scene[] = [];
  const places = new Set<string>();
  let pool = all;
  while (out.length < n && pool.length) {
    const fresh = pool.filter((c) => !places.has(c.where));
    const pick = r.weighted(fresh.length ? fresh : pool, (c) => c.w);
    out.push({ key: pick.key, where: pick.where, text: pick.text, options: pick.options });
    places.add(pick.where);
    seen[pick.key] = s.arcology.week;
    pool = pool.filter((c) => c !== pick);
  }
  // Keep the memory small.
  for (const [k, wk] of Object.entries(seen)) if (s.arcology.week - wk > 12) delete seen[k];
  return out;
}

/** Choose in a scene. Small consequences, once. */
export function chooseInScene(s: SaveState, week: number, key: string, optionId: string): string {
  const rep = s.reports.find((x) => x.week === week);
  const sc = rep?.city?.find((x) => x.key === key);
  const o = sc?.options?.find((x) => x.id === optionId);
  if (!sc || !o || sc.picked) return "";
  const a = s.arcology, d = o.do;
  if (d.cash) a.cash += d.cash;
  if (d.standing) a.public_standing = clamp(a.public_standing + d.standing, -10, 10);
  if (d.rep) a.rep = Math.max(0, a.rep + d.rep);
  if (d.crime) a.crime = clamp(a.crime + d.crime, 0, 100);
  if (d.population) a.population += d.population;
  if (d.norm) pushNorm(s, d.norm[0] as never, d.norm[1], `what you decided in ${sc.where.toLowerCase()}`);
  if (d.law) { const l = LAW_BY_ID[d.law[0]]; if (l) pushWithLaw(s, l, d.law[1], `how you handled a breach of the ${l.name}`); }
  sc.picked = o.id;
  sc.result = o.outcome;
  return o.outcome;
}

/** For the narrator, on request only: the week in full, from the scenes and everything behind them. */
export function cityProseBrief(s: SaveState, week: number): { system: string; user: string } | null {
  const rep = s.reports.find((x) => x.week === week);
  if (!rep) return null;
  const laws = lawsOf(s).map((x) => LAW_BY_ID[x.id]).filter((l): l is LawDef => !!l);
  return {
    system: "You write the weekly city column of a Free City arcology, in a dark future where slavery is legal and ordinary, and the column is about ordinary life there, told plainly and specifically in the present tense the way a local would tell it to a friend over a drink, with the small details that make a place feel lived in. Everyone in it is an adult, except for children, who are only ever children going about children's business and are kept well away from anything sexual. The laws are binding and literal and you take them exactly as they're written, word for word, with nothing added to them and no new ones made up. Show every change the gene programs made (traits, abilities, colouring, height) as it matters in ordinary life, the hidden ones as well as the ones you can see, because people live with all of them. The city's habits are simply how things are done there, and the column reports them the way the city sees them, leaving the reader to make up their own mind, and it stops when the last place has been told, without a summing-up.",
    user: [
      `THE ARCOLOGY: ${s.arcology.name}, week ${week}. Population ${Math.round(s.arcology.population).toLocaleString()}, prosperity ${Math.round(s.arcology.prosperity)}, crime ${Math.round(s.arcology.crime)}.`,
      laws.length ? `LAWS IN FORCE, WORD FOR WORD:\n${laws.map((l) => `- The ${l.name}: "${l.text}" (${compliance(s, l).total > 30 ? "kept willingly" : compliance(s, l).total > 0 ? "kept, grudgingly" : "often broken"})`).join("\n")}` : "",
      `THE CITY:\n${cultureBrief(s)}`,
      `THIS WEEK, AS THE GAME SAW IT. Keep these facts, tell them better, and add the small ordinary moments around them:`,
      ...(rep.city ?? []).map((c) => `- ${c.where}: ${c.text}${c.result ? ` (What the owner decided: ${c.result})` : ""}`),
      `ALSO THIS WEEK: ${rep.lines.slice(0, 8).map((l) => l.text).join(" | ")}`,
      directionBrief(s, "city", `column:${week}`),
      ``,
      `Write 450 to 650 words, with one short section for each place above, each headed with the place's name on its own line.`,
    ].filter(Boolean).join("\n"),
  };
}
