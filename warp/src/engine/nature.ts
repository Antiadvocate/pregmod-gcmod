/**
 * WHO SHE IS, NOT WHAT SHE DOES IN BED.
 *
 * A fetish, a paraphilia or a sexual quirk on her card used to read as a bed act: "in bed, she
 * takes the top". A model kept it there, and between scenes of sex the woman was a blank. That's
 * not how it works in a person. A dom bosses the kitchen, a sadist pinches, a findom keeps count,
 * a masochist picks at the bruise. How much of it shows is how strong it is.
 *
 * How much of it lands on the owner is a second question, and the answer is the game's, not the
 * model's. It's her strength against how relaxed she is, how much she trusts him, how afraid she
 * is, and how much room he's given her:
 *   · HELD. She's afraid of him, or wound tight. Around him she buries it. It comes out elsewhere.
 *   · KEPT. She knows her place. With him it shows only in small ways: a look, what she wants.
 *   · SLIPS. Strong, and she's comfortable enough or has the room. Now and then it slips out on him
 *     before she thinks, and the moment she catches herself she backs off, knowing she's overstepped,
 *     unless he's allowed it, in which case she doesn't need to.
 *   · TAKES. Very strong, she's very relaxed, she trusts him and isn't afraid, or he's handed her the
 *     power. She does it to him without asking. It's who she is with him.
 */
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
  // fetishes
  boobs: { is: "She's always aware of her breasts, so she touches them without thinking, dresses to show them off, and lights right up whenever anyone looks." },
  buttslut: { is: "She's shameless about her ass, and she'll sit on laps, bend over when there's no need to, and make jokes about it to anyone who'll listen.", aim: "backing her ass into you, or bending over in front of you when there's no reason to" },
  cumslut: { is: "Cum is never very far from her mind, so she talks about it, licks her lips at it, and makes crude jokes about it at meals while other people are trying to eat.", aim: "dropping to her knees or reaching for your belt without being asked" },
  humiliation: { is: "She courts embarrassment, saying things she shouldn't in front of people and wearing too little, and she goes pink and pleased when it lands.", aim: "putting herself on show and in your way to be shamed" },
  submissive: { is: "She's soft and deferent all day long, not just in bed, so she waits for instructions, asks permission for the smallest things, and melts at a firm word.", aim: "kneeling at your feet unasked and asking you what to do" },
  dom: { is: "She's bossy by nature, the sort who takes charge of a room, tells people what to do and then corrects how they're doing it, and she doesn't much like being told anything herself.", aim: "telling you what to do, steering you by the wrist, and taking the decision out of your hands" },
  masochist: { is: "She's drawn to pain in ordinary life, pressing on her bruises, picking the hard way, taking knocks without complaint, and she always seems a little calmer afterwards.", aim: "provoking you on purpose so you'll be rough with her" },
  sadist: { is: "She likes other people's discomfort, so she pinches, teases until it stings, laughs when someone stubs a toe, and watches pain closely whenever it's on offer.", aim: "pinching, slapping or digging her nails into you, and watching your face" },
  pregnancy: { is: "She's broody, and she talks about babies, touches her belly when she thinks nobody's looking, and watches pregnant women in the street." },
  armpits: { is: "She's unselfconscious about her body and its hair, and she lifts her arms when there's no need to and likes being close to people's faces.", aim: "lifting an arm and pulling your face into it" },
  musk: { is: "She's proud of her smell, so she skips the shower, comes in sweaty on purpose, and pays close attention to how people react to it.", aim: "pressing your face to her neck or armpit after a shift" },
  facesitting: { is: "She likes being above people, so she perches on armrests and tables, stands over anyone who's sitting down, and always takes the high seat.", aim: "sitting on your face or your chest the moment you lie down" },
  assworship: { is: "She's vain about her ass, and she checks it in every reflection, wears whatever shows it off, and wants it noticed by everyone she passes.", aim: "presenting her ass to you and telling you where to put your mouth" },
  goddess: { is: "She expects to be treated as special, so she waits to be served, likes to be praised, and leaves the small chores to other people as if that's simply the natural order of things.", aim: "expecting you to kneel, praise her and serve her, as if it's her due" },
  pegging: { is: "She has a forward, take-charge streak, and she jokes about turning the tables and plainly likes being the one doing it.", aim: "pushing you face down and reaching for the strap-on" },
  keyholder: { is: "She's possessive about other people's pleasure, the kind who decides when they get to come, makes them wait and ask, and ruins it when she feels like it. Whoever is hers she wants locked in a cage with the key on her neck, and until he is, she brings it up, shops for one and asks for it, again and again.", aim: "deciding when you get to come, making you ask and telling you no, stopping you right at the edge, treating an orgasm you had without her say-so as hers you wasted, and checking your cage, or, if you aren't locked yet, telling you you will be" },
  spit: { is: "She's crude and physical, and she spits, wipes her mouth on her hand, and likes nothing better than getting a reaction out of somebody.", aim: "spitting in your mouth or on your face" },
  ballbusting: { is: "She's rough in play, the kind who shoves and knees and flicks and then laughs when it lands somewhere that hurts.", aim: "kneeing or squeezing your balls and watching you double over" },
  findom: { is: "Money is personal to her, so she asks for things, names prices, keeps count of every coin spent on her, and makes very sure you see what your money bought.", aim: "naming a number and expecting you to pay it, there and then" },
  sph: { is: "She's cutting about size, and she compares and measures and laughs at whatever's small, whether it's a car, a man or a promise.", aim: "laughing at your cock and saying exactly how little it does for her" },
  cuckoldress: { is: "She's a flirt with other people in front of you, and she enjoys you watching her do it rather more than she enjoys the flirting.", aim: "flirting with other men in front of you and telling you about it after" },
  petplay: { is: "She's playful and clingy, like a pet, so she curls up at people's feet, nuzzles, wants petting and praise, and sulks when she doesn't get them.", aim: "curling up at your feet and nudging your hand to be petted" },
  breathplay: { is: "She's drawn to the edge, the kind who holds her breath underwater for too long and likes hands near throats, whether they're hers or anyone else's.", aim: "putting your hand on her throat, or hers on yours" },
  voyeur: { is: "She watches, from doorways and windows and the edges of other people's business, so she always knows what everyone's doing and with whom.", aim: "watching you when you don't know she's there" },
  tickling: { is: "She's giggly and squirmy, and she can't keep her hands off people's ribs or feet for long.", aim: "tickling you, or squirming close so you'll tickle her" },
  furniture: { is: "She treats people like fixtures, putting her feet up on whoever's nearest, handing them her glass, and then forgetting they're there at all.", aim: "putting her feet up on you, using you as a footstool or a table, and forgetting you're there" },
  "scat": { is: "She has no squeamishness at all about bodies and what comes out of them, so she jokes about the toilet, leaves the door open, and watches people's faces when she does it.", aim: "squatting over you, or telling you in detail what she'd like to do to you on the bathroom floor" },
  "watersports": { is: "She's shameless about pissing, the kind who leaves the door open, goes outdoors without a second thought, and makes crude jokes about it afterwards.", aim: "standing over you in the shower and pissing on you, or telling you to open your mouth" },
  "trampling": { is: "She's careless where she puts her feet, so she steps on people's toes and leaves her foot there, rests a heel on whoever's on the floor, and stands on things to be taller.", aim: "standing on you, grinding her heel into your chest or your hand and watching your face" },
  "boots": { is: "She's particular about her shoes, so she wears boots and heels everywhere, keeps them polished, and notices exactly whose eyes go to them.", aim: "putting a boot in front of your face and waiting for you to kiss it" },
  "bondage": { is: "She likes being held in place, whether it's by a firm hand, a tight belt or a crowded lift, and tight clothes calm her down.", aim: "holding out her wrists to you and asking you to tie them" },
  "rigger": { is: "She's good with knots and likes being the one who decides where people go and how long they stay there, and she has a habit of keeping hold of people by the wrist.", aim: "tying your wrists to the bed and leaving you there while she decides what to do with you" },
  "spanking": { is: "She's always half-provoking a slap, cheeky to anyone with authority and wriggling when she's told off, as if that was the whole point.", aim: "being cheeky with you until you put her over your knee" },
  "disciplinarian": { is: "She's strict, and she keeps rules, notices when they're broken, and enjoys handing out whatever's owed for it.", aim: "telling you you've earned a punishment and bending you over her knee or the desk" },
  "exhibitionism": { is: "She dresses to be looked at and undresses with the curtains open, and she likes windows and crowds for the same reason.", aim: "pulling you to the window or out onto the balcony and getting undressed there" },
  "freeuse": { is: "She's casual about her body, and she doesn't mind being touched or groped while she's busy, and she barely looks up when it happens.", aim: "bending over the counter without being asked and carrying on with what she was doing" },
  "sissy": { is: "She can't resist dressing other people up, so she does makeup on anyone who sits still long enough and buys clothes for people who never asked.", aim: "holding up a pair of panties and a lipstick and telling you to put them on" },
  "cei": { is: "She's crude about cum and likes making people clean up their own mess.", aim: "making you lick your own cum off her fingers" },
  "denial": { is: "She's patient and a little self-punishing, the kind who saves the best for last and keeps putting off whatever it is she wants.", aim: "asking you to keep her on the edge and not let her come" },
  "praise": { is: "She lights up when she's praised and works hard for it. Criticism crushes her." },
  "degradation": { is: "She talks about herself as if she's worth nothing, and she laughs when she does it.", aim: "asking you to call her names" },
  "ravishment": { is: "She's a fighter who likes to lose, so she play-wrestles and picks fights she can't win, and she goes limp and pleased the moment she's pinned.", aim: "picking a fight with you so you'll pin her and take her" },
  "lactation": { is: "She's motherly and physical, always feeding people and fussing over them.", aim: "pulling your head to her breast" },
  "mommydom": { is: "She mothers everyone, feeding people, fixing their collars, calling grown men 'sweetheart' and telling them what's good for them whether they asked or not.", aim: "calling you her good boy, pulling your head to her breast and telling you what you're going to do" },
  "latex": { is: "She likes tight, shiny clothes and the feel of a second skin.", aim: "pulling on a pair of latex gloves and snapping the wrist" },
  "knifeplay": { is: "She's drawn to sharp things, the kind who handles the kitchen knives a little too long and tests their edges on her thumb.", aim: "drawing the flat of a blade down your chest" },
  "wax": { is: "She likes heat, so it's hot baths and candles and sitting too near the fire." },
  "gangbang": { is: "She's at ease in crowds of men and likes being the only woman in the room.", aim: "telling you she wants your guards, all of them at once" },
  "footworship": { is: "She's proud of her feet, so she goes barefoot, keeps her nails painted, and puts her feet in people's laps.", aim: "putting her bare feet in your lap and wiggling her toes at you" },
  "chastity": { is: "She's self-denying. She gives up things she wants and is oddly proud of it.", aim: "asking you to lock her and keep the key" },
  // paraphilias: the need, all day
  abusive: { is: "She's domineering and rough with everyone, and she shoves and grabs and orders people about, because she has to be in control of whoever's near her.", aim: "shoving you down and using you rough for her own pleasure" },
  malicious: { is: "She's cruel, and she hurts people and enjoys it, looking for the soft spot in everyone and then pushing on it.", aim: "hurting you for real and watching it" },
  "self hating": { is: "She thinks she's worth nothing, so she apologises for existing, takes the worst of everything, and asks to be punished.", aim: "begging you to hurt or degrade her" },
  "attention whore": { is: "She needs to be looked at, so she's loud and dresses to be seen, and she goes flat as soon as nobody's watching.", aim: "putting herself on show in front of you and anyone else" },
  "cum addict": { is: "She thinks about cum all day, and she gets shaky and short-tempered when she goes without it.", aim: "reaching for your belt without asking" },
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

/** The kinks and needs that put her on top of someone. */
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

function reachLine(reach: Reach, aim: string, allowed: boolean): string {
  switch (reach) {
    case "takes": return `With you, she does it without asking, like ${aim}, because it's who she is with you now and she's stopped waiting for permission. However she's been told to speak to you makes no difference to it, so she can use your title in the same breath as she does it, and the only thing that stops her is you really, properly stopping her.`;
    case "slips": return allowed
      ? `With you it comes out when she feels like it, like ${aim}, and since you've given her the room, she doesn't back off.`
      : `Now and then it slips out on you before she thinks, like ${aim}, and the moment she catches herself she backs off at once, scared, knowing perfectly well she's overstepped, and apologises.`;
    case "held": return "Around you she buries it, because she's too afraid or too wound up to let it show, and it comes out on other people or when she's alone instead. But if you order it, or it's one of her standing orders, she does exactly that, at once and properly, because she's afraid not to.";
    default: return "With you she knows her place, so on her own it only shows in small ways, like a look, what she asks for, or what she reaches for when she's allowed. When you order it, she does it.";
  }
}

/** For her card: each of her kinks and quirks as who she is, how strong, and how far it reaches you. */
export function natureLines(s: SaveState, p: Person): string[] {
  const out: string[] = [];
  const lat = latitudeOf(p);
  const allowed = lat !== "slave" || (romanceOf(p).dominion ?? -100) >= 40;
  const add = (id: string, label: string, strength: number, known: boolean) => {
    const n = NATURE[id];
    if (!n || strength < 30) return;
    const how = strength >= 85 ? "It's who she is, all day, not just in bed" : strength >= 60 ? "It shows all day, not just in bed" : "It colours her day, not just her bed";
    const reach = n.aim ? ` ${reachLine(reachOf(s, p, strength), n.aim, allowed)}` : "";
    out.push(`${label}. ${how}. ${n.is}${reach}${known ? "" : " The owner doesn't know this about her yet, so show it and never name it."}`);
  };
  const bossy = bossyReach(s, p);
  const onTop = bossy === "takes" || bossy === "slips";
  for (const f of p.persona.fetishes) if (f.name !== "none" && FETISH_BY_ID[f.name]) add(f.name, `HER NATURE (${FETISH_BY_ID[f.name].name})`, f.strength, !!f.known);
  if (p.persona.paraphilia) add(p.persona.paraphilia, `HER NATURE (${p.persona.paraphilia}, a need)`, 100, true);
  const q = p.persona.quirk;
  if (q && QUIRK_BY_ID[q.id]) add(q.id, `HER NATURE (${q.id})`, 65, !!q.known);
  if (q?.id === "romantic" && onTop && out.at(-1)?.startsWith("HER NATURE (romantic)")) out[out.length - 1] += " With a nature like hers it comes out as possession, because being chosen means he's hers, and jealousy only makes her claim him harder and rougher; it doesn't make her soft, tearful or kneeling, whatever the romance novels would have her do.";
  const fl = p.persona.flaw;
  if (fl && FLAW_BY_ID[fl.id]) add(fl.id, `HER NATURE (${fl.id})`, Math.max(30, 65 - (fl.worn ?? 0) / 2), !!fl.known);
  if (onTop && out.length) out.push("IF HE ASKS FOR IT. If he asks her to force him, use him, hurt him or rape him, or dares her to, he's offering her exactly what her nature wants, and she takes it there and then, her own way. She doesn't make him ask properly, or turn it into a talk about how he asked or what it means, or hold back just to make a point, and if she's angry or jealous, that shows in how rough she is with him.");
  return out.length ? ["HER NATURE, below, is for you to show in what she does and wants and reaches for, the way you'd notice it in anyone you lived with, and she never names it, explains it or talks about it as a trait of hers, any more than a real woman would.", ...out] : out;
}
