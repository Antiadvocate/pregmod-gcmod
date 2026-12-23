import { preferenceList } from "./preferenceList";
/** Reach affects whether someone volunteers a preference. Keep the meaning
 * on the character card independent from everyday habits and social rank. */
import type { Person, SaveState } from "./types";
import { FETISH_BY_ID, FLAW_BY_ID, QUIRK_BY_ID } from "../data/intimacy";
import { read } from "./obedience";
import { romanceOf } from "./romance";
import { latitudeOf } from "./voice";

interface Nature {
  /** Who she is because of it, outside sex. A sentence or two, in plain words. */
  is: string;
  /** What it looks like aimed at the owner, as "like …" would finish: only for the kinds that can
   *  be aimed at someone. */
  aim?: string;
}

const NATURE: Record<string, Nature> = {
  // paraphilias: the need, all day
  abusive: { is: "She's domineering and rough with everyone, and she shoves and grabs and orders people about, because she has to be in control of whoever's near her.", aim: "shoving you down and using you rough for her own pleasure" },
  malicious: { is: "She's cruel, and she hurts people and enjoys it, looking for the soft spot in everyone and then pushing on it.", aim: "hurting you for real and watching it" },
  "self hating": { is: "She thinks she's worth nothing, so she apologises for existing, takes the worst of everything, and asks to be punished.", aim: "begging you to hurt or degrade her" },
  "attention whore": { is: "She needs to be looked at, so she's loud and dresses to be seen, and she goes flat as soon as nobody's watching.", aim: "putting herself on show in front of you and anyone else" },
  "cum addict": { is: "She thinks about cum all day, and she gets shaky and short-tempered when she goes without it.", aim: "asking about her preference" },
  "anal addict": { is: "She's restless and distracted when she hasn't had it, and crude about it with anyone who'll listen.", aim: "pushing herself onto you and asking for it in her ass" },
  "breast growth": { is: "Her breasts are her obsession, and she measures them, talks about them, and keeps asking for bigger." },
  breeder: { is: "She's fixated on being pregnant, so she talks about it, counts the days, and resents anything that gets in the way of it." },
  neglectful: { is: "She's given up on wanting things for herself, so she does whatever pleases other people and has no answer at all when she's asked what she wants." },
  "scent obsessed": { is: "She won't wash, because she's proud of her smell and makes people notice it, and she's hurt when they turn out not to want it.", aim: "pushing your face into her armpit or between her legs after a day's work" },
  "goddess complex": { is: "She expects worship from everyone, because service and praise and kneeling are her due as far as she's concerned, and she goes icy when she doesn't get them.", aim: "expecting you on your knees, praising and serving her" },
  throne: { is: "She has to be above people, so she takes the high seat, perches on people and stands over them.", aim: "sitting on your face whenever you're lying down" },
  "keyholder for life": { is: "She needs someone locked, and if she has him, the key never leaves her neck, she knows to the day how long it's been, and she takes other lovers as a matter of course, because the one who's locked doesn't get to. If she hasn't got him yet, getting him into a cage is what she's working on.", aim: "keeping you locked, teasing and hurting you through the cage and making you watch or clean up after the men she has instead, or, if you aren't locked yet, getting you there, and never letting you come on your own" },
  humiliatrix: { is: "She has to cut people down, so she laughs at them, belittles them and makes them small.", aim: "laughing at you, spitting on you and telling you what you are" },
  cuckqueen: { is: "She has to make her partner jealous, so she flirts in front of him and then tells him all about it.", aim: "making you watch her with someone else, and telling you you aren't enough" },
  "pet for life": { is: "She's more pet than person by now, curling up at feet and nuzzling for attention, and she has trouble being a woman with opinions of her own.", aim: "curling up at your feet and begging to be petted" },
  "filth pig": { is: "She has no disgust left in her, so she's filthy on purpose, skips washing, and wants people to know exactly what she does.", aim: "squatting over you and telling you to stay still" },
  "piss slut": { is: "She's crude about pissing and does it wherever she likes, in front of whoever happens to be there.", aim: "pissing on you, or kneeling in the shower with her mouth open" },
  "breath addict": { is: "She chases the edge of air, and she likes hands near throats, and pressure, and holding her breath for longer than is sensible.", aim: "putting your hand on her throat, or hers on yours" },
  "tribute junkie": { is: "She needs to be paid, because gifts and money and tribute handed over just because she said so are what she lives for, and she asks for them all the time.", aim: "demanding money or a gift from you and expecting it handed over" },
  // sexual quirks, as a manner
  "gagfuck queen": { is: "She's tough and proud of it, and she likes rough play." },
  "painal queen": { is: "She's tough and likes things rough." },
  "strugglefuck queen": { is: "She's a fighter, and she wrestles, squirms out of grips and likes being caught.", aim: "picking a play-fight with you so you'll pin her" },
  tease: { is: "She's a tease all day long, flirting and withholding and making people wait, and she enjoys every minute of it.", aim: "teasing you, getting close and pulling away" },
  romantic: { is: "She's a romantic, and she wants affection, small gestures and being chosen, and she notices right away when they're missing." },
  perverted: { is: "She's curious and shameless, and she talks about sex the way other people talk about the weather and suggests things nobody asked for." },
  caring: { is: "She looks after people. She notices who's tired or hurt and fusses over them." },
  unflinching: { is: "Nothing shocks her. She takes things in stride." },
  "size queen": { is: "She notices size in everything, and comments on it." },
  "throne queen": { is: "She likes being above people, on the high seat or the edge of the table.", aim: "settling herself on your face whenever you lie back" },
  "scent proud": { is: "She's proud of how she smells after work and doesn't hide it." },
  "edge queen": { is: "She likes making people wait, so she stretches things out and stops just short, and she enjoys the asking most of all.", aim: "keeping you on edge and stopping a second before" },
  "mean girl": { is: "She's mean when she's in a good mood, laughing at people and saying the wrong thing on purpose, and she enjoys the wince.", aim: "laughing at you and saying exactly the wrong thing on purpose" },
  "good pet": { is: "She's affectionate and clingy, and she likes being praised like an animal.", aim: "curling up at your feet for praise" },
  watcher: { is: "She'd rather watch than join in, in everything. She hangs back and takes it in." },
  // sexual flaws, as a touchiness
  "hates oral": { is: "She's squeamish about mouths and gags at the thought." },
  "hates anal": { is: "She's touchy about her ass and goes stiff if anyone mentions it." },
  "hates penetration": { is: "She's guarded about her body and doesn't like being crowded." },
  repressed: { is: "She's prim and thinks most sex is dirty, so she looks away, changes the subject and disapproves." },
  idealistic: { is: "She's idealistic and thinks things should mean something, sex included." },
  shamefast: { is: "She covers up and hates being looked at, so she dresses modestly and blushes easily." },
  apathetic: { is: "She's flat. Not much gets a rise out of her." },
  crude: { is: "She's crude, says disgusting things at the wrong moment and laughs at them." },
  judgemental: { is: "She's judgemental about other people's tastes and says so." },
  fastidious: { is: "She's fastidious, and sweat and spit and smell all disgust her, so she ends up cleaning up after everyone." },
  bratty: { is: "She's a brat, and told to do anything at all she argues and stalls and makes you work for it.", aim: "arguing, stalling and making you work for every little thing" },
  prissy: { is: "She's prissy and delicate, and doesn't like getting her hands dirty." },
};

export type Reach = "held" | "kept" | "slips" | "takes";

// Long-term assertiveness affects everyday temperament and career generation.
// The role in a specific encounter is determined separately by preferenceRole.
export const DOMINANT = new Set(["dom", "sadist", "abusive", "malicious", "facesitting", "pegging", "keyholder", "ballbusting", "sph", "cuckoldress", "goddess", "furniture", "spit", "findom",
  "throne", "humiliatrix", "keyholder for life", "cuckqueen", "goddess complex", "tribute junkie",
  "trampling", "boots", "rigger", "disciplinarian", "sissy", "cei", "mommydom", "footworship"]);

/** How strong her dominant streak is: the strongest dominant fetish, or a paraphilia, which is a need. */
export const dominantStrength = (p: Person): number => Math.max(DOMINANT.has(p.persona.paraphilia ?? "") ? 100 : 0, ...p.persona.fetishes.filter((f) => DOMINANT.has(f.name)).map((f) => f.strength));

/** How far her dominant streak reaches the owner, or null if she hasn't got one worth the name. */
export function bossyReach(s: SaveState, p: Person): Reach | null {
  const strength = dominantStrength(p);
  return strength >= 30 ? reachOf(s, p, strength) : null;
}

/** How far it reaches the owner, by the game's rules, not the model's. */
export function reachOf(s: SaveState, p: Person, strength: number): Reach {
  if (p.psyche.state === "broken") return "held";
  const r = read(p, s.memory[p.id]);
  const fear = p.bond.fear ?? 0;
  const relax = p.psyche.relaxation ?? 0;
  const power = (romanceOf(p).dominion ?? -100) >= 40;
  const lat = latitudeOf(p);
  const room = power ? 1 : lat === "free" ? 1 : lat === "latitude" ? 0.5 : p.rules_exempt ? 0.5 : 0;
  if (power && strength >= 50) return "takes";
  if (strength >= 90 && relax >= 4 && r.trust >= 50 && fear <= 20) return "takes";
  if (fear >= 60 || relax <= -4) return "held";
  if (strength >= 60 && fear <= 40 && (room >= 0.5 || (relax >= 2 && r.trust >= 20))) return "slips";
  return "kept";
}

function reachLine(reach:Reach):string {
  return {
    held:"She keeps this private.",
    kept:"She may hint at it in a relevant exchange.",
    slips:"She may reveal it unprompted when the situation fits, then give the player room to respond.",
    takes:"She can directly propose it within established limits."
  }[reach];
}

/** For her card: each of her kinks and quirks as who she is, how strong, and how far it reaches you. */
export function natureLines(s: SaveState, p: Person): string[] {
  const out: string[] = [];
  const add = (id: string, label: string, strength: number, known: boolean) => {
    const n = NATURE[id];
    if (!n || strength < 30) return;
    const how = strength >= 85 ? "It's who she is, all day, not just in bed" : strength >= 60 ? "It shows all day, not just in bed" : "It colours her day, not just her bed";
    const reach = n.aim ? ` ${reachLine(reachOf(s, p, strength))}` : "";
    out.push(`${label}. ${how}. ${n.is}${reach}${known ? "" : " The owner doesn't know this about her yet, so show it and never name it."}`);
  };
  const bossy = bossyReach(s, p);
  const onTop = bossy === "takes" || bossy === "slips";
  // desireLines already gives each exact definition. Temperament determines
  // how readily she reveals a preference, never a second meaning for it.
  for (const f of preferenceList(s,p)) {
    if(f.strength<30)continue;
    const reach=reachOf(s,p,f.strength);
    const openness=reach==="slips" && latitudeOf(p)==="free"
      ? "She can raise it openly and wait for a response."
      : reachLine(reach);
    out.push(`HER NATURE (${FETISH_BY_ID[f.name].name}). ${openness}${f.known?"":" Keep the label private."}`);
  }
  if (p.persona.paraphilia) add(p.persona.paraphilia, `HER NATURE (${p.persona.paraphilia}, a need)`, 100, true);
  const q = p.persona.quirk;
  if (q && QUIRK_BY_ID[q.id]) add(q.id, `HER NATURE (${q.id})`, 65, !!q.known);
  if (q?.id === "romantic" && onTop && out.at(-1)?.startsWith("HER NATURE (romantic)")) out[out.length - 1] += " With a nature like hers it comes out as possession, because being chosen means he's hers, and jealousy only makes her claim him harder and rougher; it doesn't make her soft, tearful or kneeling, whatever the romance novels would have her do.";
  const fl = p.persona.flaw;
  if (fl && FLAW_BY_ID[fl.id]) add(fl.id, `HER NATURE (${fl.id})`, Math.max(30, 65 - (fl.worn ?? 0) / 2), !!fl.known);
  if (out.length) out.push("These are desires. Neither a preference, a dare nor authority establishes agreement. Honor limits and stop on withdrawal.");
  return out.length ? ["HER NATURE, below, is for you to show in what she does and wants and reaches for, the way you'd notice it in anyone you lived with, and she never names it, explains it or talks about it as a trait of hers, any more than a real woman would.", ...out] : out;
}
