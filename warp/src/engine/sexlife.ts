import { onHold } from "./pursuits";
/**
 * WHAT SHE'S LIKE IN BED, AND WHAT HER WORK DOES TO IT.
 *
 * Her sex skills, her fetishes, her quirk, her sexual flaw and her paraphilia all existed, and the
 * scene never heard of any of them: nothing on her card said she was an expert at oral or had never
 * taken it in the ass, that she was a cumslut or a dom, that she hated anal, that she'd crossed
 * into needing it. They moved her price and how an act landed, and nothing you could see. In the
 * original they were half the character: skills in every sex scene, fetishes fed or starved by her
 * job, a paraphilia as a need, quirks and flaws as what made her good or bad at her work.
 *
 * Now:
 *   · Her card has all of it as fact for the narrator, in words. What you don't know yet she still
 *     is: the narrator shows it in what she does, without naming it, which is how you find out.
 *   · An act says how good she is at it, and skill is technique: a practised woman takes more in
 *     her pussy or ass with less pain, an untrained one is awkward and it hurts.
 *   · Each week her job (and what you did with her) feeds her fetish or doesn't. Fed, she's easier
 *     and it grows; a strong one starved leaves her wound up. A paraphilia is a need: fed, she's
 *     happy and devoted; starved, she's miserable and resentful, and the report says so.
 *   · Her quirk makes her better at the work that fits it, her flaw worse at the work it clashes
 *     with, and the money says so.
 */
import { preferenceLine } from "./kinks";
import type { Person, SaveState } from "./types";
import { FETISH_BY_ID, FLAW_BY_ID, QUIRK_BY_ID, ACT_BY_ID, fetishBand } from "../data/intimacy";
import { clamp, shove } from "./psyche";
import { obeys, type Stance } from "./compliance";
import { forcedAllowed, slaveSex } from "./houserules";
import { DOMINANT, dominantStrength, reachOf } from "./nature";

const SKILL_WORD = (n: number) => (n >= 100 ? "masterful" : n > 60 ? "expert" : n > 30 ? "skilled" : n > 10 ? "basic" : "untrained");

const SKILL_SHOWS: Record<string, Record<string, string>> = {
  oral: { untrained: "she's clumsy with her mouth, with teeth, gagging and no rhythm", basic: "she knows the basics with her mouth", skilled: "she's good with her mouth", expert: "she's very good with her mouth, deep and wet, and she knows exactly what she's doing", masterful: "she can do anything with her mouth and throat" },
  vaginal: { untrained: "she's stiff and awkward when she's fucked, and doesn't know how to move", basic: "she can ride and move a little", skilled: "she moves well and grips on purpose", expert: "she fucks like a professional", masterful: "she can make a man come with her pussy alone" },
  anal: { untrained: "she's never learned anal, so she can't relax for it and it hurts", basic: "she can relax for anal if she's warmed up", skilled: "she takes anal well", expert: "she takes anal easily and knows how to make it good", masterful: "anal is her best trick" },
  penetrative: { untrained: "she's never used her cock on anyone, so she's clumsy and too fast", basic: "she can fuck with her cock", skilled: "she knows how to use her cock", expert: "she fucks with her cock like a stud", masterful: "her cock is a weapon and she knows it" },
  whoring: { untrained: "she doesn't know how to work a client", basic: "she can handle a client", skilled: "she's a good whore", expert: "she's an expert whore who gets paid for more than she gives", masterful: "she's a legend of a whore" },
  entertainment: { untrained: "she has no idea how to perform or flirt", basic: "she can flirt and dance a little", skilled: "she's a good performer", expert: "she's a polished entertainer", masterful: "she's a star" },
};

/** Her sex skills, in words. */
export function skillsLine(p: Person): string {
  const s = p.skills;
  const parts = [
    `orally she's ${SKILL_WORD(s.oral)} (${SKILL_SHOWS.oral[SKILL_WORD(s.oral)]})`,
    p.body.vagina !== null ? `with her pussy she's ${SKILL_WORD(s.vaginal)} (${SKILL_SHOWS.vaginal[SKILL_WORD(s.vaginal)]})` : "",
    `at anal she's ${SKILL_WORD(s.anal)} (${SKILL_SHOWS.anal[SKILL_WORD(s.anal)]})`,
    (p.body.dick ?? 0) > 0 ? `with her cock she's ${SKILL_WORD(s.penetrative ?? 0)} (${SKILL_SHOWS.penetrative[SKILL_WORD(s.penetrative ?? 0)]})` : "",
    `as a whore she's ${SKILL_WORD(s.whoring)}`,
    `as a performer she's ${SKILL_WORD(s.entertainment)}`,
  ].filter(Boolean);
  return `HER SKILLS. These are facts, so they show in what she actually does, whether that's skilled or clumsy. ${parts.join(", ").replace(/^./, (c) => c.toUpperCase())}.`;
}

/* ── who she is in bed ───────────────────────────────────────────────────────────────────────
 * A one-line note ("she likes being in charge in bed") lost to everything else on her card: a
 * forged voice that says she goes still and quiet, an agenda of staying out of trouble, a stance
 * that says she obeys. The narrator wrote the quiet, obedient woman and the dom never showed. So
 * each one is spelled out as what she does when sex happens, it's said to win over the quieter
 * reading of her personality, and how it sits with her obeying the owner is said too. */

const FETISH_SHOWS: Record<string, string> = {
  dom: "she wants to be the one in charge, so she takes the top whenever she can get it and pins wrists and sets the pace, telling her partner what to do and how, and she kisses hard and bites, because giving orders and making someone take it is what gets her wet, while lying there being used does very little for her and she's always trying to turn it around",
  sadist: "someone else's pain is what gets her off, so she pinches and slaps and bites and digs her nails in, and all the while she watches the face she's hurting, because a wince or a whimper does more for her than anything anyone could do to her",
  masochist: "pain is what gets her off, so she wants it rough and pushes into the slap rather than away from it, and she asks to be hurt and comes harder for a bruise, while gentle sex does nothing for her at all and she gets visibly impatient with it",
  submissive: "she wants to be told what to do and held down, and an order or a hand on her throat melts her, so she goes soft and wet when she's gripped and used, and she's quite lost when someone asks her what she wants",
  humiliation: "being watched and shamed is what gets her off, so she wants an audience, and to be exposed in front of it and called what she is, and she blushes scarlet and gets wetter for every word of it, while privacy just bores her",
  cumslut: "she's after cum, and she wants it in her mouth or on her face, so she asks for it and swallows it and licks up whatever she missed, and the taste of it is what finishes her",
  buttslut: "she wants it in her ass, so she pushes back onto it and asks for it there by name, and it's anal that makes her come hardest of anything",
  boobs: "her breasts are everything to her, and having them played with or sucked or squeezed or fucked gets her off faster than anything else, so they're the first thing she offers whenever anyone comes near her",
  pregnancy: "she wants to be bred, so she begs to be filled and wants it left inside her afterwards, and being pregnant, or even just the thought of it, makes her desperate",
  armpits: "she wants her armpits worshipped, so she lifts an arm and puts a face in it, and she's stopped shaving them for the purpose, and a tongue there gets her wetter than one between her legs ever could",
  musk: "she wants her smell to be wanted, so she comes to bed unwashed on purpose and pushes a face into her armpit or her neck or the arch of her foot, and watches it breathe her in",
  facesitting: "she wants to sit on a face, so she climbs up and settles her whole weight and closes her thighs and grinds, and she lifts off when she decides to rather than when she's asked",
  assworship: "she wants her ass worshipped, so she presents it and reaches back to spread herself, and then she tells the tongue exactly where to go and how long it's expected to stay there",
  goddess: "she wants to be worshipped rather than fucked, knelt to and praised out loud and kissed all over as if her body were holy, and being treated as something to use leaves her cold",
  pegging: "she wants to fuck her partner with a strap-on, so she talks about it and buckles it on given half a chance, and the sound a man makes taking it is what she's really after",
  keyholder: "she wants her partner locked in a cage with the only key on a chain around her neck. Until he is, she owns when he comes: she makes him ask, stops him at the edge, and takes an orgasm he had without her say-so as hers he wasted. Once he's locked, she checks the lock, keeps count of the days, and teases him through the bars by stroking it, grinding on it, and sitting on his face while he strains against it. She edges him when she unlocks him, ruins it more often than not, and squeezes or flicks the cage and his balls when he begs. She takes other men while he's locked, makes him watch or listen or clean up afterwards, and reminds him that they get to come and he doesn't",
  spit: "she wants to spit in an open mouth or on a face and watch it get swallowed, and although it's only a small thing it gets her a good deal wetter than you'd think it should",
  ballbusting: "she gets off on hurting balls, whether with a knee or a slap or a long slow squeeze, and the part she's really waiting for is the face someone makes when she does it",
  findom: "money spent on her because she said so is what gets her wet. She puts a price on things, holds out her hand and waits, and makes sure the owner sees what his money bought. The handing over does more for her than being touched, and it shows in her face and her mood, never in her explaining it",
  sph: "she gets off on laughing at a cock, so she measures it with her fingers and compares it to her toys and to men she's had, and says exactly how little it does for her, and a properly small one is a real delight to her",
  cuckoldress: "she wants her partner to watch her with someone bigger and better, and then to hear all about it afterwards in detail, because his face while it happens is the whole point of it for her",
  petplay: "she wants to be a pet, with ears and a collar and a leash, down on all fours being praised and petted with a bowl on the floor, and once she's in it she'll happily stay there for hours",
  breathplay: "a hand on a throat is her thing, whether it's hers on her partner's or someone else's on hers, because right at the edge of running out of air is where she comes",
  voyeur: "she gets off watching other people fuck, her owner with someone else or anyone at all who doesn't know she's there, and given the choice she'd rather watch than join in",
  tickling: "being tickled until she can't breathe gets her off, and she begs for it to stop and for it to go on in the very same breath",
  "scat": "shit gets her off. She wants to squat over a partner and go on him, or to have it done on her, to smear it and smell it and be filthy with it, and the disgust on someone's face is half of it",
  "watersports": "piss gets her off. She wants to piss on a partner, in his mouth and over his face, or to kneel in the shower and be pissed on and made to drink it, and the warmth and the shame of it is what does it",
  "trampling": "she wants to stand on her partner. She walks up and down his body, grinds a heel into his stomach, stands on his hands and his face and shifts her weight while he takes it",
  "boots": "she wants her boots worshipped. She sits with her boot held out and has her partner lick the leather clean, sole and heel, and kiss it, and thank her for letting him",
  "bondage": "she wants to be tied, with rope or cuffs or a spreader bar or anything else that means she can't move, and being used or simply left like that is what gets her off, and the tighter it is the better she likes it",
  "rigger": "she wants to tie her partner up. She trusses him wrist to ankle, gags him, and uses him, teases him or leaves him there as she likes, and his struggling in the ropes is what does it for her",
  "spanking": "she wants to be spanked, over a knee with her ass bare, hard and for a long time, counting them out, and she comes harder sore",
  "disciplinarian": "she wants to punish her partner. She bends him over, spanks him or canes him, makes him count each one and thank her, and stops when she's satisfied, not when he asks",
  "exhibitionism": "she wants to be watched, so she likes the window open and the door unlocked and a crowd on the concourse, and the more strangers who see her fucked the harder she comes",
  "freeuse": "she wants to be free use, taken whenever someone wants her, without warning or asking, in the middle of whatever she's doing, and to just carry on while it's done to her",
  "sissy": "she wants to sissify her partner. She puts him in panties, a skirt and heels, does his makeup, gives him a girl's name, and fucks him like a girl, and his shame is what gets her off",
  "cei": "she wants a man to eat his own cum. She makes him come on her feet, her hand or her belly and lick it up, or makes him swallow it out of her, and watching him do it is what gets her off",
  "denial": "she wants to be denied, brought right to the edge over and over and then stopped and told no, for hours or for days, until she's begging, so that coming at all is the reward",
  "praise": "praise is what gets her off, so being told she's a good girl and that she's beautiful and that she's doing well while she's being fucked does more for her than any touch, and she comes on the words",
  "degradation": "she wants to be degraded, called a whore and a slut and a cunt and a hole, spat on and slapped and treated like a thing, and the filthier it gets the harder she comes",
  "ravishment": "she wants to be taken, ambushed and held down while she fights with a hand over her mouth and fucked whatever she says, because losing the fight is what gets her off",
  "lactation": "milk is what gets her off, whether she's being milked by hand or by a pump or has someone nursing at her, and with her breasts full and leaking she can come from that alone",
  "mommydom": "she wants to mother her partner. He's her good boy, she nurses him, praises him, tells him what's good for him and fucks him slow, and his needing her is what gets her off",
  "latex": "she wants latex, whether she's sealed in it head to foot or putting her partner in it, all polished and tight and squeaking, and the smell of rubber alone is enough to get her wet",
  "knifeplay": "she wants a blade, the flat of a knife drawn over her skin or the point at her throat or the edge resting on a nipple, and it's the fear of it that gets her off",
  "wax": "she wants hot wax, dripped slow onto her breasts and her belly and between her legs so that she flinches at every drop, and then peeled off her afterwards",
  "gangbang": "she wants a crowd, a whole room of men using her one after another and all at once in every hole until she's dripping and can't stand, and she wants to lose count of them",
  "footworship": "she wants her feet worshipped, rubbed and kissed with her toes sucked one at a time and her soles licked by someone down on his knees, and she can come from that alone",
  "chastity": "she wants to be locked, in a chastity belt she can't take off with the key on her owner's neck, so she's touched only when he decides, and it's the wanting that does it for her",
  furniture: "she wants a person for furniture, as a footstool under her feet, a seat, or a table for her drink, and she wants to forget they're there",
};

const PARAPHILIA_SHOWS: Record<string, string> = {
  abusive: "she needs to dominate someone and abuse them sexually, holding them down and using them for her own pleasure and making them cry and then keeping on going, because that's what gets her off and nothing else really does, and when she's starved of it she's tense and short-tempered and rough with things and people alike",
  malicious: "she needs to hurt people to get off, with real pain and tears and marks left behind, so she's always looking for chances to be cruel, since it's the only thing that ever finishes her, and when she's starved of it she turns vicious in a hundred small ways",
  "self hating": "she needs to be hurt and degraded, because somewhere along the way she decided she deserves it, so she begs for it and wants it to go further than is safe, and kindness only makes her uneasy",
  "attention whore": "she needs to be seen having sex, because the audience is the whole point of it for her, and sex in private barely registers at all",
  "cum addict": "she needs cum, constantly, so she thinks about it all day and begs for it whenever she can, and she gets shaky and irritable when she goes without",
  "anal addict": "she needs it in her ass, constantly, so she begs for anal at every opportunity, since nothing else really gets her off any more",
  "breast growth": "she's obsessed with her breasts getting bigger, so she talks about it and touches them all the time, and it's their growing that actually gets her off",
  breeder: "she's obsessed with being bred and being pregnant, so it's what she wants out of every single fuck, and not being pregnant torments her",
  neglectful: "she's given up having needs of her own, so all that matters to her in bed is the other person's pleasure, and her own barely registers with her any more",
  "scent obsessed": "she needs her smell worshipped. She won't wash before bed, she pushes faces into her armpits and under her feet, and nothing gets her off unless someone breathes her in first",
  "goddess complex": "she needs to be worshipped, and she expects the kneeling and the praise and the service as no more than her due, so sex that isn't worship barely registers with her",
  throne: "she needs to sit on faces, because having a partner underneath her is how she comes, and she stays down a little longer every time",
  "keyholder for life": "she needs her partner locked up, permanently, so the cage stays on and the key never leaves her neck, and release is something she hands out once in a long while and usually ruins when she does, because teasing him through it and hurting it and having other men in front of him while he's locked are what get her off, and an unlocked man in her bed just bores her",
  humiliatrix: "she needs to humiliate her partner, laughing at him and spitting on him and pegging him and telling him what he is, because that's the only thing that ever really finishes her",
  cuckqueen: "she needs her partner to watch her with someone else, and to know he isn't enough",
  "pet for life": "she needs to be a pet, on a leash, praised and petted and gone somewhere past words, because being a person in bed doesn't do anything for her any more",
  "breath addict": "she needs the edge of running out of air, from a hand on a throat or a face under her thighs, and without it she can't come",
  "filth pig": "she needs filth, shit and piss on her or from her with all the smell and the mess that comes with it, so clean sex barely registers, and when she's starved of it she gets restless and crude",
  "piss slut": "she needs piss, on her or from her, in her mouth or over her face, and sex without it leaves her cold",
  "tribute junkie": "she needs to be paid, with tribute and gifts and money handed over just because she said so, and it's what she thinks about all day and what she comes from at night",
};

/** The paraphilias that need a victim rather than a partner. */
const ABUSIVE = new Set(["abusive", "malicious"]);

/** Whether she's the kind who takes charge in bed: a dom or sadist fetish that's real, or the
 *  paraphilia either becomes. */
export function dominantInBed(p: Person): boolean {
  return p.persona.fetishes.some((f) => DOMINANT.has(f.name) && f.strength >= 30) || DOMINANT.has(p.persona.paraphilia ?? "");
}

/** A devoted woman with a dominant streak: devotion isn't softness. How far it reaches the owner is
 *  engine/nature's call (strength against ease, trust, fear and room), the same as on HER NATURE,
 *  so the bed lines never tell her to wait to be handed control when her nature says she takes it. */
function devotedDom(s: SaveState, p: Person): string {
  const reach = reachOf(s, p, dominantStrength(p));
  if (reach === "takes") return "She's devoted to the owner, and with her that doesn't mean gentle, because she takes charge of him without waiting to be handed it, giving him orders and holding him down and using him and hurting him the way her nature wants, so that how much she loves him shows in how hard she goes, though she does stop if he really means to stop her.";
  if (reach === "slips") return "She obeys the owner and she wants control, both at once, so now and then she grabs it before she thinks and pins him or gives an order or gets rough, and the moment she catches herself she backs off, knowing she's overstepped, unless he lets her carry on, and on the occasions when he actually hands her control she uses it hard.";
  return "";
}

/** How a dominant streak sits with how she takes orders. */
function withOrders(stance: Stance, devoted = ""): string {
  if ((stance === "eager" || stance === "obedient") && devoted) return devoted;
  if (stance === "eager" || stance === "obedient") return "She obeys the owner and she wants control, both at once, so she asks him for it and drops hints and pushes a little, but she only actually takes charge when he hands it to her, and until he does she keeps her orders to herself, and if she's told to lie still and take it she does, and it comes out as frustration rather than pleasure.";
  if (stance === "reluctant" || stance === "resists" || stance === "fights") return "With an owner she doesn't want, it comes out as a fight, so she shoves back and goes for the top and scratches and bites, and the struggle does more for her than she'd ever admit to anyone.";
  if (stance === "terrified") return "Fear holds it down when she's with the owner, so it comes out instead on anyone she finds who's weaker than her.";
  if (stance === "free") return "She isn't bound to obey him, and in bed she takes charge as far as he lets her.";
  return "";
}

/** Who a need to use or hurt someone can land on, under the house rules. */
function targets(s: SaveState, p: Person): string {
  const others = Object.values(s.people).filter((x) => x.id !== p.id && x.age >= 18 && (x.status === "owned" || x.status === "indentured"));
  if (!others.length) return reachOf(s, p, dominantStrength(p)) === "takes"
    ? "There's no other slave in the house, so it all lands on the owner, and she doesn't wait to be handed control to put it there."
    : "There's no other slave in the house, so it has nowhere to go but the owner, and she's rough with him when he hands her control, while the rest of the time it shows as a restlessness she can't quite get rid of.";
  if (forcedAllowed(s)) return "The house rules let her take the other slaves whether they want it or not, and she does.";
  if (slaveSex(s)) return "The house rules let her have the other slaves only if they agree, and what she needs goes well past anything they're ever going to agree to.";
  return "The house rules forbid her from touching the other slaves, and it eats at her, so she watches them, and the need comes out on the owner whenever he lets it.";
}

/** Kinks that live in the rest of the day too, not only in bed: being paid, being served, using
 *  someone as furniture. Their line says so, or a model keeps them for the bedroom. */
const EVERYDAY = new Set(["findom", "goddess", "furniture", "keyholder", "cuckoldress", "petplay", "sph", "boots", "disciplinarian", "sissy", "mommydom", "footworship"]);

/** What she wants and hates in bed, known or not, and who she is when sex happens. */
export function desireLines(p: Person, s?: SaveState, subject = "", step = s?.turn ?? 0): string[] {
  const out: string[] = [];
  if (s && onHold(s,p)) return [];
  const hide = "The owner doesn't know this yet, so show it in what she does and how she reacts, and leave it to the owner to put a name to it once they've worked it out.";
  const fets = p.persona.fetishes.filter((f) => f.name !== "none" && f.strength >= 10 && FETISH_BY_ID[f.name]);
  for (const f of fets) {
    const d = FETISH_BY_ID[f.name];
    const shows = f.strength >= 30 && FETISH_SHOWS[f.name] ? ` ${EVERYDAY.has(f.name) ? "Day to day as much as in bed" : "In bed"}, ${FETISH_SHOWS[f.name]}.` : ` ${d.note}`;
    out.push(`HER FETISH: ${d.name}, and she ${fetishBand(f.strength)} it.${shows}${f.known ? "" : ` ${hide}`}`);
  }
  const blend = preferenceLine(p, step, subject);
  if (blend) out.push(blend);
  const para = p.persona.paraphilia;
  if (para) out.push(`HER PARAPHILIA: ${para}. It isn't a preference any more but a need, because ${PARAPHILIA_SHOWS[para] ?? "she's restless and miserable without it, and she lights up when she gets it"}.`);
  const q = p.persona.quirk ? QUIRK_BY_ID[p.persona.quirk.id] : undefined;
  if (q) out.push(`HER SEXUAL QUIRK: ${q.id}. ${q.note}${p.persona.quirk!.known ? "" : ` ${hide}`}`);
  const fl = p.persona.flaw ? FLAW_BY_ID[p.persona.flaw.id] : undefined;
  if (fl) out.push(`HER SEXUAL FLAW: ${fl.id}. ${fl.note}${(p.persona.flaw!.worn ?? 0) > 60 ? " It's wearing down, though, and she minds it rather less than she used to." : ""}${p.persona.flaw!.known ? "" : ` ${hide}`}`);
  const strong = fets.some((f) => f.strength >= 30) || !!para;
  if (strong && p.psyche.state !== "broken") {
    const parts = ["IN BED. This is a fact. Her desires can win over the quieter reading of her personality, but keep her own vocabulary, rhythm and limits. A preference shapes a reaction without changing who does what, physical ability, or history."];
    if (s && dominantInBed(p)) {
      const how = withOrders(obeys(s, p).stance, devotedDom(s, p));
      if (how) parts.push(how);
      if (ABUSIVE.has(para ?? "")) parts.push(targets(s, p));
    }
    out.push(parts.join(" "));
  }
  return out;
}

/** Who she is in bed, in a line, for the prompts that write her personality (engine/forge,
 *  engine/growth): what they wrote without it is how a dom ended up meek. */
export function inBed(p: Person): string {
  const parts = p.persona.fetishes.filter((f) => f.name !== "none" && f.strength >= 30)
    .map((f) => `She's into ${f.name} (${f.strength >= 100 ? "past a preference" : f.strength >= 60 ? "strongly" : "for real"})${FETISH_SHOWS[f.name] ? `, and in bed ${FETISH_SHOWS[f.name]}` : ""}.`);
  if (p.persona.paraphilia) parts.push(`She has a paraphilia, ${p.persona.paraphilia}, which means ${PARAPHILIA_SHOWS[p.persona.paraphilia] ?? "it's a need rather than a preference"}.`);
  if (p.persona.quirk) parts.push(`Her sexual quirk is that she's a ${p.persona.quirk.id}.`);
  if (p.persona.flaw) parts.push(`Her sexual flaw is that she ${p.persona.flaw.id}.`);
  if (parts.length && p.persona.fetishes.filter((f) => f.name !== "none" && f.strength >= 30).length > 1)
    parts.push("Let her interests influence each other in the same choice when they fit. Avoid reducing her to one trait.");
  return parts.join(" ");
}

/** For an act: what her fetish and paraphilia make of it, beyond liking or not. */
export function actDesireLine(s: SaveState, p: Person, actId: string): string {
  const act = ACT_BY_ID[actId];
  if (!act || p.psyche.state === "broken" || !dominantInBed(p)) return "";
  const hers = act.tags.some((t) => ["domination", "using another", "pain on another", "punishing another", "femdom"].includes(t));
  const abusive = ABUSIVE.has(p.persona.paraphilia ?? "");
  if (hers) return `SHE'S IN CHARGE HERE, and this is a fact, and it's what she was made for, so she takes control for real, setting the pace and holding you down and telling you what to do and how, and it gets her wetter than anything anyone could do to her.${abusive ? " She's rough with it, and she pushes past what you asked if you let her, and she loves the moment it stops being comfortable for you." : ""}`;
  // Served, not used: a pedicure or her feet worshipped is you doing something for her, and a dom
  // enjoys it; it isn't her cue to start giving orders.
  const served = act.receives || act.group === "tenderness" || act.group === "hers" || act.tags.includes("worship");
  if (served) return "SHE LIKES BEING SERVED, and this is a fact. You doing this for her suits her very well, and it shows in how she settles into it and enjoys it, rather than in her starting to give you orders.";
  const stance = obeys(s, p).stance;
  if (stance === "terrified") return "SHE'D RATHER BE ON TOP, and this is a fact. Being used isn't what she wants, but she's far too afraid of you to let any of that show, so it simply leaves her cold while she lies there and takes it.";
  const devoted = (stance === "eager" || stance === "obedient") ? devotedDom(s, p) : "";
  if (devoted) return `SHE'D RATHER BE ON TOP, and this is a fact. ${devoted}`;
  if (stance === "eager" || stance === "obedient") return "SHE'D RATHER BE ON TOP, and this is a fact. Being used isn't what she wants, so she may ask to be on top or push back a little, but if you don't let her she does what you want anyway, and it shows as frustration rather than pleasure, and the orders she'd like to give stay behind her teeth.";
  return "SHE'D RATHER BE ON TOP, and this is a fact, so she fights for control quite as much as she fights against you, shoving back and going for the top and biting and scratching.";
}

/** How good she is at the act in front of her, for the narrator. */
export function actSkillLine(p: Person, actId: string): string {
  const act = ACT_BY_ID[actId];
  if (!act) return "";
  const key = act.tags.includes("oral") || act.tags.includes("throat") ? "oral" : act.tags.includes("anal") ? "anal" : act.tags.includes("vaginal") ? "vaginal" : act.tags.includes("penetrative") ? "penetrative" : act.group === "display" ? "entertainment" : "";
  if (!key) return "";
  const n = (p.skills as unknown as Record<string, number>)[key] ?? 0;
  return `HOW GOOD SHE IS AT IT, which is a fact: ${SKILL_SHOWS[key][SKILL_WORD(n)]}.`;
}

/** What her work is made of, for what it feeds and what it clashes with. */
function jobTags(s: SaveState, p: Person): Set<string> {
  const a = p.assignment ?? "", f = p.facility ?? "";
  const t = new Set<string>();
  const add = (...xs: string[]) => xs.forEach((x) => t.add(x));
  if (/whore/.test(a) || f === "brothel") add("sex", "clients", "oral", "vaginal", "anal");
  if (/public servant/.test(a)) add("sex", "public", "clients", "oral", "vaginal");
  if (f === "arcade" || /arcade/.test(a)) add("sex", "restraint", "degradation", "oral", "anal", "public");
  if (f === "club" || /idol/.test(a)) add("show", "public", "tease");
  if (f === "dairy" || /milk/.test(a)) add("milking", "boobs");
  if (/please you|fucktoy/.test(a) || f === "master_suite") add("sex", "owner", "oral", "vaginal", "anal", "submission");
  if (f === "cellblock" || /cellblock|confined/.test(a)) add("restraint", "pain", "submission");
  if (f === "pit") add("fight", "pain", "public");
  if (/Head Girl|guard|agent|recruit/.test(a) || Object.values(s.arcology.facilities).some((x) => x.manager === p.id)) add("power");
  if (["clinic", "spa", "nursery"].includes(f)) add("care");
  if (p.womb.fetuses.length) add("pregnant");
  return t;
}

const FEEDS: Record<string, string[]> = {
  humiliation: ["public", "degradation"], submissive: ["submission", "restraint"], cumslut: ["oral", "clients"], buttslut: ["anal"],
  boobs: ["boobs", "milking"], pregnancy: ["pregnant"], dom: ["power"], sadist: ["power"], masochist: ["pain", "restraint"],
  exhibitionism: ["public", "show"], gangbang: ["clients", "public"], freeuse: ["clients", "sex"], degradation: ["degradation"],
  bondage: ["restraint"], spanking: ["pain"], lactation: ["milking"], denial: ["tease"], chastity: ["restraint"], voyeur: ["show", "public"],
  disciplinarian: ["power"], rigger: ["power"], goddess: ["power", "show"], praise: ["owner"], mommydom: ["care"], petplay: ["submission"],
  ravishment: ["restraint", "fight"], breathplay: ["restraint"], cuckoldress: ["clients"], findom: ["clients"], tickling: ["tease"],
};

const QUIRK_JOB: Record<string, string[]> = {
  tease: ["show", "tease"], romantic: ["owner"], caring: ["care", "owner"], "gagfuck queen": ["oral", "clients"], "painal queen": ["anal", "restraint"],
  "strugglefuck queen": ["restraint"], perverted: ["clients", "public"], unflinching: ["degradation", "restraint"], "size queen": ["clients"],
};
const FLAW_JOB: Record<string, string[]> = {
  "hates oral": ["oral", "clients"], "hates anal": ["anal"], "hates penetration": ["vaginal", "anal", "clients"], repressed: ["sex", "public"],
  idealistic: ["clients", "public"], shamefast: ["public", "show"], apathetic: ["sex", "show"], crude: ["show", "clients"], judgemental: ["clients"],
};

/** What her quirk and flaw do to what her work earns. */
export function jobFit(s: SaveState, p: Person): { mult: number; why: string[] } {
  const t = jobTags(s, p);
  const why: string[] = [];
  let mult = 1;
  const q = p.persona.quirk?.id;
  if (q && (QUIRK_JOB[q] ?? []).some((x) => t.has(x))) { mult *= 1.15; why.push(`her ${q} suits the work`); }
  const f = p.persona.flaw?.id;
  if (f && (FLAW_JOB[f] ?? []).some((x) => t.has(x))) { const worn = clamp((p.persona.flaw?.worn ?? 0) / 120, 0, 0.75); mult *= 1 - 0.2 * (1 - worn); why.push(`her ${f} gets in the way`); }
  return { mult, why };
}

/** Mark that something she did fed a fetish of hers (engine/intimacy). */
export function fed(p: Person, week: number, id: string): void {
  p.counters[`fed:${id}`] = week;
  p.counters.fed = week;
}

/** Weekly: her fetish and paraphilia, fed by her work and what you did with her, or not. Returns a
 *  line for the report when it matters. */
export function weeklyDesires(s: SaveState, p: Person): string | null {
  if (p.psyche.state === "broken") return null;
  const t = jobTags(s, p);
  const week = s.arcology.week;
  // Older saves only have an aggregate week. Only a single taste is unambiguous.
  const legacy = p.persona.fetishes.filter((f) => f.name !== "none").length === 1
    && !Object.keys(p.counters).some((k) => k.startsWith("fed:"));
  let line: string | null = null;
  for (const f of p.persona.fetishes) {
    if (f.name === "none" || f.strength < 30) continue;
    const def = FETISH_BY_ID[f.name];
    const last = p.counters[`fed:${f.name}`] ?? (legacy ? p.counters.fed : undefined);
    const byYou = (last ?? -99) >= week - 1;
    const isFed = byYou || (FEEDS[f.name] ?? []).some((x) => t.has(x));
    const para = !!def?.becomes && p.persona.paraphilia === def.becomes;
    if (isFed) {
      shove(p.psyche, para ? 0.5 : 0.2);
      p.psyche.arousal = clamp(p.psyche.arousal - 10, 0, 100);
      f.strength = Math.min(120, f.strength + 1);
      if (para) { p.bond.bond = clamp(p.bond.bond + 2, -100, 100); line = `${p.name}'s ${p.persona.paraphilia} is fed${byYou ? " by what you do with her" : " by her work"}, and she's never been happier.`; }
    } else if (para) {
      shove(p.psyche, -0.6);
      p.bond.resentment = clamp(p.bond.resentment + 2, 0, 100);
      p.psyche.arousal = clamp(p.psyche.arousal + 15, 0, 100);
      line = `${p.name}'s ${p.persona.paraphilia} goes unfed this week, and she's restless and miserable for it.`;
    } else if (f.strength >= 60) p.psyche.arousal = clamp(p.psyche.arousal + 8, 0, 100);
  }
  return line;
}
