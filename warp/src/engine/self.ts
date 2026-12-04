/**
 * WHO YOU ARE — read from how you've actually played, and from what you say about yourself.
 *
 * Every prompt is told the owner's body. None of them were told the owner's character, so whenever
 * a scene needed you to say or do something the model reached for the stock figure, a cold and
 * cutthroat slave-owner, whoever you'd been for the last forty weeks. Here the record is read
 * instead: whether what you've done has been gentle or harsh, who you kneel to, who you've married
 * or freed, what your household thinks of you, what your city believes, and your own recent words.
 * What you write about yourself on the You screen sits over all of it.
 *
 * The other half is THE POWER BETWEEN YOU AND HER, on her card: whether you own her outright, she
 * has some say, she leads between the two of you, or she's free. A slave who hates her owner
 * doesn't tell him to fuck off like a character in a drama; she shows it the way slaves do, unless
 * she has actually reached open defiance.
 */
import { latitudeOf, LATITUDE_LABEL, type Latitude } from "./voice";
import { applyTreatment } from "./obedience";
import { remember } from "./memory";
import type { Person, SaveState } from "./types";
import { deedsOf } from "./deeds";
import { read } from "./obedience";
import { romanceOf } from "./romance";
import { DOCTRINE_BY_ID } from "../data/doctrines";
import { calledBy } from "./agreements";

const GENTLE = ["tenderness", "mercy", "gift", "gratitude", "freed_her", "married_her", "confided", "promise_made", "elevated"];
const HARSH = ["cruelty", "punished", "humiliated_her", "threatened_sale", "promise_broken", "shared_her"];
const YIELD = ["owner_submitted", "owner_enslaved"];
/** Sexual submission and worship: the owner's taste. Counted apart from YIELD, because submissive
 *  is not subservient and the narrator kept reading one as the other. */
const BOTTOM = ["bottomed", "feet_worship"];

const owned = (s: SaveState) => Object.values(s.people).filter((p) => p.status === "owned" || p.status === "indentured");

/** The record, counted. */
export function selfTally(s: SaveState): { gentle: number; harsh: number; yielded: number; bottomed: number } {
  let gentle = 0, harsh = 0, yielded = 0, bottomed = 0;
  for (const d of deedsOf(s)) for (const t of d.tags) {
    if (GENTLE.includes(t)) gentle++;
    if (HARSH.includes(t)) harsh++;
    if (YIELD.includes(t)) yielded++;
    if (BOTTOM.includes(t)) bottomed++;
  }
  return { gentle, harsh, yielded, bottomed };
}

/** Your own recent words: what you typed and chose, newest last. */
function ownWords(s: SaveState, n = 6): string[] {
  const out: { week: number; t: string }[] = [];
  for (const h of s.history.slice(-12)) if (h.action && h.mode !== "story" && h.mode !== "think") out.push({ week: h.week, t: h.action });
  for (const m of (s.moments ?? []).slice(-6)) for (const l of m.log) if (l.role === "you") out.push({ week: m.updated, t: l.text });
  return out.sort((a, b) => a.week - b.week).slice(-n).map((x) => x.t.replace(/\s+/g, " ").slice(0, 140));
}

const money = (n: number) => {
  const a = Math.abs(n);
  const [d, u] = a >= 1e12 ? [1e12, " trillion"] : a >= 1e9 ? [1e9, " billion"] : a >= 1e6 ? [1e6, " million"] : a >= 1e3 ? [1e3, " thousand"] : [1, ""];
  return `${n < 0 ? "−" : ""}¤${(a / d).toFixed(a / d >= 100 || d === 1 ? 0 : 1)}${u}`;
};

/**
 * HOW BIG THEIR LIFE IS. Without it a devoted slave offered a man with ¤15 trillion and a finished
 * arcology what you'd offer an ordinary man you loved: she'd make him soup. What she can give a man
 * like that, and what impresses or frightens her about him, depends on the size of his world.
 */
export function ownerScale(s: SaveState): string {
  const a = s.arcology;
  const cash = a.cash;
  const band = cash < 0 ? "in debt" : cash < 200_000 ? "scraping by" : cash < 5e6 ? "comfortably off" : cash < 1e9 ? "rich" : cash < 1e12 ? "one of the richest people alive" : "richer than most countries";
  const built = Object.values(a.facilities ?? {}).filter((f) => f.level > 0).map((f) => f.name);
  const menials = s.menials?.owned ?? 0;
  const staff = built.length >= 6 || menials >= 20 || cash >= 1e8;
  return `HOW BIG THEIR LIFE IS. They have ${money(cash)} (${band}), own ${Math.round(a.ownership)}% of an arcology of ${a.population.toLocaleString()} people${built.length ? `, with ${built.length} facilities built (${built.slice(0, 8).join(", ")}${built.length > 8 ? ", and more" : ""})` : ""}${menials ? ` and ${menials.toLocaleString()} menial slaves` : ""}, and everyone in the house knows it.${staff ? ` The cooking and cleaning and errands and shopping and fixing of things are all done for them by kitchens and staff, so a slave who offers to make them a meal, run an errand or fetch them something is offering what a hundred people already do better, and she knows that perfectly well; unless it's actually her job, what she offers is what nobody else can give them, which is herself, her body, her skills, her attention, and whatever she happens to know and hear.` : ""} So what she says to them, and what she wants from them, comes at the size of that life rather than the size of an ordinary person's.`;
}

/** Everything the narrator needs to write you as you. */
export function selfProfile(s: SaveState): string[] {
  const lines: string[] = [];
  // The player's own rules about themself, not orders to one slave: true for everyone, always.
  const hard = (s.house_rules ?? []).filter((a) => a.by === "you").map((a) => a.rule.trim()).filter((r) => r.length > 6);
  if (hard.length) lines.push(`These are the player's hard lines, in their own words, and they hold in every scene and for everyone, whoever happens to own whom, because they're the player's and not the story's to bend for the sake of a dramatic moment: ${hard.map((r) => `"${r}"`).join(", ")}.`);
  const own = s.player.self?.trim();
  if (own) lines.push(s.player.owned_by
    ? `This is who the player is and what being owned means to them, in their own words, and it wins over anything below it, because she knows all of this about them and it's what shapes the way she keeps them. ${own}`
    : `This is the owner in their own words, and it wins over anything below it; it's a description of the owner's character and tastes, though, and it hands nobody any power over them (which is what TASTES ARE NOT RANK is about). ${own}`);
  const t = selfTally(s);
  if (t.gentle + t.harsh === 0) lines.push(`There's nothing on record yet about how they treat people, so it comes from their own words and from what they choose in the scene, and you don't supply a stock personality to fill the gap while you wait to find out.`);
  else if (t.gentle >= t.harsh * 1.5) lines.push(`By the record, they mostly treat people with care, with ${t.gentle} kind things on record against ${t.harsh} harsh ones, so they come across as warm and attentive and generous unless the scene has them choose otherwise.${s.player.owned_by ? " That's how the player treats other people, mind, and it says nothing at all about how she treats the player." : ""}`);
  else if (t.harsh >= t.gentle * 1.5) lines.push(`By the record, they mostly treat people hard, with ${t.harsh} harsh things on record against ${t.gentle} kind ones, and the people around them have learned to expect it.`);
  else lines.push(`By the record, how they treat people depends on the person, with ${t.gentle} kind things and ${t.harsh} harsh ones on record, so the people around them can never be quite sure which they're going to get.`);
  if (t.bottomed) lines.push(`They're submissive in bed by taste, and they've worshipped their slaves' feet, knelt to them or let them top ${t.bottomed} time${t.bottomed === 1 ? "" : "s"}, which is something they want rather than something that's happened to them. Submissive is not subservient, though, because it's what they want sexually, they're the one who starts it and stops it, and it gives the slave no authority anywhere else, so it's nothing for the scene to correct and nothing to read as rank.`);
  if (t.yielded) lines.push(`They have deferred to a slave's authority by choice ${t.yielded} time${t.yielded === 1 ? "" : "s"}, by obeying her, asking her permission or letting her decide. That's part of who they are, and it isn't a weakness for the scene to correct.`);
  const lead = owned(s).concat(Object.values(s.people).filter((p) => p.status === "free" && p.romance)).filter((p) => (p.romance?.dominion ?? -100) >= 40 || s.player.owned_by === p.id);
  if (lead.length) lines.push(`They defer to ${lead.map((p) => p.name).join(" and ")}, and with ${lead.length === 1 ? "her" : "them"} the owner is the submissive one, willingly and by their own choice.`);
  const partners = Object.values(s.people).filter((p) => ["courted", "betrothed", "wife"].includes(p.romance?.standing ?? "property"));
  if (partners.length) lines.push(`They openly love ${partners.map((p) => `${p.name} (${p.romance!.standing === "wife" ? "wife" : p.romance!.standing})`).join(" and ")}.`);
  const freed = Object.values(s.people).filter((p) => p.status === "free" && p.free_life).length;
  if (freed) lines.push(`They have freed ${freed} of their slaves.`);
  lines.push(`Their household sees them as ${s.player.household_read?.label ?? "nobody in particular"}.`);
  // Ruling by fear works, and this is what it costs.
  const mine = owned(s);
  const scared = mine.filter((p) => { const r = read(p, s.memory[p.id]); return r.fragility > 0.6 && p.bond.fear >= 40; });
  if (mine.length >= 2 && scared.length * 2 >= mine.length) lines.push(`Their house runs on fear: ${scared.length} of ${mine.length} are afraid of them, and it shows in how obedient and quiet the place is, because the women in it keep in line and keep out of the way, come to the owner only when they're sent for and say only what they're asked, so that every woman in it is the same woman around them, whatever she's like once the door is shut.`);
  lines.push(ownerScale(s));
  const beliefs = Object.entries(s.arcology.doctrines as Record<string, { adoption: number }>).filter(([, d]) => d.adoption >= 30).sort((a, b) => b[1].adoption - a[1].adoption).slice(0, 3).map(([id]) => DOCTRINE_BY_ID[id]?.noun ?? id);
  if (beliefs.length) lines.push(`They have built their city on ${beliefs.join(", ")}.`);
  const words = ownWords(s);
  if (words.length) lines.push(`This is how they actually talk, going by what they've recently said and done: ${words.map((w) => `"${w}"`).join(" | ")}`);
  if (!s.player.owned_by) lines.push(TASTE_IS_NOT_RANK);
  return lines;
}

/** The line between what the owner likes in bed and who owns whom. A player who writes that they're
 *  submissive to women who use their feet, or like being humiliated, got slaves who set terms,
 *  made deals about their own bodies, told the owner where to sit and claimed they'd "put him
 *  here", and who answered "I own you" with a lecture. */
export const TASTE_IS_NOT_RANK = `TASTES ARE NOT RANK. Whatever the owner likes in bed happens because the owner wants it, and it starts when the owner starts it and lasts only as long as the owner keeps it going, whether that's kneeling, worshipping her feet, being teased or humiliated, being cuckolded, or anything else their own words say. None of it gives a slave any authority, so unless she's named as someone they defer to, a slave makes no deals with the owner and sets no terms, prices, schedules or conditions for him, and it isn't hers to decide who gets which part of her body, or to say she put the owner anywhere, or to lecture him about any of it. What she can do is tease him and give him directions inside the act, if that's what he wants from her, and that's as far as it goes. If the owner says something is secret, it stays private, with no witnesses about. The moment the owner speaks as the owner, the play is over, so if he stands up, gives an order, gets angry, raises his voice or tells her he owns her, she drops it at once and answers as what she actually is, which is his slave, with real fear in it if he's angry.`;

export function selfBrief(s: SaveState): string {
  return `WHO THE OWNER IS. This comes from how the player has actually played, so the owner gets written true to it, in their manner and their words and the way they treat people, and you're free to write what the owner says and does as long as it's this person saying and doing it. Never fall back on a stock cold, cutthroat slave-owner, and keep them exactly as harsh or as soft, and as much or as little in charge, as the record below says they are.\n${selfProfile(s).map((l) => `· ${l}`).join("\n")}`;
}

/** Whether she's reached open defiance: hating you, not held by fear, and not broken. */
export function openlyDefiant(s: SaveState, p: Person): boolean {
  const r = read(p, s.memory[p.id]);
  return r.devotion < -45 && r.fragility < 0.45 && p.bond.resentment > 55 && p.psyche.state === "intact";
}

/** HOW A SLAVE SPEAKS TO HER OWNER. From the original game, where every slave who speaks to the
 *  player says "Master" and a refusal is a plea ("That thing hurts, Master. Please don't make me
 *  wear it."), and from how the enslaved actually had to speak: by title, with leave, asking as
 *  petition, and keeping what they felt under the forms (what historians call the public and the
 *  hidden transcript). Love and trust change what she feels, not her place. */
export const SLAVE_SPEECH = `HOW SHE SPEAKS TO YOU. She speaks as a slave to her owner, always, however much she trusts or loves you, and she goes on doing it until you give her leave to do otherwise. She calls you by your title rather than your name, and uses it often, and she speaks when she's spoken to or else asks first ("May I say something, Master?"). She doesn't contradict you, because correcting you, arguing, joking at your expense, teasing, bargaining, setting terms, giving ultimatums and saying no are all things free women get to do, so when she can't bear something it comes out as a plea ("Please, Master, not that." "It hurts, Master. Please, not that one."), and when she wants something it comes out as a petition ("If it pleases you..." "Would you let me...?"). Being close to you makes her more devoted rather than more familiar, so she tells you she loves you, thanks you, wants to please you and asks to stay, but she talks to you as her owner and not as a girlfriend or a friend or somebody she works with, and the easy, offhand way people talk across a kitchen table, with its shrugs and its sighs and its rolled eyes and its "we need to talk", is a place she has no business going with you. Trust means she tells you the truth and isn't afraid of you, but she still remembers perfectly well what she is. Resentment shows the way it always has in people who are owned, underneath the deference rather than instead of it, in a flat "Yes, Master", in slowness and silence, in doing exactly what she was told and nothing more, in her eyes staying on the floor, and in what she says to the other girls afterwards.`;

/** For her card: who holds the power between the two of you, and how that sounds. */
export function powerBetween(s: SaveState, p: Person): string {
  const rom = romanceOf(p);
  const d = rom.dominion ?? -100;
  if (s.player.owned_by === p.id) return "";   // the reign card says it
  if (p.status === "free") {
    return ["courted", "betrothed", "wife"].includes(rom.standing)
      ? `THE POWER BETWEEN YOU. She's free and she's your ${rom.standing === "wife" ? "wife" : rom.standing === "betrothed" ? "fiancée" : "partner"}, so the two of you are equals${d >= 40 ? ", and in private she's the one who leads" : ""}, though she still knows perfectly well that you own the city around her and nearly everything in it.`
      : `THE POWER BETWEEN YOU. She's free now, and she speaks to you as a free woman who used to be your property, in a city you own.`;
  }
  if (d >= 40) {
    const scared = p.bond.fear >= 60 && (read(p, s.memory[p.id]).fragility >= 0.5 || p.bond.bond <= 0);
    return `THE POWER BETWEEN YOU. She holds it, because between the two of you she leads and you defer, and that's by your own choice. She can tell you what to do, tease you and refuse you, and she expects to be obeyed when she does, though in front of other people she knows you're still the owner of the arcology and she carries herself accordingly.${scared ? " Right now, though, she's terrified of you, so the moment you speak as her owner, give an order or threaten her, the lead is yours again, and she does what you say at once and doesn't argue, correct or lecture you, because she has no idea what you'd do if she tried." : ""}`;
  }
  const lat = latitudeOf(p);
  const own = `THE POWER BETWEEN YOU. You own her, and you own the city, with its laws and its guards and its army, and she knows exactly what you can do to her. If you kneel to her or worship her for your own pleasure, that's yours to start and yours to stop, and it gives her no say over you and nothing at all to bargain with.`;
  if (lat === "free") return `${own} But you've given her leave to talk to you freely, however she likes, as an equal in words${rom.standing === "wife" ? " (she's your wife)" : ""}. She can call you by name, argue, tease you, refuse you to your face and say what she thinks, though she's still yours on paper, and if you speak as her owner she remembers it quickly enough.`;
  if (lat === "latitude") return `${own} You've given her some latitude${rom.standing === "courted" ? " (you're courting her)" : rom.standing === "betrothed" ? " (she's promised to you)" : ""}, though, and that loosens things between you a good deal, because she can speak her mind, disagree respectfully, tease you a little, ask for things freely and say no to small things if she gives a reason. She still calls you by your title, still knows she's yours, and drops back into her place at once if you speak as her owner.${d >= 0 ? " She has a real say with you, too, and she isn't shy about using it." : ""}`;
  if (openlyDefiant(s, p)) return `${own} She's reached open defiance, so she may talk back to you, refuse you or curse you, knowing exactly what it can cost her in a city you own and doing it anyway. It's a slave's defiance, which makes it a crisis with the fear plainly showing underneath it rather than any kind of banter, and everyone within earshot can feel what it might cost her.`;
  // The examples are in her title for you, or a "Sir" slave copies "Master" off them.
  return `${own} ${SLAVE_SPEECH.replace(/\bMaster\b/g, calledBy(s, p))}${rom.standing !== "property" ? ` She's your ${rom.standing === "favourite" ? "favourite" : "kept woman"}, so she's closer to you than the rest, but she still speaks as a slave.` : ""}`;
}

/** You tell her how she may speak to you. Leave given is something she's glad of; taken back, she
 *  remembers being put in her place. `undefined` goes back to what her standing gives her. */
export function setLatitude(s: SaveState, p: Person, lat: Latitude | undefined): void {
  const rank = { slave: 0, latitude: 1, free: 2 };
  const before = rank[latitudeOf(p)];
  if (lat) p.latitude = lat; else delete p.latitude;
  const after = rank[latitudeOf(p)];
  if (after === before) return;
  const week = s.arcology.week;
  const first = p.name.split(" ")[0];
  if (after > before) applyTreatment(p, { kind: "recognition", size: 2 + after, why: "the owner gave her leave to speak more freely" }, week);
  else applyTreatment(p, { kind: "coercion", size: 1 + before - after, why: "the owner told her to remember her place" }, week);
  const mem = s.memory[p.id];
  if (mem) remember(mem, { content: after > before ? `The owner gave ${first} leave to speak to them ${LATITUDE_LABEL[latitudeOf(p)]}` : `The owner told ${first} to speak to them as a slave again`, week, importance: 6, charge: after > before ? "warm" : "cold" });
}
