/**
 * WHO SHE IS, NOT WHAT SHE DOES IN BED.
 *
 * A fetish, a paraphilia or a sexual quirk on her card used to read as a bed act: "in bed, she
 * takes the top". A model kept it there, and between scenes of sex the woman was a blank. That's
 * not how it works in a person. A dom bosses the kitchen, a sadist pinches, a findom keeps count,
 * a masochist picks at the bruise. How much of it shows is how strong it is.
 *
 * The owner is one of the people it reaches for. He owns her, and he's also a target for her nature
 * like anyone else. The difference is how directly she comes at him, and that's the game's call, not
 * the model's. Mostly it's her nerve with him: how much she trusts him, plus how much he's let her get
 * away with before (engine/leeway). Then how strong it is, how much room he's given her, and how
 * afraid or wound up she is:
 *   · HELD. She's afraid of him, or wound tight. Around him she buries it. It comes out elsewhere.
 *   · KEPT. She doesn't trust him with it. With him it shows only in a look, or what she asks for.
 *   · HINTS. She tests him, without a word: small, deniable things that could pass for an accident,
 *     and she watches what he does. Let it pass and she goes a little further next time. Stop it and
 *     it never happened.
 *   · SLIPS. Strong, and she's comfortable enough or has the room. It comes out on him directly, and
 *     she reads his face. Unless he's allowed it, the moment he stops her she backs off.
 *   · TAKES. Very strong, she trusts him and isn't afraid, or he's handed her the power. She does it
 *     to him without asking. It's who she is with him.
 *
 * Words are only for the women whose personality runs to saying it out loud, or who've been given
 * leave to speak freely. The rest never say a thing about it. A cruel one doesn't need trust, only to
 * feel she'd get away with it. A slow one doesn't grasp why an owner should be different from anyone
 * else, and comes at him openly.
 */
import type { Person, SaveState } from "./types";
import { FETISH_BY_ID, FLAW_BY_ID, QUIRK_BY_ID, fetishDef } from "../data/intimacy";
import { INVERTED } from "../data/inverted";
import { read } from "./obedience";
import { romanceOf } from "./romance";
import { latitudeOf } from "./voice";
import { groundOf } from "./leeway";

interface Nature {
  /** Who she is because of it, outside sex. A sentence or two, in plain words. */
  is: string;
  /** What it looks like aimed at the owner, as "like …" would finish: only for the kinds that can
   *  be aimed at someone. */
  aim?: string;
  /** The same thing aimed at him wordlessly and deniably, as "like …" would finish: what she does
   *  when she's only testing whether he'll let her. */
  hint?: string;
}

const NATURE: Record<string, Nature> = {
  // fetishes
  boobs: { is: "She's always aware of her breasts. She touches them without thinking, dresses to show them, and lights up when anyone looks.", aim: "leaning over you so they're in your face, or taking your hand and putting it on one", hint: "a strap slipping off her shoulder while she pours your drink, or bending close over your shoulder so they brush you" },
  buttslut: { is: "She's shameless about her ass. She sits on laps, bends over when she doesn't need to, and makes jokes about it.", aim: "backing her ass into you, or bending over in front of you when there's no reason to", hint: "brushing past you closer than the room needs, or bending for something low right where you're looking" },
  cumslut: { is: "Cum is never far from her mind. She talks about it, licks her lips at it, and makes crude jokes at meals.", aim: "dropping to her knees or reaching for your belt without being asked", hint: "her eyes going to your lap and staying there, her tongue at her lip, sitting on the floor at your knee instead of a chair" },
  humiliation: { is: "She courts embarrassment. She says things she shouldn't in front of people, wears too little, and goes pink and pleased when it lands.", aim: "putting herself on show and in your way to be shamed", hint: "doing something clumsy or too revealing in front of you and lingering in it, pink, to see if you'll remark on it" },
  submissive: { is: "She's soft and deferent all day, not just in bed. She waits for instructions, asks permission for small things, and melts at a firm word.", aim: "kneeling at your feet unasked and asking you what to do", hint: "settling on the floor by your chair instead of the seat beside you, waiting a beat for you to tell her before she does anything" },
  dom: { is: "She's bossy by nature. She takes charge of rooms, tells people what to do, corrects how they do it, and doesn't like being told.", aim: "telling you what to do, steering you by the wrist, and taking the decision out of your hands", hint: "straightening your collar, taking the cup out of your hand to refill it before you've asked, steering you through a door with a hand on your back" },
  masochist: { is: "She's drawn to pain in ordinary life. She presses her bruises, picks the hard way, takes knocks without complaint and seems calmer after.", aim: "provoking you on purpose so you'll be rough with her", hint: "doing the one thing you've said you don't like, a little, and looking at you to see what you'll do" },
  sadist: { is: "She likes other people's discomfort. She pinches, teases until it stings, laughs when someone stubs a toe, and watches pain closely.", aim: "pinching, slapping or digging her nails into you, and watching your face", hint: "a pinch that could be play, nails that stay a second too long on your arm, a knee that bumps yours hard, and her eyes on your face for the wince" },
  pregnancy: { is: "She's broody. She talks about babies, touches her belly, and watches pregnant women in the street.", aim: "putting your hand on her belly and keeping it there, or pulling you on top of her with nothing between you", hint: "taking your hand and resting it on her belly as if by accident, her eyes on the children when you pass them" },
  armpits: { is: "She's unselfconscious about her body and its hair. She lifts her arms when she doesn't need to and likes being near people's faces.", aim: "lifting an arm and pulling your face into it", hint: "stretching with her arms up right beside you, close enough that you can't miss it" },
  musk: { is: "She's proud of her smell. She skips the shower, comes in sweaty on purpose, and notices how people react.", aim: "pressing your face to her neck or armpit after a shift", hint: "coming straight to you sweaty from work instead of washing first, standing close enough that you smell her" },
  facesitting: { is: "She likes being above people. She perches on armrests and tables, stands over people who sit, and takes the high seat.", aim: "sitting on your face or your chest the moment you lie down", hint: "perching on the arm of your chair above you, or on the edge of the bed by your head, looking down at you" },
  assworship: { is: "She's vain about her ass. She checks it in reflections, wears what shows it, and wants it noticed.", aim: "presenting her ass to you and telling you where to put your mouth", hint: "standing with her back to you a little too close, glancing back over her shoulder to see if you're looking" },
  goddess: { is: "She expects to be treated as special. She waits to be served, likes to be praised, and doesn't do small chores.", aim: "expecting you to kneel, praise her and serve her, as if it's her due", hint: "waiting for you to hold the door, pass her things, pour her drink, and letting the pause hang until you do" },
  pegging: { is: "She has a forward, take-charge streak. She jokes about turning the tables and likes being the one doing it.", aim: "pushing you face down and reaching for the strap-on", hint: "a hand that drifts down the small of your back and lower, and stays there" },
  keyholder: { is: "She's possessive about other people's pleasure. She decides when they get to come, makes them wait and ask, and ruins it when she feels like it. Whoever is hers she wants locked, in a cage or a belt, with the key on her neck, and until they are, she brings it up, shops for one and asks for it.", aim: "deciding when you get to come, making you ask and telling you no, stopping you right at the edge, treating an orgasm you had without her say-so as hers you wasted, and checking your cage, or, if you aren't locked yet, telling you you will be", hint: "her hand stopping a moment before you finish and moving on, as if she'd lost track, her fingers resting on your lap like it's hers to mind" },
  spit: { is: "She's crude and physical. She spits, wipes her mouth on her hand, and likes a reaction.", aim: "spitting in your mouth or on your face", hint: "wiping her wet mouth with her thumb and putting the thumb on your lip" },
  ballbusting: { is: "She's rough in play. She shoves, knees, flicks, and laughs when it lands where it hurts.", aim: "kneeing you or squeezing you between the legs and watching you double over", hint: "a knee that rises when you lean in, a flick that lands where it hurts and a laugh like it was nothing" },
  findom: { is: "Money is personal to her. She asks for things, names prices, keeps a count of every coin spent on her, and makes sure you see what your money bought.", aim: "naming a number and expecting you to pay it, there and then", hint: "leaving what she wants where you'll see it, with the price showing, and a look when you pass it" },
  sph: { is: "She's cutting about size. She compares, measures and laughs at what's small, whether it's a car, a man or a promise.", aim: "laughing at what you've got between your legs and saying exactly how little it does for her", hint: "a glance down at your lap, a small smile, a glance away" },
  cuckoldress: { is: "She's a flirt with other people in front of you, and she enjoys you watching it.", aim: "flirting with other people in front of you and telling you about it after", hint: "laughing at a guard's joke a little too warmly while you're in the room, and checking whether you saw" },
  petplay: { is: "She's playful and clingy, like a pet. She curls up at feet, nuzzles, wants petting and praise, and sulks without it.", aim: "curling up at your feet and nudging your hand to be petted", hint: "nudging her head under your hand, curling up at your feet, nuzzling your knee" },
  breathplay: { is: "She's drawn to the edge. She holds her breath underwater too long and likes hands near throats, hers or anyone's.", aim: "putting your hand on her throat, or hers on yours", hint: "her hand coming to rest on your throat while she kisses you, or taking your hand and putting it on hers" },
  voyeur: { is: "She watches. Doorways, windows, other people's business. She knows what everyone's doing and with whom.", aim: "watching you when you don't know she's there", hint: "being in the doorway more often than chance would put her there, looking away a second too late" },
  tickling: { is: "She's giggly and squirmy, and she can't keep her hands off people's ribs or feet.", aim: "tickling you, or squirming close so you'll tickle her", hint: "fingers that find your ribs while she's reaching past you, squirming against you on purpose" },
  furniture: { is: "She treats people like fixtures. She puts her feet up on whoever's nearest, hands them her glass, and forgets they're there.", aim: "putting her feet up on you, using you as a footstool or a table, and forgetting you're there", hint: "resting her feet on your knee or her glass on your leg as if you were a stool, and leaving them there" },
  "scat": { is: "She has no squeamishness at all about bodies and what comes out of them. She jokes about the toilet, leaves the door open and watches faces when she does it.", aim: "squatting over you, or telling you in detail what she'd like to do to you on the bathroom floor", hint: "leaving the bathroom door open while you're near, holding your eyes while she's on the toilet" },
  "watersports": { is: "She's shameless about pissing. She leaves the door open, goes outdoors without a thought and makes crude jokes about it.", aim: "standing over you in the shower and pissing on you, or telling you to open your mouth", hint: "leaving the door open, stepping into your shower while you're in it and not leaving when she's done" },
  "trampling": { is: "She's careless where she puts her feet. She steps on people's toes and doesn't move them, rests a heel on whoever's on the floor, and stands on things to be taller.", aim: "standing on you, grinding her heel into your chest or your hand and watching your face", hint: "her heel coming down on your foot and resting there, or stepping over you on the floor slower than she needs to" },
  "boots": { is: "She's particular about her shoes. She wears boots and heels everywhere, keeps them polished, and notices whose eyes go to them.", aim: "putting a boot in front of your face and waiting for you to kiss it", hint: "putting her boot up on the stool right in front of you to lace it, and taking her time" },
  "bondage": { is: "She likes being held in place, by a firm hand, a tight belt or a crowded lift. Tight clothes calm her.", aim: "holding out her wrists to you and asking you to tie them", hint: "holding out her wrists to you as if to show you a mark, putting your hand round them, pressing into your grip" },
  "rigger": { is: "She's good with knots and likes to be the one who decides where people go and how long they stay. She keeps hold of people by the wrist.", aim: "tying your wrists to the bed and leaving you there while she decides what to do with you", hint: "looping your wrist with her fingers and holding it, idly winding a cord or a belt around her hand near you" },
  "spanking": { is: "She's always half-provoking a slap. She's cheeky to people with authority and wriggles when told off.", aim: "being cheeky with you until you put her over your knee", hint: "a little cheekiness, bent over the table where your hand would land, looking back to see if you'll do anything about it" },
  "disciplinarian": { is: "She's strict. She keeps rules, notices when they're broken, and enjoys handing out what's owed.", aim: "telling you you've earned a punishment and bending you over her knee or the desk", hint: "noticing what you've left undone and putting it right where you'll see, with a look" },
  "exhibitionism": { is: "She dresses to be looked at and undresses with the curtains open. She likes windows and crowds.", aim: "pulling you to the window or out onto the balcony and getting undressed there", hint: "changing with the curtains open while you're in the room, standing by the window in nothing much" },
  "freeuse": { is: "She's casual about her body. She doesn't mind being touched or groped while she's busy and barely looks up.", aim: "bending over the counter without being asked and carrying on with what she was doing", hint: "bending over the counter in front of you and carrying on with what she's doing, as if it's open" },
  "sissy": { is: "She can't resist dressing other people up. She does makeup on anyone who sits still and buys clothes for people who didn't ask.", aim: "holding up a pair of panties and a lipstick and telling you to put them on", hint: "a lipstick left by your side of the sink, a pair of soft panties folded in with your clothes, her eyes on your mouth as if she's picturing it painted" },
  "cei": { is: "She's crude about cum and likes making people clean up their own mess.", aim: "making you lick your own cum off her fingers", hint: "letting what's on her fingers come near your mouth after, and holding them there to see what you do" },
  "denial": { is: "She's patient and a little self-punishing. She saves the best for last and puts off what she wants.", aim: "asking you to keep her on the edge and not let her come", hint: "pulling away right before she comes, and looking at you as if waiting to be told she can" },
  "praise": { is: "She lights up when she's praised and works hard for it. Criticism crushes her.", aim: "showing you every little thing she's done and waiting, glowing, to be told she's good", hint: "doing something well right where you'll see it, and lingering after, waiting" },
  "degradation": { is: "She talks about herself as if she's worth nothing and laughs when she does it.", aim: "asking you to call her names", hint: "belittling herself in front of you and waiting to see if you'll join in" },
  "ravishment": { is: "She's a fighter who likes to lose. She play-wrestles, picks fights she can't win and goes limp and pleased when she's pinned.", aim: "picking a fight with you so you'll pin her and take her", hint: "wrestling the remote off you, or squirming when you hold her, as if she wants you to pin her" },
  "lactation": { is: "She's motherly and physical, always feeding people and fussing over them.", aim: "pulling your head to her breast", hint: "pulling your head down to her chest when you're tired, as if it's comfort" },
  "mommydom": { is: "She mothers everyone. She feeds people, fixes collars, calls grown men 'sweetheart' and tells them what's good for them.", aim: "calling you her good baby, pulling your head to her breast and telling you what you're going to do", hint: "fixing your collar, setting your food in front of you and watching you eat it, calling you something soft under her breath" },
  "latex": { is: "She likes tight, shiny clothes and the feel of a second skin.", aim: "pulling on a pair of latex gloves and snapping the wrist", hint: "wearing her gloves too long around you, the snap of rubber at her wrist when you're in earshot" },
  "knifeplay": { is: "She's drawn to sharp things. She handles kitchen knives too long and tests edges on her thumb.", aim: "drawing the flat of a blade down your chest", hint: "turning a blade in her fingers near you, running the flat of it over her own wrist with her eyes on you" },
  "wax": { is: "She likes heat. Hot baths, candles, sitting too near the fire." },
  "gangbang": { is: "She's at ease in crowds of men and likes being the only woman in the room.", aim: "telling you she wants your guards, all of them at once", hint: "watching your guards with you watching her" },
  "footworship": { is: "She's proud of her feet. She goes barefoot, keeps her nails painted and puts her feet in people's laps.", aim: "putting her bare feet in your lap and wiggling her toes at you", hint: "her bare foot finding your leg under the table and staying there, sitting so her feet rest in your line of sight, slipping her shoes off whenever she's near you" },
  "chastity": { is: "She's self-denying. She gives up things she wants and is oddly proud of it.", aim: "asking you to lock her and keep the key", hint: "her hand covering herself when you reach, as if she's waiting for you to make it a rule" },
  // paraphilias: the need, all day
  abusive: { is: "She's domineering and rough with everyone. She shoves, grabs, orders, and has to be in control of whoever's near her.", aim: "shoving you down and using you rough for her own pleasure", hint: "an elbow that catches you hard as she passes, a grip on your arm that bruises, taking your seat and not moving" },
  malicious: { is: "She's cruel. She hurts people and enjoys it, looks for the soft spot in everyone, and pushes on it.", aim: "hurting you for real and watching it", hint: "small hurts that could be accidents, a slammed door on your hand, hot coffee spilt your way, and her watching for what you'll do" },
  "self hating": { is: "She thinks she's worth nothing. She apologises for existing, takes the worst of everything, and asks to be punished.", aim: "begging you to hurt or degrade her", hint: "flinching as if she's earned a blow, putting herself where your anger would land" },
  "attention whore": { is: "She needs to be looked at. She's loud, dresses to be seen, and goes flat when nobody's watching.", aim: "putting herself on show in front of you and anyone else", hint: "being wherever you're looking, louder when you look away" },
  "cum addict": { is: "She thinks about cum all day and gets shaky and short-tempered without it.", aim: "reaching for your belt without asking", hint: "her eyes on your lap, her tongue at her lip, sitting at your knee and swallowing" },
  "anal addict": { is: "She's restless and distracted when she hasn't had it, and crude about it with anyone.", aim: "pushing herself onto you and asking for it in her ass", hint: "backing into you, settling on your lap and grinding as if she's getting comfortable" },
  "breast growth": { is: "Her breasts are her obsession. She measures them, talks about them, and asks for bigger." },
  breeder: { is: "She's fixated on being pregnant. She talks about it, counts days, and resents anything that stops it." },
  neglectful: { is: "She's given up on wanting things for herself. She does what pleases others and has no answer when asked what she wants." },
  "scent obsessed": { is: "She won't wash. She's proud of her smell, makes people notice it, and is hurt when they don't want it.", aim: "pushing your face into her armpit or between her legs after a day's work", hint: "coming to you sweaty and unwashed and standing close, pressing near your face" },
  "goddess complex": { is: "She expects worship from everyone. Service, praise and kneeling are her due, and she's icy when she doesn't get them.", aim: "expecting you on your knees, praising and serving her", hint: "waiting to be served by you, and the cold silence if you don't" },
  throne: { is: "She has to be above people. She takes the high seat, perches on people and stands over them.", aim: "sitting on your face whenever you're lying down", hint: "taking the high seat above you, perching over your head when you lie down" },
  "keyholder for life": { is: "She needs someone locked. If she has someone locked, the key never leaves her neck, she knows to the day how long it's been, and she takes other lovers as a matter of course, because the one who's locked doesn't get to. If she hasn't, getting someone locked is what she's working on.", aim: "keeping you locked, teasing and hurting you through the cage and making you watch or clean up after the lovers she has instead, or, if you aren't locked yet, getting you there, and never letting you come on your own", hint: "her hand on your lap like it's hers, the key, or something like one, turning in her fingers where you can see it" },
  humiliatrix: { is: "She has to cut people down. She laughs at them, belittles them and makes them small.", aim: "laughing at you, spitting on you and telling you what you are", hint: "a laugh at the wrong moment, a look at your lap, a remark that's just short of an insult" },
  cuckqueen: { is: "She has to make her partner jealous. She flirts in front of them and tells them about it.", aim: "making you watch her with someone else, and telling you you aren't enough", hint: "touching someone else's arm in front of you and checking if you saw" },
  "pet for life": { is: "She's more pet than person. She curls up at feet, nuzzles for attention and has trouble being a woman with opinions.", aim: "curling up at your feet and begging to be petted", hint: "curling up at your feet, pushing her head under your hand" },
  "filth pig": { is: "She has no disgust left. She's filthy on purpose, doesn't wash, and wants people to know what she does.", aim: "squatting over you and telling you to stay still", hint: "coming to you dirty, leaving the bathroom door open with you near" },
  "piss slut": { is: "She's crude about pissing and does it where she likes, in front of whoever is there.", aim: "pissing on you, or kneeling in the shower with her mouth open", hint: "following you into the bathroom, kneeling in your shower" },
  "breath addict": { is: "She chases the edge of air. Hands near throats, pressure, holding her breath.", aim: "putting your hand on her throat, or hers on yours", hint: "putting your hand on her throat and pressing it there" },
  "tribute junkie": { is: "She needs to be paid. Gifts, money and tribute handed over because she said so are what she lives for, and she asks for them all the time.", aim: "demanding money or a gift from you and expecting it handed over", hint: "leaving her hand out, palm up, near yours, the things she wants left where you'll see the price" },
  // sexual quirks, as a manner
  "gagfuck queen": { is: "She's tough and proud of it, and she likes rough play." },
  "painal queen": { is: "She's tough and likes things rough." },
  "strugglefuck queen": { is: "She's a fighter. She wrestles, squirms out of grips and likes being caught.", aim: "picking a play-fight with you so you'll pin her", hint: "squirming in your hold, wrestling for the remote" },
  tease: { is: "She's a tease all day. She flirts, withholds, makes people wait and enjoys it.", aim: "teasing you, getting close and pulling away", hint: "getting close, letting you smell her, and moving away before anything happens" },
  romantic: { is: "She's a romantic. She wants affection, small gestures and being chosen, and she notices when they're missing." },
  perverted: { is: "She's curious and shameless. She talks about sex like the weather and suggests things nobody asked for." },
  caring: { is: "She looks after people. She notices who's tired or hurt and fusses over them." },
  unflinching: { is: "Nothing shocks her. She takes things in stride." },
  "size queen": { is: "She notices size in everything, and comments on it." },
  "throne queen": { is: "She likes being above people, on the high seat or the edge of the table.", aim: "settling herself on your face whenever you lie back", hint: "perching above you whenever you sit or lie down" },
  "scent proud": { is: "She's proud of how she smells after work and doesn't hide it." },
  "edge queen": { is: "She likes making people wait. She stretches things out, stops just short, and enjoys the asking.", aim: "keeping you on edge and stopping a second before", hint: "stopping her hands a moment before, and starting again, slower" },
  "mean girl": { is: "She's mean when she's in a good mood. She laughs at people, says the wrong thing on purpose and enjoys the wince.", aim: "laughing at you and saying exactly the wrong thing on purpose", hint: "a smile at your expense, a remark just quiet enough to deny" },
  "good pet": { is: "She's affectionate and clingy, and she likes being praised like an animal.", aim: "curling up at your feet for praise", hint: "curling at your feet, nudging your hand" },
  watcher: { is: "She'd rather watch than join in, in everything. She hangs back and takes it in." },
  // sexual flaws, as a touchiness
  "hates oral": { is: "She's squeamish about mouths and gags at the thought." },
  "hates anal": { is: "She's touchy about her ass and goes stiff if anyone mentions it." },
  "hates penetration": { is: "She's guarded about her body and doesn't like being crowded." },
  repressed: { is: "She's prim and thinks most sex is dirty. She looks away, changes the subject and disapproves." },
  idealistic: { is: "She's idealistic and thinks things should mean something, sex included." },
  shamefast: { is: "She covers up and hates being looked at. She dresses modestly and blushes easily." },
  apathetic: { is: "She's flat. Not much gets a rise out of her." },
  crude: { is: "She's crude, says disgusting things at the wrong moment and laughs at them." },
  judgemental: { is: "She's judgemental about other people's tastes and says so." },
  fastidious: { is: "She's fastidious. Sweat, spit and smell disgust her, and she cleans up after everyone." },
  bratty: { is: "She's a brat. Told to do anything, she argues and stalls and makes you work for it.", aim: "arguing, stalling and making you work for every little thing", hint: "doing what you said slowly, or slightly wrong, and looking at you to see if you'll make her" },
  prissy: { is: "She's prissy and delicate, and doesn't like getting her hands dirty." },
};

export type Reach = "held" | "kept" | "hints" | "slips" | "takes";

/** The kinks and needs that put her on top of someone. */
export const DOMINANT = new Set(["dom", "sadist", "abusive", "malicious", "facesitting", "pegging", "keyholder", "ballbusting", "sph", "cuckoldress", "goddess", "furniture", "spit", "findom",
  "throne", "humiliatrix", "keyholder for life", "cuckqueen", "goddess complex", "tribute junkie",
  "trampling", "boots", "rigger", "disciplinarian", "sissy", "cei", "mommydom", "footworship"]);

/** How strong her dominant streak is: the strongest dominant fetish, or a paraphilia, which is a need. */
export const dominantStrength = (p: Person): number => Math.max(DOMINANT.has(p.persona.paraphilia ?? "") ? 100 : 0, ...p.persona.fetishes.filter((f) => DOMINANT.has(f.name) && !f.inverted).map((f) => f.strength));

/** How far her dominant streak reaches the owner, or null if she hasn't got one worth the name. */
export function bossyReach(s: SaveState, p: Person): Reach | null {
  const strength = dominantStrength(p);
  return strength >= 30 ? reachOf(s, p, strength) : null;
}

/** Too slow to read the gap between an owner and anyone else. */
export const dimOf = (p: Person): boolean => p.persona.intelligence === "impaired" || p.persona.intelligence === "slow";

/** Cruel by nature: her pleasure needs a victim, and what holds her back is the cost, not love. */
export function cruelOf(p: Person): boolean {
  if (["abusive", "malicious", "humiliatrix"].includes(p.persona.paraphilia ?? "")) return true;
  return (p.persona.conscience ?? 0.5) <= 0.35 && p.persona.fetishes.some((f) => ["sadist", "dom", "ballbusting", "sph", "trampling"].includes(f.name) && !f.inverted && f.strength >= 40);
}

/** Whether she's the kind to say it out loud. Most aren't: it's in what she does. */
export function speaksIt(p: Person): boolean {
  if (latitudeOf(p) !== "slave" || dimOf(p)) return true;
  const per = p.persona;
  if ((per.gregariousness ?? 0.5) > 0.75) return true;
  if ((per.core_traits ?? []).some((x) => /\b(bossy|blunt|outspoken|loud|mouthy|cheeky|crude|brash|says what|jokes around|teases|smart mouth|sharp tongue)/i.test(x))) return true;
  if (["mean girl", "perverted", "tease"].includes(per.quirk?.id ?? "") || ["crude", "bratty"].includes(per.flaw?.id ?? "")) return true;
  const b = per.behavior?.flaw ?? per.behavior?.quirk ?? "";
  return ["bossy", "arrogant", "confident", "liberated", "exhibitionist", "bitchy"].includes(b);
}

/** Her nerve with him, roughly −100 … 100: how safe she feels bringing her nature to him. Mostly trust,
 *  and what he's let her get away with. A cruel woman only needs to feel she'd get away with it, and
 *  what she holds against him spurs her. A slow one doesn't read the danger as well as she should. */
export function nerveOf(s: SaveState, p: Person): number {
  const r = read(p, s.memory[p.id]);
  const fear = p.bond.fear ?? 0;
  const ground = groundOf(p);
  let nerve = r.trust + 0.7 * ground;
  if (cruelOf(p)) {
    const impunity = 45 - 1.1 * fear + 0.6 * ground + Math.min(20, 2 * (p.bond.weeks_since_cruelty ?? 0)) + 3 * (p.psyche.relaxation ?? 0) + 0.2 * (p.bond.resentment ?? 0);
    nerve = Math.max(nerve, impunity);
  }
  if (dimOf(p)) nerve = Math.max(nerve, 45 - 0.6 * fear);
  return nerve;
}

/** How far it reaches the owner, by the game's rules, not the model's. */
export function reachOf(s: SaveState, p: Person, strength: number): Reach {
  if (p.psyche.state === "broken") return "held";
  const fear = p.bond.fear ?? 0;
  const relax = p.psyche.relaxation ?? 0;
  const power = (romanceOf(p).dominion ?? -100) >= 40;
  const lat = latitudeOf(p);
  const room = power ? 1 : lat === "free" ? 1 : lat === "latitude" ? 0.5 : p.rules_exempt ? 0.5 : 0;
  if (power && strength >= 50) return "takes";
  const dim = dimOf(p);
  // Terror holds anyone. A slow girl only at the very top of it, because she doesn't see it coming.
  if (fear >= (dim ? 85 : 60) || relax <= (dim ? -7 : -4)) return "held";
  const dare = nerveOf(s, p) * (0.5 + strength / 100) + 45 * room + 2 * relax;
  if (strength >= 85 && dare >= 95 && fear <= 25) return "takes";
  if (strength >= 55 && dare >= 45) return "slips";
  if (dare >= 12) return "hints";
  return "kept";
}

interface Angle { allowed: boolean; speaks: boolean; dim: boolean; cruel: boolean }

const SILENT = " She doesn't say a word about it. It's all in her hands, her feet and her eyes, and anything in it that would need saying she does instead. If you named it, she'd look at you as if she didn't know what you meant.";
const SPOKEN = " She's the kind to say it out loud too, half as a joke, so she can take it back if it lands wrong.";
const PREDATOR = " She isn't asking whether you'd like it, only whether you'll stop her. Every time it passes she takes it as leave and goes harder, and only what it costs her pulls her back.";

function reachLine(reach: Reach, n: Nature, strength: number, a: Angle): string {
  const aim = n.aim!;
  const hint = n.hint ?? `small, deniable versions of ${aim}`;
  const words = a.speaks ? SPOKEN : SILENT;
  const prey = a.cruel ? PREDATOR : "";
  if (a.dim && !a.allowed && (reach === "hints" || reach === "slips"))
    return `She doesn't really grasp that you're any different from anyone else she'd do it to, so she does it to you openly, like ${strength >= 55 ? aim : hint}. If you stop her she's puzzled rather than scared, and a while later she's at it again, because it's already gone out of her head.${prey}`;
  switch (reach) {
    case "takes": return `With you, she does it without asking, like ${aim}. It's who she is with you now, and she doesn't wait for permission. How she's told to speak to you doesn't stop it: she can use your title and still do it.${a.speaks ? "" : " She doesn't explain or announce it. She just does it."} She stops if you really stop her.`;
    case "slips": return a.allowed
      ? `With you it comes out when she feels like it, like ${aim}, and since you've given her the room, she doesn't back off.`
      : `Now and then it slips out on you before she thinks, like ${aim}, and she watches your face while it does. If you let it go she keeps going, and the next time she starts from there. The moment you stop her she backs off at once, knowing she's overstepped, ${a.speaks ? "and says she's sorry" : "and goes still with her eyes down"}.${words}${prey}`;
    case "hints": return `With you she doesn't do it outright. She tests you with small things that could pass for accidents, like ${hint}, and watches what you do. If you let it pass she leaves it there, and next time she starts a little further in. If you stop it, she drops it as if it never happened, and tries again another day, smaller.${a.allowed ? "" : words}${prey}`;
    case "held": return "Around you she buries it, because she's too afraid or too wound up to let it show, and it comes out on other people or when she's alone. At most her eyes go to it and drop the moment you notice. But if you order it, or it's one of her standing orders, she does exactly that, at once and properly, because she's afraid not to.";
    default: return "She doesn't trust you with it, so she doesn't try it on you. It's there only in a look, in what she asks for, or in what she reaches for when she's allowed. When you order it, she does it.";
  }
}

/** What the last few pushes taught her, for her card. */
function learntLine(s: SaveState, p: Person): string {
  const l = p.leeway;
  if (!l) return "";
  const recent = l.week !== undefined && s.arcology.week - l.week <= 3;
  if (recent && (l.last === "checked" || l.last === "punished")) return `WHAT SHE'S LEARNT WITH YOU: the last time she tried something of hers on you, you ${l.last === "punished" ? "punished her for it" : "stopped her"}. For now it comes back smaller and slower, and she checks your face first.`;
  if (l.ground >= 40) return "WHAT SHE'S LEARNT WITH YOU: you've let it pass often enough that she's stopped checking your face first. She starts where she left off.";
  if (recent && (l.last === "let" || l.last === "joined") && l.ground >= 10) return `WHAT SHE'S LEARNT WITH YOU: last time she tried something of hers on you, you ${l.last === "joined" ? "went along with it" : "let it pass"}, so she starts a little further in.`;
  return "";
}

/** For her card: each of her kinks and quirks as who she is, how strong, and how far it reaches you. */
export function natureLines(s: SaveState, p: Person): string[] {
  const out: string[] = [];
  const lat = latitudeOf(p);
  const allowed = lat !== "slave" || (romanceOf(p).dominion ?? -100) >= 40;
  const angle: Angle = { allowed, speaks: speaksIt(p), dim: dimOf(p), cruel: false };
  let reaching = false;
  const add = (id: string, label: string, strength: number, known: boolean, inverted = false) => {
    const inv = inverted ? INVERTED[id] : undefined;
    const n: Nature | undefined = inv ? { is: inv.is, aim: inv.aim, hint: inv.hint } : NATURE[id];
    if (!n || strength < 30) return;
    const how = strength >= 85 ? "It's who she is, all day, not just in bed" : strength >= 60 ? "It shows all day, not just in bed" : "It colours her day, not just her bed";
    let reach = "";
    if (n.aim) {
      const r = reachOf(s, p, strength);
      if (r === "hints" || r === "slips" || r === "takes") reaching = true;
      reach = ` ${reachLine(r, n, strength, { ...angle, cruel: !inv && cruelOf(p) && DOMINANT.has(id) })}`;
    }
    out.push(`${label}. ${how}. ${n.is}${reach}${known ? "" : " The owner doesn't know this about her yet, so show it and never name it."}`);
  };
  const bossy = bossyReach(s, p);
  const onTop = bossy === "takes" || bossy === "slips";
  for (const f of p.persona.fetishes) if (f.name !== "none" && fetishDef(f)) add(f.name, `HER NATURE (${fetishDef(f)!.name})`, f.strength, !!f.known, !!f.inverted);
  if (p.persona.paraphilia) add(p.persona.paraphilia, `HER NATURE (${p.persona.paraphilia}, a need)`, 100, true);
  const q = p.persona.quirk;
  if (q && QUIRK_BY_ID[q.id]) add(q.id, `HER NATURE (${q.id})`, 65, !!q.known);
  if (q?.id === "romantic" && onTop && out.at(-1)?.startsWith("HER NATURE (romantic)")) out[out.length - 1] += " With a nature like hers it comes out as possession. Being chosen means he's hers, and jealousy makes her claim him harder and rougher. It doesn't make her soft, tearful or kneeling.";
  const fl = p.persona.flaw;
  if (fl && FLAW_BY_ID[fl.id]) add(fl.id, `HER NATURE (${fl.id})`, Math.max(30, 65 - (fl.worn ?? 0) / 2), !!fl.known);
  if (onTop && out.length) out.push("IF HE ASKS FOR IT. If he asks her to force him, use him, hurt him or rape him, or dares her to, he's offering her what her nature wants. She takes it, there and then, her way. She doesn't make him ask properly, doesn't turn it into a talk about how he asked or what it means, and doesn't refuse to make a point. If she's angry or jealous, it shows in how rough she is.");
  const learnt = reaching ? learntLine(s, p) : "";
  if (learnt) out.push(learnt);
  return out.length ? ["HER NATURE, below, is for you to show in what she does, wants and reaches for, with the owner as much as anyone. He owns her, and he's also someone her nature reaches for. How directly she comes at him is on each line, and it's never more direct than that line says. She never names it, explains it or talks about it as a trait of hers.", ...out] : out;
}
