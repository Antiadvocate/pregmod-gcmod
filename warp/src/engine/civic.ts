/**
 * THE CITY ACTS, AND YOU PUSH BACK — society events, campaigns and speeches.
 *
 * The habits in engine/culture move by themselves; this is where they turn into things that happen
 * in the street and land on your desk, and where you get levers of your own. Society events fire
 * out of whatever the city is becoming: a beating in the plaza when it's cruel, a slave standing up
 * at a meeting when it thinks slaves are people, a parade when it's open. What you choose moves the
 * habit hard, because you did it in front of everyone. Campaigns cost money every week and push one
 * habit steadily; a speech is free, once a fortnight, and moves it a little.
 */
import type { Person, SaveState } from "./types";
import { clamp } from "./psyche";
import { cultureOf, pushNorm, NORMS, type Norm } from "./culture";
import { registerEvents, type EventDef } from "./events";
import { applyTreatment, refresh } from "./obedience";
import { startRumor } from "./social";
import { generatePerson } from "./generate";
import { newMemory } from "./memory";

const n = (s: SaveState, k: Norm) => cultureOf(s).norms[k];
const std = (s: SaveState, by: number) => { s.arcology.public_standing = clamp(s.arcology.public_standing + by, -10, 10); };
const owned = (s: SaveState): Person[] => Object.values(s.people).filter((p) => p.status === "owned" && p.age >= 18);

function civic(id: string, when: (s: SaveState) => boolean, weight: (s: SaveState) => number, seed: (s: SaveState) => string, options: EventDef["options"]): EventDef {
  return { id, severity: "notable", endogenous: true, candidates: (s) => (when(s) ? [{}] : []), weight: (s) => weight(s), seed: (s) => seed(s), options };
}

/** A slave off the street, bought or taken, who becomes yours. */
function acquire(s: SaveState, why: string): Person {
  const p = generatePerson({ seed: `civic:${s.id}:${s.arcology.week}:${why}`, week: s.arcology.week });
  p.status = "owned";
  p.assignment = "rest";
  p.origin.acquired_week = s.arcology.week;
  s.people[p.id] = p;
  s.memory[p.id] = newMemory();
  refresh(p, s.memory[p.id]);
  return p;
}

export const CIVIC_EVENTS: EventDef[] = [
  civic("civic_beating", (s) => n(s, "cruelty") > 15, (s) => 1 + n(s, "cruelty") / 25,
    () => "A man in a good coat is beating his slave with a cane in the middle of the plaza, and she's down on the tiles with her arms over her head while a crowd gathers round, some of them cheering him on. Then somebody notices you're there, and the whole crowd turns, a little at a time, to see what you'll do about it.", [
      { id: "stop", label: "Stop him", resolve: (s) => { pushNorm(s, "cruelty", -8, "you stopped a beating in the plaza"); pushNorm(s, "personhood", 4, "you stopped a beating in the plaza"); std(s, n(s, "cruelty") > 40 ? -1 : 1); return "You tell him to stop, and he does, because of who you are, and the crowd goes quiet and breaks up rather sheepishly. He takes her home, and she looks back at you over her shoulder the whole way.\n\nBy evening the concourse has two quite different stories about it, depending on who's doing the telling."; } },
      { id: "buy", label: "Buy her off him on the spot", note: "¤6,000", resolve: (s) => { s.arcology.cash -= 6000; const p = acquire(s, "plaza"); applyTreatment(p, { kind: "kindness", size: 6, why: "you bought her off the man beating her in the plaza" }, s.arcology.week); pushNorm(s, "cruelty", -5, "you bought a beaten slave off her owner"); return `You offer him six thousand for her, and he takes it before you can change your mind, so ${p.name} is yours now; she's bruised from shoulder to hip and doesn't say a single word all the way up to the penthouse.`; } },
      { id: "watch", label: "Watch", resolve: (s) => { pushNorm(s, "cruelty", 5, "you watched a beating in the plaza and did nothing"); return "You watch until he's finished, and the crowd takes that as permission and cheers louder for it, and nobody who was in the plaza that day forgets that the owner stood there and watched the whole thing through."; } },
      { id: "fine", label: "Have him fined for disturbing the peace", resolve: (s) => { pushNorm(s, "order", 5, "you had a man fined for beating his slave in the plaza"); s.arcology.cash += 500; return "Your security takes his name and fines him five hundred for making a scene, and he pays, furious, and does the rest at home, because the fine was for the noise rather than for her, and everyone in the plaza understands that perfectly well."; } },
    ]),
  civic("civic_gentle", (s) => n(s, "cruelty") < -15, (s) => 1 + -n(s, "cruelty") / 25,
    () => "A delegation of owners from the upper floors wants a word, because one of their neighbours feeds his slaves better than his tenants, lets them sleep in, and walks them to the clinic himself. They say it's making their own slaves restless, and they'd like you to say something to him about it.", [
      { id: "side", label: "Side with the neighbour", resolve: (s) => { pushNorm(s, "cruelty", -6, "you sided with the owner who treats his slaves well"); pushNorm(s, "personhood", 4, "you sided with the owner who treats his slaves well"); return "You tell them it's his house, and the delegation leaves unhappy while the neighbour sends up a bottle of wine, and the story gets around the upper floors that the owner is on the soft side."; } },
      { id: "delegation", label: "Side with the delegation", resolve: (s) => { pushNorm(s, "cruelty", 6, "you told an owner to stop spoiling his slaves"); return "You have a word with him about keeping to standards, and he listens, and cuts his slaves' rations the next week, which pleases the delegation a great deal more than it pleases his slaves."; } },
      { id: "nothing", label: "Stay out of it", resolve: () => "You say it isn't your business, and both sides go away taking that as a win, and nothing changes for anyone." },
    ]),
  civic("civic_parade", (s) => n(s, "exposure") > 25, (s) => 1 + n(s, "exposure") / 30,
    () => "The pleasure quarter wants to hold a parade for the season, with floats, music, and every slave in the quarter marching naked down the main concourse. They want your permission, and they'd love your money.", [
      { id: "fund", label: "Fund it", note: "¤5,000", resolve: (s) => { s.arcology.cash -= 5000; s.arcology.rep += 400; s.arcology.prosperity = clamp(s.arcology.prosperity + 3, 5, 200); pushNorm(s, "exposure", 10, "you funded the naked parade"); return "The parade runs down the main concourse on Saturday with your name on the lead float, and visitors come in from three cities to see it, and the concourse smells of oil and confetti for a week afterwards."; } },
      { id: "allow", label: "Allow it, but don't pay", resolve: (s) => { pushNorm(s, "exposure", 5, "you allowed the naked parade"); s.arcology.rep += 100; return "It goes ahead, smaller than it might have been and mostly the pleasure quarter's own, but it's still the loudest Saturday of the year by a long way."; } },
      { id: "forbid", label: "Forbid it", resolve: (s) => { pushNorm(s, "exposure", -8, "you forbade the naked parade"); std(s, n(s, "exposure") > 50 ? -1 : 0); return "You forbid it, so the pleasure quarter holds a smaller one indoors and makes very sure everyone knows why."; } },
    ]),
  civic("civic_modesty", (s) => n(s, "exposure") < -15, (s) => 1 + -n(s, "exposure") / 30,
    () => "A petition with four hundred signatures asks you to require slaves to be clothed in the concourse and in every shop. It was started by the office floors and the church on the residential level.", [
      { id: "back", label: "Back it", resolve: (s) => { pushNorm(s, "exposure", -8, "you backed the modesty petition"); return "You back it publicly, and the shops start turning away naked slaves by the end of the week, law or no law."; } },
      { id: "reject", label: "Reject it", resolve: (s) => { pushNorm(s, "exposure", 6, "you rejected the modesty petition"); return "You reject it, and the office floors grumble about it for weeks while the pleasure quarter throws a party in your honour."; } },
    ]),
  civic("civic_slave_speaks", (s) => n(s, "personhood") > 20, (s) => 1 + n(s, "personhood") / 25,
    () => "At the residential meeting in the civic hall, a slave has stood up at the back and asked to speak, and she says she's been sent by forty others in her block. Half the hall is shouting at her to sit down, and the chair, who has no idea what to do, looks to you.", [
      { id: "let", label: "Let her speak", resolve: (s) => { pushNorm(s, "personhood", 8, "you let a slave speak at the residential meeting"); pushNorm(s, "manumission", 3, "you let a slave speak at the residential meeting"); return "You tell the hall to let her speak, and she talks for ten minutes about rations and beds and what happens after curfew, and after the first minute nobody tries to interrupt her. Her owner doesn't look at you on the way out."; } },
      { id: "remove", label: "Have her removed", resolve: (s) => { pushNorm(s, "personhood", -8, "you had a slave removed from the residential meeting"); pushNorm(s, "order", 3, "you had a slave removed from the residential meeting"); return "Security walks her out, and most of the hall claps, and the forty slaves in her block have all heard about it by midnight."; } },
      { id: "invite", label: "Invite her up to the penthouse to talk", resolve: (s) => { pushNorm(s, "personhood", 5, "you invited a slave to the penthouse to hear her out"); startRumor(s, "the owner had a slave up to the penthouse to hear her complaints", { salience: 7 }); return "You tell her to come up tomorrow and you'll hear her out properly, and the hall doesn't know what to make of that at all, and she comes up the next day, with a list."; } },
    ]),
  civic("civic_rack", (s) => n(s, "personhood") < -25, (s) => 1 + -n(s, "personhood") / 25,
    () => "A gym on the commercial row has installed a rack outside for customers to lock their slaves in by the collar while they work out, like bicycles, and it's proving popular. Someone has written to you complaining about it, and someone else has written asking you to put racks all over the arcology.", [
      { id: "racks", label: "Put racks in every public space", note: "¤3,000", resolve: (s) => { s.arcology.cash -= 3000; pushNorm(s, "personhood", -10, "you put slave racks in every public space"); return "The racks go in by the lifts, the cafés and the fountain, and by the end of the month nobody can quite remember what the city was like before them."; } },
      { id: "remove", label: "Have it taken down", resolve: (s) => { pushNorm(s, "personhood", 6, "you had the slave rack taken down"); return "You have it taken down, and the gym owner complains to anyone who'll listen while his customers tie their slaves to the railing instead."; } },
      { id: "nothing", label: "Leave it", resolve: (s) => { pushNorm(s, "personhood", -2, "the slave rack on the commercial row"); return "You leave it, and two more shops have put racks in by the end of the week."; } },
    ]),
  civic("civic_kneeling", (s) => n(s, "reversal") > 10, (s) => 1 + n(s, "reversal") / 25,
    () => "One of the arcology's richest men was seen kneeling in the plaza to fasten his slave's sandal, and then kissing her foot. The Owners' Association has written to you asking you to say publicly that it's disgraceful.", [
      { id: "defend", label: "Defend him publicly", resolve: (s) => { pushNorm(s, "reversal", 8, "you defended the owner who knelt to his slave"); s.arcology.rep -= 200; return "You say what he does with his own slave is his business, and that you've seen worse from the Association's own members, and the letters stop, and two more owners are seen kneeling in the plaza the next week."; } },
      { id: "condemn", label: "Condemn it", resolve: (s) => { pushNorm(s, "reversal", -8, "you condemned the owner who knelt to his slave"); s.arcology.rep += 150; return "You say it's a disgrace, and the Association sends its thanks, and he isn't seen in the plaza again for a while."; } },
      { id: "nothing", label: "Say nothing", resolve: () => "You say nothing, and the Association writes again, more politely this time, and you don't answer that either, and meanwhile the owner goes on kneeling." },
    ]),
  civic("civic_satire", (s) => n(s, "reversal") < -10 && !!s.player.owned_by, (s) => 3,
    (s) => `There's a show at a club in the pleasure quarter where a comic plays you, in a collar, crawling after an actress playing ${s.people[s.player.owned_by!]?.name ?? "her"}, and it's the most popular show in the arcology by some distance.`, [
      { id: "close", label: "Have the club closed", resolve: (s) => { pushNorm(s, "order", 5, "you closed the club that mocked you"); std(s, -1); return "You have it closed, and the show moves to a basement three streets over, where being shut down by you has made it famous."; } },
      { id: "attend", label: "Go and watch it", resolve: (s) => { pushNorm(s, "reversal", 8, "you went to watch the show about your collar"); s.arcology.rep += 200; return "You go, collar and all, and sit in the front row, and the comic nearly falls off the stage when he sees you, and by the end the whole room is applauding you and the show has quietly changed its ending."; } },
      { id: "ignore", label: "Ignore it", resolve: (s) => { pushNorm(s, "reversal", -2, "the show that mocks your collar"); return "You ignore it, and it runs for another two months, and the comic adds a bit about you pretending not to have seen it."; } },
    ]),
  civic("civic_washing", (s) => n(s, "feet") > 20, (s) => 1 + n(s, "feet") / 25,
    () => "The fountain washers want to hold a public washing on the first of the month, with citizens kneeling in rows in the plaza to wash the feet of any slave who sits down. They'd like the arcology's owner to do the first one.", [
      { id: "kneel", label: "Kneel and wash the first pair yourself", resolve: (s) => { pushNorm(s, "feet", 10, "you knelt at the fountain washing"); pushNorm(s, "reversal", 4, "you knelt at the fountain washing"); return "You kneel on the wet stone and wash a slave girl's feet in front of two thousand people while she sits there shaking, and afterwards the queue of citizens waiting to kneel goes right across the plaza."; } },
      { id: "allow", label: "Allow it, but don't take part", resolve: (s) => { pushNorm(s, "feet", 4, "you allowed the fountain washing"); return "It goes ahead without you, smaller and quieter than it might have been, but there are still a few hundred people kneeling there."; } },
      { id: "forbid", label: "Forbid it", resolve: (s) => { pushNorm(s, "feet", -8, "you forbade the fountain washing"); return "You forbid it, and the washers do it anyway, a few at a time in the early morning before the patrols come round."; } },
    ]),
  civic("civic_freedwoman", (s) => n(s, "manumission") > 10, (s) => 1 + n(s, "manumission") / 25,
    () => "A freedwoman who used to belong to someone on the upper floors has applied for a licence to open a shop on the commercial row, and her old owner has objected, and the AI, which won't settle a quarrel between two citizens on its own, has sent it up to you.", [
      { id: "grant", label: "Grant the licence", resolve: (s) => { pushNorm(s, "manumission", 7, "you granted a freedwoman a shop licence"); s.arcology.prosperity = clamp(s.arcology.prosperity + 1, 5, 200); return "You grant it, and her shop opens three weeks later selling lunches to the office floors, with a queue out of the door."; } },
      { id: "deny", label: "Deny it", resolve: (s) => { pushNorm(s, "manumission", -6, "you denied a freedwoman a shop licence"); return "You deny it, and she ends up taking a job cleaning the shop she wanted to open."; } },
    ]),
  civic("civic_clinic", (s) => n(s, "modification") > 25, (s) => 1 + n(s, "modification") / 25,
    () => "A back-alley clinic in the verge has been putting in cheap implants, and three slaves have died of infections this month. The licensed clinics want it shut, but the verge says it's the only place they can afford.", [
      { id: "shut", label: "Shut it down", resolve: (s) => { pushNorm(s, "order", 4, "you shut the back-alley clinic"); pushNorm(s, "modification", -3, "you shut the back-alley clinic"); return "Security shuts it down and arrests the surgeon, and the verge is angry about it for a week and then goes back to the licensed clinics, on credit."; } },
      { id: "fund", label: "Fund a cheap licensed clinic in the verge", note: "¤8,000", resolve: (s) => { s.arcology.cash -= 8000; pushNorm(s, "modification", 8, "you funded a cheap clinic in the verge"); std(s, 1); return "You fund a clinic in the verge, with real surgeons and prices people there can actually pay, and it's booked solid for six months."; } },
      { id: "nothing", label: "Leave it alone", resolve: (s) => { pushNorm(s, "modification", 2, "the back-alley clinic"); s.arcology.crime = clamp(s.arcology.crime + 1, 0, 100); return "You leave it alone, and two more slaves die of infections before it closes on its own."; } },
    ]),
  civic("civic_arrest", (s) => n(s, "order") > 25 && owned(s).length > 0, (s) => 1 + n(s, "order") / 25,
    (s) => { const p = owned(s)[0]; return `A security unit picked up ${p.name} for being on the concourse without papers while she was on an errand for you, because that's what it was set to do, and she's in a holding cell at the civic hall now, and the AI wants to know whether you'll come down for her.`; }, [
      { id: "go", label: "Go down and get her yourself", resolve: (s) => { const p = owned(s)[0]; if (p) applyTreatment(p, { kind: "kindness", size: 4, why: "you came to the civic hall for her yourself" }, s.arcology.week); pushNorm(s, "order", -3, "you walked your slave out of a holding cell"); return "You go down yourself, and the cell opens the moment you're at the door, and she holds your sleeve all the way back to the lift."; } },
      { id: "papers", label: "Send her papers and leave it to them", resolve: (s) => { pushNorm(s, "order", 3, "you sent papers for your arrested slave"); return "You send her papers down, and she's released after six hours in the cell."; } },
      { id: "leave", label: "Leave her there overnight to learn", resolve: (s) => { const p = owned(s)[0]; if (p) applyTreatment(p, { kind: "cruelty", size: 4, why: "you left her in a cell overnight" }, s.arcology.week); pushNorm(s, "order", 5, "you left your slave in a cell to learn"); return "You leave her there overnight, and she comes back in the morning, and she always carries her papers after that."; } },
    ]),
  civic("civic_gang", (s) => n(s, "order") < -15 || s.arcology.crime > 40, (s) => 1 + s.arcology.crime / 30,
    () => "A gang in the outer ring has been snatching slaves off the street and selling them on at the docks, and three owners have lost slaves to them this month, and the AI has flagged it to you.", [
      { id: "patrols", label: "Put security units on the outer ring", note: "¤4,000", resolve: (s) => { s.arcology.cash -= 4000; s.arcology.crime = clamp(s.arcology.crime - 6, 0, 100); pushNorm(s, "order", 8, "you put patrols on the outer ring"); return "The units go in and the snatching stops within a fortnight, and so do a lot of other things people used to get up to on the outer ring."; } },
      { id: "bounty", label: "Post a bounty and let citizens deal with it", note: "¤1,500", resolve: (s) => { s.arcology.cash -= 1500; s.arcology.crime = clamp(s.arcology.crime - 3, 0, 100); pushNorm(s, "cruelty", 3, "you posted a bounty on the slave-snatchers"); pushNorm(s, "order", -2, "you let citizens hunt the slave-snatchers"); return "Two of the gang are found in the canal a week later, and the rest decide to try their luck in another city."; } },
      { id: "nothing", label: "Tell owners to guard their own", resolve: (s) => { pushNorm(s, "order", -4, "you told owners to guard their own slaves"); s.arcology.crime = clamp(s.arcology.crime + 2, 0, 100); return "You tell them to guard their own property, so owners start hiring their own muscle, and the outer ring gets a little more dangerous for everyone."; } },
    ]),
  civic("civic_festival", (s) => s.arcology.week % 12 === 0, () => 20,
    () => "It's the arcology's festival week. The committee wants to know what this year's festival should celebrate, because whatever you pick is what the city will be doing in the streets for seven days.", [
      { id: "mercy", label: "The Kind Hand: gentle owners", resolve: (s) => { pushNorm(s, "cruelty", -10, "you made the festival about gentle owners"); return "The festival hands out prizes to the gentlest owners in the arcology and the slaves get a day off, and some owners grumble about it, though most of them enter all the same."; } },
      { id: "strength", label: "The Firm Hand: discipline", resolve: (s) => { pushNorm(s, "cruelty", 8, "you made the festival about discipline"); pushNorm(s, "order", 4, "you made the festival about discipline"); return "There are public floggings on the festival stage every afternoon, and prizes for the best-trained slaves."; } },
      { id: "flesh", label: "The Flesh Fair: bodies and sex", resolve: (s) => { pushNorm(s, "exposure", 10, "you made the festival about sex"); s.arcology.rep += 200; return "For a week the concourse is one long party, and by Thursday hardly anyone in the arcology is wearing much of anything."; } },
      { id: "voices", label: "The Voices: slaves' own stories", resolve: (s) => { pushNorm(s, "personhood", 10, "you made the festival about slaves' own stories"); return "Slaves read, sing and tell their stories on the festival stage, and citizens come along to laugh, and some of them stay to listen."; } },
      { id: "feet", label: "The Washing: feet and devotion", resolve: (s) => { pushNorm(s, "feet", 10, "you made the festival about feet"); return "The fountain runs all week, and the queues of kneeling citizens go round the plaza twice."; } },
      { id: "kneel", label: "The Covenant: owners who serve", resolve: (s) => { pushNorm(s, "reversal", 10, "you made the festival about owners who serve"); return "Owners kneel to their slaves on the festival stage, one after another, to applause."; } },
    ]),
];

registerEvents(CIVIC_EVENTS);

/* ── campaigns ────────────────────────────────────────────────────────────────────────────── */

export interface CampaignDef { id: string; norm: Norm; dir: 1 | -1; name: string; what: string; cost: number }
export interface Campaign { id: string; since: number }

export const CAMPAIGNS: CampaignDef[] = [
  { id: "floggings", norm: "cruelty", dir: 1, name: "Public floggings at the fountain", what: "Punishments held in public, every week, on a stage.", cost: 1500 },
  { id: "kind_hand", norm: "cruelty", dir: -1, name: "The Kind Hand", what: "Posters, prizes and free clinics for owners who don't beat their slaves.", cost: 2000 },
  { id: "clothing_tax", norm: "exposure", dir: 1, name: "A tax on slave clothing", what: "Clothes for slaves cost more, and nakedness costs nothing.", cost: 800 },
  { id: "uniforms", norm: "exposure", dir: -1, name: "Uniform grants", what: "Free uniforms for every slave in public.", cost: 2000 },
  { id: "schools", norm: "personhood", dir: 1, name: "Slave schools, open to all", what: "Evening classes for any slave whose owner will send her.", cost: 2500 },
  { id: "numbers", norm: "personhood", dir: -1, name: "Registry numbers for names", what: "Slaves are addressed by registry number in every public office.", cost: 700 },
  { id: "covenants", norm: "reversal", dir: 1, name: "Covenant ceremonies", what: "The arcology pays for public ceremonies where owners bind themselves to slaves.", cost: 1800 },
  { id: "decorum", norm: "reversal", dir: -1, name: "The decorum pledge", what: "Owners sign a public pledge to keep their slaves in their place.", cost: 900 },
  { id: "washings", norm: "feet", dir: 1, name: "Fountain washings, funded", what: "Weekly public washings in the plaza, towels and basins provided.", cost: 1200 },
  { id: "shoes", norm: "feet", dir: -1, name: "Shoe subsidies", what: "Cheap shoes for every slave, because bare feet look poor.", cost: 1200 },
  { id: "freedom_fund", norm: "manumission", dir: 1, name: "Freedom fund", what: "The arcology matches what slaves save toward their freedom.", cost: 3000 },
  { id: "manumission_tax", norm: "manumission", dir: -1, name: "Manumission tax", what: "A heavy fee on freeing a slave.", cost: 500 },
  { id: "clinics", norm: "modification", dir: 1, name: "Clinic subsidies", what: "Implants and surgery at half price.", cost: 2500 },
  { id: "natural", norm: "modification", dir: -1, name: "Natural beauty prizes", what: "Prizes and screens celebrating unaltered bodies.", cost: 1000 },
  { id: "patrols", norm: "order", dir: 1, name: "More patrols", what: "Patrols on every floor, papers checked at the lifts.", cost: 2500 },
  { id: "open_city", norm: "order", dir: -1, name: "Pull the patrols", what: "Security pulled back to the spire, and the streets run themselves.", cost: 0 },
];
export const CAMPAIGN_BY_ID: Record<string, CampaignDef> = Object.fromEntries(CAMPAIGNS.map((c) => [c.id, c]));
export const MAX_CAMPAIGNS = 2;

export const campaignsOf = (s: SaveState): Campaign[] => (s.campaigns ??= []);

export function startCampaign(s: SaveState, id: string): string {
  const c = CAMPAIGN_BY_ID[id];
  const list = campaignsOf(s);
  if (!c || list.some((x) => x.id === id)) return "";
  if (list.length >= MAX_CAMPAIGNS) return `You can only run ${MAX_CAMPAIGNS} campaigns at once.`;
  // One direction per habit: starting the opposite ends it.
  s.campaigns = list.filter((x) => CAMPAIGN_BY_ID[x.id]?.norm !== c.norm);
  s.campaigns.push({ id, since: s.arcology.week });
  return `${c.name} starts on Monday.`;
}

export function stopCampaign(s: SaveState, id: string): void {
  s.campaigns = campaignsOf(s).filter((x) => x.id !== id);
}

/** Weekly: pay for them and push. */
export function tickCampaigns(s: SaveState): { lines: string[]; cash: number } {
  let cash = 0;
  const lines: string[] = [];
  for (const k of campaignsOf(s)) {
    const c = CAMPAIGN_BY_ID[k.id];
    if (!c) continue;
    cash -= c.cost;
    pushNorm(s, c.norm, c.dir * 2.5, `your campaign: ${c.name}`);
    if (c.id === "patrols") s.arcology.crime = clamp(s.arcology.crime - 1, 0, 100);
    if (c.id === "open_city") s.arcology.crime = clamp(s.arcology.crime + 0.5, 0, 100);
  }
  if (campaignsOf(s).length && s.arcology.week % 4 === 0) lines.push(`Your campaigns ran all month: ${campaignsOf(s).map((k) => CAMPAIGN_BY_ID[k.id]?.name).filter(Boolean).join(", ")}.`);
  return { lines, cash };
}

/* ── speeches ─────────────────────────────────────────────────────────────────────────────── */

export function canSpeak(s: SaveState): boolean {
  return s.arcology.week - (s.last_speech ?? -99) >= 2;
}

/** Address the city on one habit, one way. Free, once a fortnight; the further you push against
 *  what the city already thinks, the more it costs your standing. */
export function speech(s: SaveState, norm: Norm, dir: 1 | -1): string {
  if (!canSpeak(s)) return "";
  s.last_speech = s.arcology.week;
  const d = NORMS[norm];
  const against = (n(s, norm) * dir) < -30;
  pushNorm(s, norm, dir * 5, `your speech saying slaves' lives should be more ${dir > 0 ? d.high : d.low}`);
  if (against) std(s, -0.5);
  else s.arcology.rep += 100;
  return `You speak from the balcony over the plaza about ${d.name.toLowerCase()}, and say the city should be more ${dir > 0 ? d.high : d.low}. ${against ? "Half the plaza boos, and the other half goes home and remembers what you said." : "The plaza is with you, and it's all anyone talks about for days."}`;
}
