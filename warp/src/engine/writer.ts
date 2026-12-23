import { actDirection } from "./partnerRoles";
/**
 * THE WRITER — what happened, written as a scene, with no model required.
 *
 * `resolveAct` decides what an act did to her. This file writes it: a lead-in shaped by how she is
 * holding herself, the act itself on her actual body, how it landed, whether she came, what she
 * said, and anything you found out. Every piece is drawn from pools with a seeded stream, so the
 * same save replays the same words and two different nights read differently.
 *
 * A configured narrator model still writes over the top of this. This is the floor, and the floor
 * has to be a scene.
 */
import { dickWord, ballsWord, feetOf, footSizeWord, erection } from "./genitals";
import type { Person, SaveState } from "./types";
import type { ActOutcome } from "./intimacy";
import { ACT_BY_ID, FETISH_BY_ID } from "../data/intimacy";
import { rng, type Rng } from "./rng";
import { registerOf, say, fill, type Register } from "./voice";
import { buildOf } from "./build";
import { hasCock } from "./you";
import { inPlace, type Whereabouts } from "./whereabouts";

/* ── her body, in words ─────────────────────────────────────────────────────────────────────── */

export function bodyWords(p: Person): Record<string, string> {
  const b = p.body;
  const tits = b.boobs < 200 ? "her flat chest" : b.boobs < 400 ? "her small breasts" : b.boobs < 750 ? "her breasts"
    : b.boobs < 1300 ? "her heavy tits" : b.boobs < 2600 ? "her huge tits" : "her enormous tits";
  const ass = b.butt <= 1 ? "her narrow ass" : b.butt <= 3 ? "her ass" : b.butt <= 5 ? "her round ass" : "her huge ass";
  const hairLen = b.hair_length < 8 ? "cropped" : b.hair_length < 25 ? "short" : b.hair_length < 55 ? "" : "long";
  const hair = `${hairLen ? hairLen + " " : ""}${b.hair_color} hair`;
  const cock = b.dick === null || b.dick === 0 ? "" : `her ${dickWord(b.dick)} cock`;
  const balls = b.balls ? `her ${ballsWord(b.balls)} balls` : "";
  const f = feetOf(p);
  const feet = `her ${footSizeWord(f.size)} feet`;
  const soles = f.soles === "soft" ? "her soft soles" : f.soles === "calloused" ? "her rough soles" : "her soles";
  const build = b.height_cm < 155 ? "small" : b.height_cm > 178 ? "tall" : ["fat", "obese"].includes(buildOf(b.weight)) ? "fat" : buildOf(b.weight) === "chubby" ? "soft" : b.muscle > 30 ? "hard-bodied" : "slim";
  const belly = p.womb.weeks > 20 ? "her swollen belly" : b.belly > 4000 ? "her round belly" : "her stomach";
  const she = p.pronouns === "he/him" ? "he" : p.pronouns === "they/them" ? "they" : "she";
  const her = p.pronouns === "he/him" ? "his" : p.pronouns === "they/them" ? "their" : "her";
  const herObj = p.pronouns === "he/him" ? "him" : p.pronouns === "they/them" ? "them" : "her";
  return {
    name: p.name, tits, ass, hair, cock, balls, feet, soles, build, belly, skin: `${b.skin} skin`,
    // What arousal looks like on this body: wet only if there's a pussy to be wet.
    wet: b.vagina !== null ? "wet" : cock ? (erection(p) === "full" ? "rock hard" : "leaking") : "flushed",
    eyes: `${b.eye_color} eyes`, she, She: cap(she), her, Her: cap(her), herObj,
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* ── the lead-in, by how she is holding herself ─────────────────────────────────────────────── */

const LEAD: Record<Register, string[]> = {
  hollow: [
    "{name} is exactly where you left her, and she looks up when you come in and simply waits to be told what happens next.",
    "{name} gets up before you've said anything and stands with her hands at her sides.",
    "{name} is already kneeling by the bed, waiting for orders.",
  ],
  timid: [
    "{name} is on her feet the second the door opens, hands knotted in front of her.",
    "{name} flinches when you come in and watches you nervously as you cross the room.",
    "{name} has pulled her knees up on the edge of the bed, and she puts her feet down in a hurry when she sees it's you.",
  ],
  resentful: [
    "{name} gets up when you come in, slowly, and stands with her eyes on the floor.",
    "{name} is kneeling where she should be, and she doesn't look up until she absolutely has to.",
    "{name} says your title when you come in, and nothing else.",
  ],
  devoted: [
    "{name} gets up when you come in and smiles before she can help it.",
    "{name} has been waiting for you, and she kneels by the bed and looks up at you as you come in.",
    "{name} comes to you as soon as the door opens and waits to be told what you'd like.",
  ],
  sullen: [
    "{name} doesn't get up, and after one glance at you she goes back to ignoring you as best she can.",
    "{name} is sitting cross-legged on the floor and makes you wait before she stands.",
    "{name} sighs loud enough that you hear it from the door.",
  ],
  proper: [
    "{name} stands when you come in and smooths her {hair} back from her face.",
    "{name} puts down what she was reading and turns to face you.",
    "{name} is waiting by the window, posture straight, and nods when you come in.",
  ],
  warm: [
    "{name} smiles when she sees it's you and pats the bed beside her.",
    "{name} is halfway through telling you about her day before you've shut the door.",
    "{name} reaches for your hand before you've even sat down.",
  ],
  eager: [
    "{name} looks up when you come in and smiles, and puts down what she was doing.",
    "{name} is sitting on the bed, and she's on her feet the moment she sees it's you.",
    "{name} has been waiting for you, and she comes over and stands closer than she strictly needs to.",
  ],
  bratty: [
    "{name} is sprawled across the bed and only lifts her head when you come in.",
    "{name} raises an eyebrow at you and takes her time getting up.",
    "{name} glances over from the window and goes back to looking out of it for a moment.",
  ],
  crude: [
    "{name} is eating something off a plate with her fingers and licks them clean when she sees you.",
    "{name} looks up from the bed and gives you a lazy grin.",
    "{name} is half-dressed and doesn't bother finishing when you come in.",
  ],
  commanding: [
    "{name} is sitting in your chair, and she doesn't get up.",
    "{name} points at the floor in front of her.",
    "{name} is going through the papers on your desk, and doesn't stop when you come in.",
  ],
};

/** How she is when you walk in, in one line. */
export function writeLead(_s: SaveState, p: Person, r: Rng): string {
  return fill(r.pick(LEAD[registerOf(p)]), bodyWords(p));
}

/** How she takes seeing you, wherever she is: nothing here assumes a bed or a door. */
const GREET: Record<Register, string[]> = {
  hollow: ["She stops when she sees you and waits to be told what you want.", "She stands with her hands at her sides and waits."],
  timid: ["She goes still when she sees you, hands knotted in front of her.", "She sees you and flinches, and then tries to look as if she didn't."],
  resentful: ["She sees you and lowers her eyes, slowly.", "She stops what she's doing because she has to."],
  devoted: ["She sees you and smiles before she can help it.", "She stops what she's doing the moment she sees you."],
  sullen: ["She sees you and doesn't hurry.", "She glances up and makes you wait a beat before she does anything about it."],
  proper: ["She straightens when she sees you and nods.", "She sets things down neatly and turns to face you."],
  warm: ["She lights up when she sees it's you.", "She smiles and waves you over."],
  eager: ["She looks up and smiles, and puts down whatever she was doing.", "She's on her feet as soon as she sees you."],
  bratty: ["She sees you and raises an eyebrow, and then takes her time about it.", "She finishes what she's doing before she looks at you."],
  crude: ["She sees you and grins as if you've walked in on a joke.", "She looks you up and down and grins."],
  commanding: ["She sees you and doesn't stop what she's doing.", "She glances at you as if you're late."],
};

/** The opening line of a visit: where you find her and what she's in the middle of, or her
 *  coming to you when you've sent for her (engine/whereabouts). */
export function arrivalLead(p: Person, w: Whereabouts, summoned: boolean, r: Rng, greetHere = true): string {
  const first = p.name.split(" ")[0];
  const greet = !greetHere ? "" : p.body.eyes === "blind" ? "She waits for you to speak." : r.pick(GREET[registerOf(p)]);
  if (summoned) return `${first} comes when she's sent for, from ${w.name}, where she was ${w.doing}. ${greet}`;
  if (w.withYou) return `${first} is ${inPlace(w.name)}, ${w.doing}. ${greet}`;
  return `You find ${first} ${inPlace(w.name)}, ${w.doing}. ${greet}`;
}

/* ── the act itself ─────────────────────────────────────────────────────────────────────────── */

interface ActText {
  /** The act on the page. Several variants; one is picked. */
  core: string[];
  /** How you finish, when you do. Omitted where the core already says. */
  yours?: string[];
  /** The same act when you have no cock: your mouth and cunt, or the strap-on from the drawer. */
  nocock?: { core: string[]; yours?: string[] };
}

const ACT_TEXT: Record<string, ActText> = {
  oral: {
    core: [
      "You put a hand on her shoulder and she goes down, and her mouth is warm as she takes you slowly at first, with her eyes on your face the whole time.",
      "She kneels between your knees and takes you in her mouth, one hand steadying herself on your thigh.",
    ],
    yours: ["You finish in her mouth.", "You pull out at the last moment and finish across her lips and chin."],
    nocock: {
      core: [
        "You sit on the edge of the bed and she kneels between your thighs and puts her mouth on you, starting slow, with her eyes on your face to see how she's doing.",
        "You push her down onto her back and straddle her face, and her tongue finds you and keeps at it for as long as you stay there.",
      ],
      yours: ["You come against her mouth, thighs tight around her head.", "You come with your fingers in her {hair}, holding her where she is."],
    },
  },
  throat: {
    core: [
      "You take a handful of her {hair} and push, and she gags the first time, but then she opens her throat and lets you use it, with spit running down her chin.",
      "You hold her head still and fuck her throat, and her hands come up to your hips and stay there, not pushing you away, just holding on.",
    ],
    yours: ["You hold her there while you come, and then let go, and she drags in air.", "You finish deep in her throat and she swallows around you because there's nowhere else for it to go."],
    nocock: {
      core: [
        "You buckle the strap-on on and take a handful of her {hair}, and she gags on it the first time, but then she opens her throat and takes it, with spit running down her chin.",
        "You hold her head still and fuck her throat with the strap-on, and her hands come up to your hips and stay there, holding on rather than pushing.",
      ],
      yours: ["You hold her there until she taps your thigh, and then you let go and she drags in air."],
    },
  },
  vaginal: {
    core: [
      "You put her on her back and push into her, and her cunt is tight around you, and before long her heels have hooked themselves behind your thighs.",
      "You bend her over the edge of the bed and fuck her from behind, one hand on the small of her back.",
      "She climbs on and sinks down onto you, hands flat on your chest, and you take her hips and set the pace.",
    ],
    yours: ["You come inside her.", "You pull out and finish on {her} stomach."],
    nocock: {
      core: [
        "You buckle the strap-on on and put her on her back and push into her, and before long her heels have hooked themselves behind your thighs.",
        "You bend her over the edge of the bed and fuck her from behind with the strap-on, one hand on the small of her back.",
        "You lie back with her between your legs and grind against her until you're both wet, her thigh between yours.",
      ],
      yours: ["The base of the strap grinds against you with every stroke and you come like that, buried in her.", "You come grinding against her, and keep going after."],
    },
  },
  anal: {
    core: [
      "You work lube into her and push into her ass slowly, and she grunts at the first of it and then takes the rest.",
      "You put her on her knees, face in the pillow, and fuck her ass with long, steady strokes.",
    ],
    yours: ["You finish deep in her ass.", "You come inside her and hold still until you soften."],
    nocock: {
      core: [
        "You buckle the strap-on on and work lube into her and push into her ass slowly, and she grunts at the first of it and then takes the rest.",
        "You put her on her knees, face in the pillow, and fuck her ass with the strap-on in long, steady strokes.",
      ],
      yours: ["The strap grinds against you with every stroke and you come like that, deep in her ass."],
    },
  },
  painal: {
    core: [
      "You don't bother warming her up, and when you push into her ass dry she screams.",
      "You pin her face-down and force your way into her ass while she claws at the sheet.",
    ],
    yours: ["You finish inside her and pull out, and she lies there sobbing."],
    nocock: {
      core: [
        "You don't bother warming her up, and when you push the strap-on into her ass dry she screams.",
        "You pin her face-down and force the strap-on into her ass while she claws at the sheet.",
      ],
      yours: ["You pull out when you're done with her, and she lies there sobbing."],
    },
  },
  mammary: {
    core: [
      "She pushes {tits} together around you and works you between them, looking up at you over the top.",
      "You straddle her ribs and fuck the valley between {tits} while she holds them tight for you.",
    ],
    yours: ["You finish across her chest and throat."],
  },
  facial: {
    core: [
      "You finish on her face and tell her to leave it there, so she kneels where she is with it drying on her cheek and in her {hair}.",
      "You come across her face, and she closes her eyes just in time and very sensibly keeps them closed.",
    ],
  },
  swallow: {
    core: [
      "You finish in her mouth and tell her to swallow, and she does, and then opens her mouth to show you it's gone.",
      "She takes all of it and swallows without being told twice.",
    ],
  },
  penetrative: {
    core: [
      "You lie back and let her take you, and {her} cock is hard as she pushes into you slowly and asks if you're ready, and then she fucks you properly.",
      "She fucks you on your back with your knees over her shoulders, and she's better at it than you expected.",
    ],
    yours: ["You come with her still inside you."],
  },
  group: {
    core: [
      "You bring in a second girl and put them both to work, and they have to take turns on you and keep bumping heads, which is funnier than either of them would like.",
      "You take two of them at once, one riding you while the other's mouth is busy lower down, and {name} keeps glancing at the other one as if she's keeping score.",
    ],
    yours: ["You finish in {name}, and the other girl cleans you off."],
    nocock: {
      core: [
        "You bring in a second girl and put them both to work, one mouth on you and one on your tits, and they keep bumping heads, which is funnier than either of them would like.",
        "You take two of them at once, with {name} between your legs and the other one kissing up your neck, and {name} keeps glancing up at the other one as if she's keeping score.",
      ],
      yours: ["You come on {name}'s tongue while the other girl holds your thighs apart."],
    },
  },
  servicing: {
    core: [
      "You sit back and have her go down on one of the other girls, and you watch her work, and so, with rather more at stake, does the girl she's working on.",
      "You put her on her knees in front of another of yours and tell her to make it good, and you stay to watch that she does.",
    ],
  },
  milking: {
    core: [
      "You fit the cups over her nipples and switch the pump on, and the milk starts in thin jets while she watches the bottles slowly fill.",
      "You milk her by hand with long slow pulls, and her milk runs over your knuckles into the bowl.",
    ],
  },
  breeding: {
    core: [
      "You fuck her slow and deep and finish as far inside her as you can get, and stay there after.",
      "You put a pillow under her hips first, and she knows perfectly well what that means, and then you fuck her and come inside her and keep her like that for a good while afterwards.",
    ],
  },
  teasing: {
    core: [
      "You work her with your fingers until her hips are chasing your hand, and then you stop, and wait, and start again, and stop again, for as long as it amuses you.",
      "You bring her right to the edge three times and leave her there each time, trembling.",
    ],
  },
  getoff: {
    core: [
      "You put your hand between her legs and keep it there until she's done, because that's all this one is for and you're in no hurry about it.",
      "You take your time with her, fingers and mouth, and ask nothing back.",
    ],
  },
  toys: {
    core: [
      "You open the drawer and let her have a good look at what's in it, and then you start small and work your way up.",
      "You strap a vibrator between her thighs, turn it up, and sit back to watch.",
    ],
  },
  rimming: {
    core: [
      "You tell her to use her tongue, and where, and she hesitates for a second before she does as she's told.",
      "She spreads you with both hands and licks, slow and thorough, because you told her to.",
    ],
  },
  "public use": {
    core: [
      "You bend her over a rail on the concourse and fuck her in front of the evening crowd, and somebody films it, and somebody else, rather unexpectedly, claps.",
      "You take her against a pillar outside the shops, and people slow down to watch as they go by, and a few of them stop altogether.",
    ],
    yours: ["You finish inside her and leave her there, legs shaking, for whoever's still looking."],
    nocock: {
      core: [
        "You bend her over a rail on the concourse and fuck her with the strap-on in front of the evening crowd, and somebody films it, and somebody else, rather unexpectedly, claps.",
        "You sit on a bench outside the shops and make her kneel and eat you out where people walk past, and a few of them stop to watch.",
      ],
      yours: ["You finish and leave her there, face wet, for whoever's still looking."],
    },
  },
  exposure: {
    core: [
      "You walk her through the arcade level naked with a hand on the back of her neck, and heads turn in waves as you go.",
      "You make her stand on a bench in the atrium with her hands behind her head while you finish your coffee.",
    ],
  },
  degradation: {
    core: [
      "You tell her what she is, loudly, with people in earshot, and make her repeat it back.",
      "You make her crawl to you across the lounge floor while your guests watch, and thank you when she gets there.",
    ],
  },
  restraint: {
    core: [
      "You tie her wrists to the headboard and her ankles apart, and she tests the knots once and then lies still.",
      "You cuff her hands behind her and push her down on the bed, and now there's nothing she can do but take whatever comes next.",
    ],
    yours: ["You fuck her tied up and leave her tied a while longer after you finish."],
    nocock: {
      core: [
        "You tie her wrists to the headboard and her ankles apart, and she tests the knots once and then lies still.",
        "You cuff her hands behind her and push her down on the bed, and now there's nothing she can do but take whatever comes next.",
      ],
      yours: ["You fuck her tied up with the strap-on and leave her tied a while longer after you finish.", "You sit on her face while she's tied and she can't do anything but work."],
    },
  },
  discipline: {
    core: [
      "You put her over your knee and punish her, twenty strokes, and you make her count every one of them out loud.",
      "You use the crop across the backs of her thighs until they're striped red, and tell her exactly what it's for.",
    ],
  },
  orders: {
    core: [
      "You tell her to strip, slowly, and then to crawl, and then to beg, and she does each thing as you say it.",
      "You make her kneel in the corner with her hands on her head for an hour and tell her not to move, and she manages not to.",
    ],
  },
  "suck her": {
    core: [
      "You kneel between her thighs and take {cock} in your mouth, and she moans, half from that and half from the surprise of her owner doing this for her.",
      "You go down on her properly, your hand on {cock}'s base, until her fingers are knotted in your hair.",
    ],
  },
  "stroke her": {
    core: [
      "You take {cock} in your hand and jerk her off slowly.",
      "You wrap your fist around her and stroke her off while she lies back with an arm over her eyes.",
    ],
  },
  "ride her": {
    core: [
      "You push her onto her back and climb on top, and sink down onto {cock} at your own pace.",
      "You ride her slow, and then not slow at all, and her hands find your hips and grip.",
    ],
    yours: ["You come on her, then she comes in you."],
  },
  "take charge": {
    core: [
      "You lie back and tell her it's hers, and she doesn't need telling twice, so she pins your wrists over your head and takes what she wants from you at her own pace, telling you exactly what to do with your mouth while she's at it.",
      "You give her control and she takes it like it was always hers. She shoves you flat, climbs up and sits on your face, and rides you until she's done with you, not before.",
    ],
  },
  "drain her": {
    core: [
      "You keep going after she comes the first time, and the second time too, and she's begging you to stop a long while before you actually do.",
      "You milk her dry, stroke after stroke, until nothing comes and she's shaking.",
    ],
  },
  "eat her": {
    core: [
      "You push her thighs apart and put your mouth on her cunt, and she starts to say something and ends up moaning instead.",
      "You eat her slowly, tongue and lips, one arm across her hips to hold her down.",
    ],
  },
  "worship her": {
    core: [
      "You spend an hour on her with your hands and mouth, every inch of her, and you don't ask for anything back.",
      "You kiss your way down her body and back up and down again, taking your time over every part of her.",
    ],
  },
  footjob: {
    core: [
      "She oils her feet and works you between her soles, slow and steady, watching your face.",
      "You sit her on the edge of the desk and she strokes you with her feet, toes curled around you.",
    ],
    yours: ["You finish across her feet and ankles."],
  },
  "worship feet": {
    core: [
      "You take her foot in both hands and kiss the arch, then suck her toes one at a time.",
      "You kneel and rub her feet and then put your mouth to them, and she props herself up on her elbows so she can see you do it.",
    ],
  },
  "make her worship": {
    core: [
      "You put your foot in her lap and tell her to be grateful for it, and she kisses it.",
      "You make her kneel and lick your feet clean, one after the other.",
    ],
  },
  "nipple fuck": {
    core: [
      "You press into her nipple and her breast takes you, and she gasps at the sheer strangeness of it.",
      "You fuck one of her nipples while she holds the breast up for you with both hands.",
    ],
    yours: ["You finish inside her breast."],
  },
  suckle: {
    core: [
      "You take her nipple in your mouth and suck, and her milk comes warm and sweet, and she strokes your head while you drink.",
      "You lie against her and nurse, and her milk comes warm and sweet while she strokes your hair.",
    ],
  },
  "belly fuck": {
    core: [
      "She holds {belly} up with both hands and you fuck the crease beneath it.",
      "You press yourself against the underside of {belly} and she moves against you.",
    ],
    yours: ["You finish across the curve of her belly."],
  },
  "belly worship": {
    core: [
      "You spread your hands over {belly} and kiss it all over, and something inside kicks under your lips.",
      "You oil {belly} slowly, and then put your ear against it and listen for a while.",
    ],
  },
  "breed her back": {
    core: [
      "She pins you down and fucks you with {cock} until she comes inside you, and she holds you there after.",
      "She takes you from behind, slow and deliberate, and finishes deep in you with a groan.",
    ],
  },
  "fill her": {
    core: [
      "You finish in her ass and push a plug in before any of it can come back out, and you tell her she's wearing it till tomorrow.",
      "You fuck her ass and come in it and plug it, and she has to walk out of the room like that.",
    ],
  },
  toilet: {
    core: [
      "You put her in the shower on her knees and use her, and afterwards you make her say thank you for it.",
      "You make her kneel in the tub and open her mouth, and she does it because she has no choice in the matter, and then she thanks you.",
    ],
  },
  abuse: {
    core: [
      "You've had a bad day and she happens to be the only one in the room, so you take it out on her.",
      "You grab her by the {hair} and hurt her, and you don't make it about anything.",
    ],
  },
  kissing: {
    core: [
      "You tip her chin up and kiss her, slow, and don't take it any further than that.",
      "You pull her close and kiss her properly, and she's surprised for a moment, and then she kisses you back.",
    ],
  },
  slow: {
    core: [
      "You take the whole night over her, with no hurry and no instructions, just hands and mouths and her body under yours.",
      "You undress her slowly and take your time with every part of her, and when you finally fuck her it's unhurried.",
    ],
    yours: ["You come inside her, holding her close."],
    nocock: {
      core: [
        "You take the whole night over her, with no hurry and no instructions, just hands and mouths and her body against yours.",
        "You undress her slowly and take your time with every part of her, and she takes her time with you.",
      ],
      yours: ["You come with her fingers inside you, holding her close."],
    },
  },
  "ball worship": {
    core: [
      "You kneel between her legs and take {balls} in your hands, then your mouth, sucking each one in turn while you stroke {cock} slowly.",
      "You lick up the underside of {balls} and suck on them one at a time, her cock twitching against your cheek.",
    ],
  },
  prostate: {
    core: [
      "You put her on her back with her knees up and work a lubed finger into her ass and curl it against her prostate, and you massage it steadily until {cock} starts to leak without being touched.",
      "You bend her over and milk her prostate with two fingers, slow and firm, until a steady drip runs from her.",
    ],
  },
  "clit suck": {
    core: [
      "You spread her open and take her swollen clit into your mouth, sucking it like a little cock while she grips the sheets.",
      "You wrap your lips around her oversized clit and bob on it, tongue working underneath, until her hips are bucking.",
    ],
  },
  frot: {
    core: [
      "You press your cock against {cock} and wrap your fist around both, grinding them together until you're both slick.",
      "You straddle her and rub your cock along the length of hers, slow at first, then fast.",
    ],
    yours: ["You cum together, all over her stomach.", "You cum first, across {cock}, and keep stroking until she follows."],
  },
  "cage tease": {
    core: [
      "You run your fingers over her cage and fondle {balls} while she strains against the plastic, and you lick the tip through the bars until she's leaking and begging, and then you stop.",
      "You tease her locked cock through the cage for half an hour, until she's dripping and desperate, and then you leave her locked.",
    ],
  },
  "own cum": {
    core: [
      "You put her on her back with her legs over her head and jerk {cock} until she cums across her own face and into her open mouth, and then you make her lick up whatever she missed.",
      "You stroke her off into a glass and make her drink every drop while you watch.",
    ],
  },
  cbt: {
    core: [
      "You tie off {balls} with a cord and slap them until they're red, then squeeze until she screams.",
      "You flick the head of {cock} and slap {balls}, again and again, until she's sobbing and her legs are shaking.",
    ],
  },
  "tickle feet": {
    core: [
      "You pin her ankles in your lap and run your fingers over {soles}, and within seconds she's shrieking with laughter and thrashing and begging you to stop, which you don't.",
      "You tie her ankles down and tickle {soles} with a feather, then your nails, until she's crying with laughter and out of breath.",
    ],
  },
  bastinado: {
    core: [
      "You tie her ankles to the bar with {soles} facing you and cane them, one stroke at a time, making her count, and by twenty she couldn't stand on them if you asked her to.",
      "You whip the soles of her feet with a thin rod until they're striped red and she's howling.",
    ],
  },
  trample: {
    core: [
      "You lie down on the floor and she steps onto your chest barefoot, walking slowly up and down you and resting {feet} on your face.",
      "She stands on your stomach, balancing with a hand on the wall, then walks up your chest and plants one sole over your mouth.",
    ],
  },
  "foot smother": {
    core: [
      "She leans back on the couch and presses {soles} against your face, making you breathe her in and lick them while she relaxes.",
      "She props {feet} on your face and wiggles her toes in your mouth while she reads.",
    ],
  },
  "toe suck": {
    core: [
      "You take her foot in your hands and suck her toes one at a time, then lick slowly up {soles} from heel to toe.",
      "You kneel and suck on her big toe, then the rest, running your tongue between them while she watches.",
    ],
  },
  "sole job": {
    core: [
      "She lies back and presses {soles} together, and you fuck the gap between them.",
      "You hold her ankles together and slide your cock between {soles}, her toes curling around you.",
    ],
    yours: ["You cum across her toes and the tops of her feet."],
  },
  pedicure: {
    core: [
      "You soak her feet in warm water, scrub {soles} smooth, rub lotion into them, and paint her toenails while she watches.",
      "You sit her down, put {feet} in your lap, and give her a full pedicure, with filing, lotion, and fresh polish on every toenail.",
    ],
  },
  "sleeping together": {
    core: [
      "You tell her she's sleeping in your bed tonight, and she strips and climbs in beside you, and you pull her against you under the covers, but you don't fuck her; you just go to sleep with your arm around her, and in the morning she's still there, warm and pressed against your side.",
      "At the end of the night you take her to your bed and tell her to get in, and she lies down next to you stiffly, expecting to be used, and when nothing happens she slowly relaxes and falls asleep with her head on your shoulder. She wakes before you do, and stays exactly where she is until you get up.",
      "You let her sleep in your bed tonight, and she curls up against your back under the covers, and the two of you talk for a little while in the dark before you both fall asleep, without you touching her except to hold her.",
    ],
  },
  aftercare: {
    core: [
      "You clean her up with a warm cloth, get her into something soft and sit with her until her breathing slows.",
      "You run her a bath and sit on the edge while she soaks.",
    ],
  },
  talk: {
    core: [
      "You sit down with her and ask about her life before she was enslaved, about her family and her job and what she misses, and she talks for a while, and you listen.",
      "You pour two drinks and ask her how she's finding life in the arcology, and it takes her a while, and most of the drink, before she gives you an honest answer.",
    ],
  },
  "worship armpits": {
    core: [
      "She lifts her arm over her head and you put your face in her armpit. She hasn't washed since this morning, and you breathe her in before you start to lick.",
      "You kiss the soft hollow under her arm, then the other one, slowly, until she's laughing and squirming and holding your head there anyway.",
    ],
  },
  "smell her": {
    core: [
      "She comes straight from her shift, still sweaty, and you take your time with her neck and under her arms and the backs of her knees and her feet, and last of all between her legs, telling her what you smell as you go.",
      "You make her stand still while you smell her all over, and she goes red, and then somewhere along the way she stops being embarrassed and starts pushing herself into your face.",
    ],
  },
  "ass worship": {
    core: [
      "You kneel behind her and kiss your way across {ass}, then spread her and use your tongue where she reaches back and points.",
      "She bends over the arm of the couch and you worship {ass} with your hands and mouth until her knees are shaking.",
    ],
  },
  facesit: {
    core: [
      "You lie back and she climbs up and sits on your face with all her weight, her thighs closed over your ears, and she grinds slowly and lifts off when she decides you can breathe.",
      "She straddles your head facing your feet and lowers herself onto your mouth, and she stays down a long time, because she isn't in a hurry for anyone.",
    ],
  },
  "peg you": {
    core: [
      "She buckles on the strap-on and bends you over the bed, and she's slow at first and then not slow at all, and she tells you exactly how you look taking it.",
      "She lubes the strap-on in front of you, taking her time, and then she fucks you on your back with your knees pushed up, watching your face.",
    ],
  },
  "lock you": {
    core: [
      "She locks the little steel cage onto your cock herself and tugs it to check, and then she hangs the key on a chain around her neck and pats it and smiles at you.",
      "You hand her the cage and the key, and she takes her time fitting it and enjoys the click, and tells you she'll think about when you can come.",
    ],
  },
  spit: {
    core: [
      "You kneel with your mouth open, and she gathers it and takes aim and spits, and then does it again on your cheek, and watches you swallow.",
      "She holds your chin up and spits in your mouth, then tells you to say thank you, and does it again when you do.",
    ],
  },
  ballbust: {
    core: [
      "You stand with your legs apart and your hands behind your back, and she takes her time about it before she knees you, and then she watches you fold.",
      "She cups your balls almost gently, then squeezes, slowly, watching your face until you make the noise she wanted.",
    ],
  },
  "mock your cock": {
    core: [
      "She looks at your cock for a long moment and holds her hand up next to it, and starts laughing, and then she tells you exactly what she thinks of it.",
      "She gets her favourite toy out of the drawer and holds it against you for comparison, and she doesn't need to say anything at all, but she says plenty anyway.",
    ],
  },
  footstool: {
    core: [
      "You kneel on all fours and she puts her feet up on your back, crossed at the ankle, and picks up a book, and an hour goes by without her looking down at you once.",
      "She rests her drink on the small of your back and her bare feet on your shoulders, and talks to someone on the phone as if you were furniture.",
    ],
  },
  "watch her": {
    core: [
      "One of your guards is in your bed with her and you're in the chair in the corner. She looks over his shoulder at you the whole time, and afterwards she tells you how much bigger he was.",
      "She takes the guard by the hand past you and leaves the door open, so you watch all of it, and when he's gone she lies back and tells you about it again anyway, slowly and in detail.",
    ],
  },
  "choked by her": {
    core: [
      "She straddles you and puts her hand around your throat, and she squeezes and lets go and squeezes again, watching your face go red with real interest.",
      "She rides you with one hand on your throat, and decides when you breathe.",
    ],
  },
  tribute: {
    core: [
      "She holds her hand out and names a number, and you count it into her palm and thank her for taking it, and she makes you say it again.",
      "You transfer the money while she watches the screen, and she smiles when it lands and tells you to kiss her foot for the privilege.",
    ],
  },
  "choke her": {
    core: [
      "You put her on her back and your hand around her throat while you use her, and you decide when she breathes.",
      "You hold her down by the throat, and her eyes go wide and then heavy, and her hands grip your wrist without trying to pull it away.",
    ],
  },
  "leash her": {
    core: [
      "You clip the leash to her collar and put the ears on her and walk her round the suite on her hands and knees, and you pet her head when she's good.",
      "She crawls beside you on the leash through your rooms, and sits when you tell her to, and you scratch behind her ear.",
    ],
  },
  "tickle her": {
    core: [
      "You pin her wrists over her head and tickle her ribs and under her arms until she's shrieking, then crying with laughter, then begging.",
      "You hold her down and dig your fingers into her sides, and she thrashes, laughing so hard she can't breathe.",
    ],
  },
};

/* ── how it landed, written on her body ─────────────────────────────────────────────────────── */

const LANDED: Record<ActOutcome["landing"], string[]> = {
  wanted: [
    "She's into it from the first minute, and her breathing goes ragged and she pushes back for more as if she's worried you might stop.",
    "She stops pretending to be calm about it, and her toes curl.",
    "She's {wet} before you've properly started, and she makes a noise she doesn't bother hiding.",
    "Her eyes close and her whole body goes loose under you, as if she's been waiting all day for this.",
  ],
  willing: [
    "She goes along with it happily enough, and some of it she plainly likes.",
    "She's relaxed, and sighs happily when you get it right.",
    "She's comfortable with it, and she enjoys it a little more than she lets on.",
  ],
  endured: [
    "She does what's expected of her, staring at the ceiling the whole time.",
    "She goes through the motions without any enthusiasm.",
    "She just waits for it to be over, and it's obvious that's all she's doing.",
  ],
  hated: [
    "She does it, but she hates every second, and it shows.",
    "She goes rigid and clenches her fists, close to tears.",
    "She flinches every time, and by the end she's shaking with misery.",
  ],
  nothing: [
    "She lies there and lets it happen, and doesn't seem to feel much of anything.",
    "She makes the right noises, but she's obviously faking.",
    "It doesn't do anything for her either way, and she doesn't bother pretending it does.",
  ],
};

/** Being hurt or shown off lands differently from being fucked, so it gets its own words. */
const PAIN_LANDED: Record<ActOutcome["landing"], string[]> = {
  wanted: ["She arches into every stroke and makes a sound that isn't a complaint.", "By halfway she's pushing back for the next one.", "She's flushed and {wet} by the end of it, and not from crying."],
  willing: ["She takes it without fuss, breathing through each one.", "She holds position, and she doesn't make you tell her twice."],
  endured: ["She takes it in silence, refusing to give you the satisfaction.", "She counts out loud, voice flat, and doesn't lose count."],
  hated: ["She cries by the end, quietly, and hates that you can see it.", "She flinches at every one and her hands keep trying to cover herself.", "About halfway through she stops reacting and just shakes."],
  nothing: ["She takes it without much reaction.", "She doesn't react much, and it's honestly hard to tell whether she feels it at all."],
};
const SHOWN_LANDED: Record<ActOutcome["landing"], string[]> = {
  wanted: ["She's {wet} by the time the first stranger stops to look, and she doesn't hide it.", "The more of them look, the brighter her eyes get."],
  willing: ["She holds her head up and lets them look.", "She's steadier about it than you expected."],
  endured: ["She fixes her eyes on a point on the far wall and keeps them there.", "She keeps her face carefully blank."],
  hated: ["She can't stop her face going red and her eyes going wet, and somebody in the crowd laughs.", "She tries to hide behind her own hands and you don't let her."],
  nothing: ["She doesn't seem to notice the crowd much either way."],
};

const TENDER_LANDED: string[] = [
  "She's surprised by the affection, and a little suspicious, but she enjoys it.",
  "She relaxes and leans into you, a little at a time.",
  "She's grateful, and it shows in everything she does for the rest of the night.",
];

/** She's on top of you, not lying back: the femdom acts get her taking it. */
const DOMMED_LANDED: Record<ActOutcome["landing"], string[]> = {
  wanted: ["She's flushed and {wet} by the end, and she looks down at you like she owns the room.", "She's breathing hard and grinning, and she doesn't want it to be over.", "Her voice drops and her eyes go dark, because this is the thing she's been wanting all along."],
  willing: ["She gets into it more than she expected to.", "She's careful at first, then less careful, and she likes that."],
  endured: ["She does it because you asked, and keeps glancing at you to check you really mean it.", "She goes through with it, stiffly, not sure what you want from her."],
  hated: ["She does it, but she can't look at you, and her hands are shaking.", "She hates being made to do this to you, and it shows."],
  nothing: ["She does it without much feeling either way.", "She's polite about it, and that's about all she is."],
};

const SERVED_LANDED: string[] = [
  "She lies back and lets you, and somewhere along the way her hand ends up in your hair.",
  "She watches you do it, amazed that her owner is serving her.",
  "Her thighs tremble against your head.",
];

/* ── finishing ──────────────────────────────────────────────────────────────────────────────── */

function comeLine(p: Person, o: ActOutcome, r: Rng): string {
  const w = bodyWords(p);
  const hasCock = !!w.cock;
  if (o.landing === "hated") {
    return fill(r.pick([
      "Her body betrays her and she comes anyway, and she's so humiliated by it that she turns her face into the sheet.",
      "She comes, and hates herself for it.",
    ]), w);
  }
  const pool = hasCock ? [
    "{cock} jerks and she comes in spurts across {belly}, gasping.",
    "She comes hard, {cock} pulsing, and her back comes off the bed.",
    "She spills over your hand with a groan, hips bucking.",
  ] : [
    "Her thighs clamp around you and she comes with a loud moan, then lies there panting.",
    "She comes, shuddering, fingers digging into your arm, and it goes on longer than she expected.",
    "Her back arches and she comes, soaking the sheet, and laughs once, breathless, at herself.",
    "She comes hard, crying out before she can stop herself.",
  ];
  return fill(r.pick(pool), w);
}

function leftLine(p: Person, r: Rng): string {
  return fill(r.pick([
    "She doesn't come, though she's close, and her hips keep moving for a while after you've stopped.",
    "She's left wound tight and flushed, and she presses her thighs together when you pull away.",
    "She's right on the edge when you stop, and she makes a small, frustrated sound.",
  ]), bodyWords(p));
}

/* ── the moments ────────────────────────────────────────────────────────────────────────────── */

/** The first time you do a given thing with her. Not a claim about her whole life — about the
 *  two of you. */
const FIRST: string[] = [
  "It's the first time you've done this with her, and she's a little unsure of herself.",
  "It's the first time she's done this with you, and she's still finding her way.",
  "It's new for her, and she's still thinking about it afterwards.",
];
const FIRST_TENDER: string[] = [
  "You haven't treated her like this before, and she's not sure what to make of it.",
  "It's the first time you've done this for her, and it surprises her.",
];

/** Finding the pregnancy fetish reads the act's direction: she can be the one doing the breeding,
 *  and then "you finish inside her" is backwards. */
function pregnancyFound(o: ActOutcome): string {
  const act = ACT_BY_ID[o.act];
  if (act?.group === "hers" && act.tags.includes("breeding")) return "When she finishes inside you she keeps a hand flat on your stomach and holds you there, because breeding is what gets her off, and now you know it.";
  if (act?.tags.includes("belly worship")) return "She keeps your hands on her belly the whole time and doesn't want you to stop, and it's plain enough that what she wants is to be bred.";
  return "When you finish inside her she puts a hand on her stomach and keeps it there, and it's plain enough that what she wants is to be bred.";
}

function discoveryLine(p: Person, o: ActOutcome, r: Rng): string {
  if (o.discoveredIds && o.discoveredIds.length > 1) return `You learn that ${o.discovered}.`;
  const f = p.persona.fetishes.find((x) => x.known && (o.discoveredIds ? o.discoveredIds.includes(x.name) : o.discovered?.includes(FETISH_BY_ID[x.name]?.name ?? "§")));
  if (f) {
    const lines: Record<string, string[]> = {
      boobs: ["When you get your hands on {tits} she moans, because she has a thing for her breasts, and now you know it."],
      buttslut: ["The moment you're in her ass she stops pretending and pushes back onto you and begs for more, and there's no getting round it, she's a buttslut."],
      cumslut: ["When you finish she chases it with her tongue, because she's a cumslut and that was her favorite part of the whole thing."],
      humiliation: ["It's the watching that does it, and the more people look the wetter she gets, because she gets off on humiliation and now you know it."],
      submissive: ["Once she's got no say in it at all she relaxes completely, because she's submissive, and now you know it."],
      dom: ["Given an inch of control she takes the whole thing and her eyes light up, because she's a dom at heart."],
      masochist: ["It's the hurting that gets her there, because she's a masochist."],
      sadist: ["She enjoys seeing someone else hurt, because she's a sadist."],
      pregnancy: [pregnancyFound(o)],
    };
    return fill(r.pick(lines[f.name] ?? [`She's a ${FETISH_BY_ID[f.name]?.name}, and it was obvious once you saw it.`]), bodyWords(p));
  }
  if (o.discovered?.includes("quirk") || (p.persona.quirk?.known && o.discovered?.includes(p.persona.quirk.id))) {
    return `From how she took that, it's clear she's a ${p.persona.quirk?.id}.`;
  }
  if (p.persona.flaw?.known && o.discovered?.includes(p.persona.flaw.id)) {
    return `She ${p.persona.flaw.id}, and it was obvious from her face.`;
  }
  return o.discovered ? cap(o.discovered) + "." : "";
}

function convertedLine(p: Person, o: ActOutcome): string {
  if (!o.converted) return "";
  const [from, to] = o.converted.split(" → ");
  if (p.persona.paraphilia === to) return `She doesn't just like it any more, she needs it, and her ${from} fetish has become ${to}.`;
  return `She used to be ${from}, and now she's a ${to}.`;
}

/* ── putting it together ────────────────────────────────────────────────────────────────────── */

export interface Written {
  /** Paragraphs of narration, in order. */
  paragraphs: string[];
  /** What she says, if anything, already in her register. */
  said?: string;
  /** Short labels for the moment, shown as tags. */
  tags: string[];
}

/** How many times this has been written for this person, so repeat nights do not read the same. */
function seedFor(s: SaveState, p: Person, act: string): string {
  return `write:${p.id}:${act}:${p.acts?.[act] ?? 0}:${s.turn}`;
}

export function writeAct(s: SaveState, p: Person, o: ActOutcome, opts?: { lead?: boolean }): Written {
  const r = rng(seedFor(s, p, o.act));
  const act = ACT_BY_ID[o.act];
  const found = ACT_TEXT[o.act];
  const text: ActText | undefined = found?.nocock && !hasCock(s) ? found.nocock : found;
  const w = bodyWords(p);
  const reg = registerOf(p);
  const tags: string[] = [];
  const paras: string[] = [];

  // Lead-in: only when this is the start of an encounter, not the fourth thing in a row.
  const last = s.history.at(-1);
  const fresh = !last || !last.present.includes(p.id) || last.turn < s.turn;
  if (opts?.lead ?? fresh) paras.push(fill(r.pick(LEAD[reg]), w));

  // The act.
  const core = text ? r.pick(text.core) : `${cap(act.what)}.`;
  const tender = act.group === "tenderness";
  const receiving = actDirection(o.act);
  const served = act.group === "hers" || act.tags.includes("worship");
  const pain = act.group === "discipline" && (act.tags.includes("pain") || act.tags.includes("punishment") || act.tags.includes("orders"));
  const shown = act.group === "display";
  const dommed = act.tags.includes("femdom");
  const react = tender ? r.pick(TENDER_LANDED)
    : dommed ? r.pick(DOMMED_LANDED[o.landing])
    : served && o.landing !== "hated" ? r.pick(SERVED_LANDED)
    : pain ? r.pick(PAIN_LANDED[o.landing])
    : shown ? r.pick(SHOWN_LANDED[o.landing])
    : r.pick(LANDED[o.landing]);
  // Scenes that already carry her reaction to the end of the night do not get a second one.
  const selfContained = o.act === "sleeping together" || !!receiving;
  // Forced on her, it's written as forced (engine/compliance); terrified, she shakes through it.
  const hole = o.strain?.fit.hole;
  const made = (o.stance === "resists" || o.stance === "fights") && !tender && !served;
  const body = made ? r.pick(FORCED[hole ?? "other"]) : core;
  const fear = o.stance === "terrified" && !tender ? r.pick(TERRIFIED) : "";
  paras.push(selfContained ? fill(body, w) : [fear, fill(body, w), fill(made ? r.pick(FORCED_LANDED) : react, w)].filter(Boolean).join(" "));
  // How it fit, and what it did to her (engine/fit).
  const fitWord = o.strain && !(o.strain.fit.hole === "throat" && (o.strain.fit.word === "loose" || o.strain.fit.word === "easy")) ? FIT_LINE[o.strain.fit.word] : "";
  const fit = o.strain ? [fitWord, o.strain.after ? `${cap(o.strain.after)}.` : ""].filter(Boolean).join(" ") : "";
  if (fit) paras.push(fit);

  // The end of it.
  const end: string[] = [];
  if (o.first) { if (!receiving) end.push(made ? "It's her first time, and this is how she'll remember it." : r.pick(tender || served ? FIRST_TENDER : FIRST)); tags.push("first time"); }
  if (o.finished) { if (!receiving) end.push(comeLine(p, o, r)); tags.push("she came"); }
  else if (p.psyche.arousal >= 70 && act.base.arousal > 0) { end.push(leftLine(p, r)); tags.push("left wanting"); }
  if (act.base.release >= 5 && text?.yours) {
    // Finding out she wants to be bred is found out BY finishing inside her, so that is how it ends.
    const bred = o.discoveredIds?.includes("pregnancy");
    end.push(fill(bred ? text.yours[0] : r.pick(text.yours), w));
  }
  if (end.length) paras.push(end.join(" "));

  if (o.discovered) { paras.push(discoveryLine(p, o, r)); tags.push("found out"); }
  if (o.converted) { paras.push(convertedLine(p, o)); tags.push("changed"); }

  // What she says. Tenderness and pain get their own lines; otherwise it is how it landed.
  let said: string;
  // Forced, she doesn't thank you for it.
  if (made) said = say(s, p, "pain", r);
  else if (o.finished && o.landing !== "hated") said = say(s, p, "came", r);
  else if (tender) said = say(s, p, o.act === "talk" ? "talk_open" : "tender", r);
  else if (act.tags.includes("pain") && o.landing !== "wanted") said = say(s, p, "pain", r);
  else if (!o.finished && p.psyche.arousal >= 70 && act.base.arousal > 0) said = say(s, p, "left", r);
  else if (["toilet", "degradation", "make her worship"].includes(o.act)) said = say(s, p, "thank", r);
  else said = say(s, p, o.landing, r);

  return { paragraphs: paras.filter(Boolean), said, tags };
}

const FORCED: Record<"vagina" | "anus" | "throat" | "other", string[]> = {
  vagina: ["You push her down and force her legs apart, and she fights you the whole way in and then goes still.", "She tries to close her legs, but you hold them open and force yourself into her."],
  anus: ["You bend her over and hold her there by the back of the neck while you force yourself into her ass, and she screams into the cushion.", "She claws at the sheets and begs you to stop as you force your way into her ass."],
  throat: ["She keeps her mouth shut until you pinch her nose, and then you force yourself down her throat while she chokes and slaps at your thighs."],
  other: ["She doesn't want it and fights you, and you make her anyway."],
};
const FORCED_LANDED = ["She hates every second of it, and hates you for it.", "She cries the whole time, and doesn't stop when you're done."];
const TERRIFIED = ["She's shaking before you touch her, and she doesn't say no.", "She does exactly what she's told, fast, with her eyes squeezed shut."];
const FIT_LINE: Record<string, string> = {
  loose: "She's loose around you and barely feels it.",
  easy: "It slides in easily, and she hardly feels it.",
  fits: "",
  snug: "It's a tight fit, and she feels every inch of it.",
  struggle: "It's too big for her, so it takes a long time and a lot of lube to get it in at all, and it hurts her the whole way.",
  damage: "It doesn't fit, and forcing it in tears her.",
};

/** The one-line version, for the log and the report. */
export function summarise(p: Person, o: ActOutcome): string {
  const act = ACT_BY_ID[o.act];
  const how = { wanted: "she loved it", willing: "she was into it", endured: "she put up with it", hated: "she hated it", nothing: "it did nothing for her" }[o.landing];
  return `${act.name} — ${how}${o.finished ? ", and she came" : ""}.`;
}
