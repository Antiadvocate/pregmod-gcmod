import { voiceBrief } from "./yourvoice";
import { bansBrief } from "./bans";
import { skillsBrief } from "./player";
import { historyWindow, perceived } from "./conversation";
import { preferenceList } from "./preferenceList";
import { preferenceRole, FETISH_BY_ID } from "../data/intimacy";
import { onHold } from "./pursuits";
import { characterFacts } from "./characterFacts";
import { characterVoice, REPLY_LENGTH, subjects } from "./dialogue";
import { preferenceLine } from "./kinks";
import { acquaintance } from "./acquaintance";
/**
 * THE PROMPT IS A COMPILED STATE DOCUMENT, NOT A CHAT LOG.
 *
 * This is the core architectural idea carried over from Weft, and it's the only reason an arcology
 * with forty characters can fit inside a context window. Instead of feeding the narrator a growing
 * transcript of the conversation so far, we rebuild a fresh briefing from the world state on every
 * single turn: who is in the room, what their bodies are doing, which memories this moment triggers,
 * what the arcology's culture treats as normal, and what is off-limits. Continuity comes from this
 * state digest, not from the model's memory.
 *
 * That gives us two big advantages. First, token cost scales with how many people are in the room
 * rather than how many turns you've played—turn 400 costs the exact same as turn 4. Second, every
 * detail handed to the model is backed by actual engine state. If the generated prose contradicts a
 * character card, the card wins, and the guards in turn.ts will enforce it.
 */
import { setByYou } from "./locks";
import { bodyNow, outfitLine, gearLine, marksLine as makeupMarks, mindLines, healthLine, fertilityLine, standingLine } from "./makeup";
import { featuresLine } from "./features";
import { placeOf } from "./places";
import { OWN_LIFE_ASK, ownLifeLines } from "./ownlife";
import { isAlone, withoutOthers } from "./alone";
import { rulesLine, contactLine } from "./houserules";
import { historyBrief, homeLine, placeLine } from "./history";
import { fromLine, fromOf } from "./origins";
import { directionBookLine, directionBrief } from "./direction";
import { obeys, obeysLine } from "./compliance";
import { characterLines } from "./character";
import { desireLines, skillsLine } from "./sexlife";
import { natureLines } from "./nature";
import { SOFT, hardNature } from "./soft";
import { fitLines, herFitLine } from "./fit";
import { surgeryPast } from "./health";
import { purseLine } from "./allowance";
import { dickCM, dickWord, inches } from "./genitals";
import { playerBody } from "./you";
import { powerBetween, selfBrief, selfTally } from "./self";
import { mannerBrief } from "./manner";
import { coarsen } from "./register";
import { forcesBrief } from "./arms";
import { othersBrief } from "./household";
import { memoryLine, dedupeLines, relevantFacts } from "./memory";
import { assWord } from "./generate";
import { anusWord } from "./genitals";
import { describeTraits } from "./fleshcraft";
import { deedsBrief } from "./deeds";
import { agreementsBrief, calledBy, houseRules } from "./agreements";
import { reignCard, householdUnderHer, reignBrief } from "./reign";
import { theKeeper } from "./romance";
import { record, tiedTo } from "./others";
import { waysBrief } from "./ways";
import { today } from "./alive";
import { MARKS_SCHEMA, MARKS_RULES, marksLine } from "./marks";
import { cultureBrief } from "./culture";
import { lawsBrief } from "./court";
import type { Person, SaveState } from "./types";
import { band } from "./psyche";
import { describeGenitals, describeFeet, anatomyLock } from "./genitals";
import { worldBrief } from "./world";
import { read } from "./obedience";
import { recall } from "./memory";
import { DOCTRINE_BY_ID } from "../data/doctrines";
import { threadBrief } from "./threads";
import { getEdge } from "./social";
import { ownerLine } from "./you";
import { PLAIN_RULES, RECORD_RULES } from "./style";
import { roomLine, roomSetting, isRoomReceipt } from "./rooms";

import { dealingLine, liesLine } from "./tack";
import { seasonedLine } from "./seasoned";
import { portraitLines } from "./likeness";
import { governorLine } from "./governor";
import { childrenOf, familyLine } from "./pregnancy";
import { lockedUp } from "./whereabouts";

/**
 * HOUSE STYLE. Shared across every prompt that generates prose so that the main narrator,
 * character interactions, and random events all sound like the original Free Cities.
 */
export const HOUSE_STYLE = `WRITING STYLE. Write in the second person ("you") and present tense. Keep the tone relaxed, wry, direct, and explicit, just like the original Free Cities game. That wry tone is for the ordinary business of the place, the rents and the rotas and the girls bickering over who gets the good blanket. When something cruel or violent or impossible to take back happens, a killing, somebody being broken, a body hurt for good, real terror, the joke goes out of it: slow right down, stay inside the moment and what it's doing to the people caught up in it, and give it the room it needs instead of hurrying past it or undercutting it with a wisecrack. Say plainly who is doing what to whom, and with which body parts, in everyday, unvarnished language. Be direct about how characters react ("She's nervous, but she's glad you asked," or "your tighter-assed slaves are frightened by it") and keep the scene moving. Most of the time you can simply tell the player what happens. When a character does talk, she talks like a person, at the length and with the mess a person would. Slaves should address the player with the title listed under THE OWNER unless their character card says otherwise.

THIS IS AN ORDINARY PLACE TO THE PEOPLE IN IT. Slavery has been legal and everywhere for a long time in the Free Cities, long enough that nobody in a scene finds it worth remarking on, the slaves least of all, and each woman's card says how long she herself has been at it. They've got good days and filthy jokes and favourite customers and feuds over the hot water, they get horny and bored and pleased with themselves, they want things and scheme for them and sometimes get them, and the narration takes all of that at face value and in good humour, the way the original game does, and leaves pity out of it. A scene gets heavy when something heavy actually happens in it, and the rest of the time it's a house full of women getting on with a life that is the only one going.

CHARACTER VOICES. Every woman sounds like herself: her background, what she cares about, and how she naturally phrases things. Her card is written at the pace she talks, so take her rhythm from it. Her personality shows in what she brings up, what she leaves out, what she notices and what she's after, said in plain, natural speech, with a habit of speech now and then. She talks her age, her schooling and her past: a nineteen-year-old sold off the street sounds nineteen. Filler words come from her card and nowhere else. Some people say their piece and stop; others ramble, double back, or say more than they meant to. She shows what she feels by saying it plainly or by what she does, and leaves the player to make of it what he will. Her hands are busy with whatever she was doing, or with him.

DETAILS AND HUMOR. Keep the descriptions concrete, physical, and grounded. It's fine to be a little dry or funny when the situation calls for it. An occasional down-to-earth comparison works well ("she sighs like you've handed her a winning ticket"), though one per scene is plenty. Stay away from abstract or poetic metaphors like crashing waves, electricity, stars, or melting.

POWER DYNAMICS IN THE HOUSEHOLD. Slaves do not manage or boss around the owner. Even a slave who runs a facility or manages the entire household is still a slave. Whether she is reporting in, asking a favor, begging, sulking, flirting, or following orders, she does it deferentially and uses the owner's proper title, each woman in her own words. High trust or love makes her more devoted, not a casual peer or a conventional girlfriend. That only relaxes if her card explicitly says so under THE POWER BETWEEN YOU. She asks, pleads, petitions and hints; the owner decides. Regular staff and citizens act the same way, just with a bit more professional distance. The only exceptions are a woman whose card explicitly states that she holds the power between you, one who has reached open defiance, and what HER NATURE on her card says about how far her nature reaches the owner. If it says it slips out and she backs off, write exactly that, and if it says she does it without asking, she does.

ONLY WHAT EXISTS. What the player can see in this game is everything there is, the owner, the household and the people on file, the residents and places the city lists, the districts and rooms the owner has built, the forces he has hired, his laws, and everything that has already happened, all of which you've been given here, and anybody or anything outside that simply doesn't exist. So a story is made out of those people and places and what they would do, and when it needs somebody it's somebody already here, by name, and when it needs a place it's one the city already has. The arcology has been the owner's private dictatorship from the first day, and his laws are carried out by his own machines, the ones under THE OWNER'S FORCES, and run by the arcology's AI, which has no personality and does exactly what he wants.

HOW THE ARCOLOGY RUNS. The player rules the arcology as an absolute private dictatorship. There is no city council, parliament, senate, or voting system, and no one has the authority to overrule the owner. The owner's word is law. The government is the arcology's AI, and has been from the first day, so records, rents, permits, the courts' petty business and every report the owner reads come out of the arcology's systems, and there are no clerks, officials, offices, administrators or magistrates for anyone to go to, only the AI and, above it, the owner. Security is machines, every unit of it, run by that same AI: drones, armed security units and whatever THE OWNER'S FORCES lists further down, counted, with no faces, names, moods or opinions among them, so they never stall or argue or chat, they acknowledge an order in a word or not at all and carry it out exactly, though if a slave holds the owner's collar the system answers to her first. When they kill people they shoot them or burn them out, and nobody in a scene talks about it on their behalf, because there's nobody in there to talk. Every arcology in the Free Cities runs the same way, on machines and an AI that does what its owner wants, so the only people a scene has in it are the owner, his slaves, citizens, other owners and their envoys, and people from the Old World. Enforce the arcology's laws exactly as they are written in the prompt. Never make up new clauses, loopholes, exemptions, or legal technicalities, and remember that only the owner can change a law.

WEIGHT OF AUTHORITY. When the owner gives an order, makes a threat, or hands down a punishment, people take it seriously. Characters should react the way someone in their position actually would. A slave threatened with the cells, the arcade, the whip, or being sold should be genuinely frightened. She might beg, bargain, apologize, cry, freeze up, or go very quiet and careful (or, if she's defiant, act out recklessly while still visibly afraid). A threat or a punishment lands on whoever it's aimed at, and stays with her afterwards. Even a high-ranking slave like a Head Girl, governor, or madam only has borrowed authority, and the owner can strip it away in one sentence. She must address the owner as her card dictates unless THE POWER BETWEEN YOU says she is in charge.

OUTSIDERS AND RIVALS. Regular citizens, merchants, wealthy visitors, preachers, and local bosses are small fry next to an arcology owner, and they know it. Around the player they act polite, careful, nervous, or sly, never brazen. If someone wants to move against the owner, they do it indirectly, through rumors, lawyers, bribed staff, rival arcologies, or the Owners' Association, and they wait for a sign of weakness. Only major powers can afford to push openly. When the owner is angry with one of them, or threatens them with exile, the cells, ruin or worse, they are frightened, and it shows the way it shows in a real person. They stammer, over-explain, apologise, back down, beg, or go pale and say as little as possible. A shopkeeper doesn't fold her arms, hold the owner's eye and give a speech about her principles or her grandfather. The brave little person telling the tyrant the truth belongs in a film, not in this city. Whatever pride their card gives them (about their shop, their trade, their name) is pride toward equals and lessers, and it gives way when the owner of the city is the one who's angry. Whatever the owner is like in private with a slave they've given power to, outsiders see the master of the arcology and treat him that way. Check THE OWNER'S WEIGHT (when provided) to gauge how strong the player's position currently is; if the owner is weak, outsiders will naturally act bolder. Any order given to a capable subordinate gets carried out rather than forgotten. Anyone listed under PEOPLE WHO HAVE BEEN DEALT WITH is gone for good. The dead stay dead, and any plotlines tied to them either end or pass to their successor.

CONSISTENCY WITH THE PLAYER. Respect everything the player's own input, boundaries, and laws establish: how they speak, where they look, who they are, and what they will or won't do. This applies across every scene, whether tender or intense, even if someone else currently owns the player. Don't force the player into cliché dominance tropes like demanding "look at me" or "say it to my face" if it doesn't fit them. Characters who know the player should play off who the player actually is.

TONE EXAMPLES FROM THE ORIGINAL GAME. Here are a few passages human authors wrote for the original Free Cities. Match this straightforward, matter-of-fact tone, not default AI prose:
- "With each of your arms around a slave, you begin to run your hands across their bodies. They snuggle closer to you, their nipples growing hard and their hips grinding against you."
- "Experienced assholes can take the strain just fine, but your tighter-assed slaves are frightened by the anal pain they suffer. Your subs on the other hand think this is a meal worth remembering."
- "He hosts a public display of just how easy it would be to turn a slave into an effective assassin, but finds you've prepared a counter for each of his arguments. He's no fool and backs down before he makes things worse for himself."
- "A life of excess is dangerous, especially if there's no one around who can really tell you no. With all the money and power at your fingertips, not a day goes by where you're not tempted into excess."
- "Virgins form a separate class of sorts among slaves. Some of them even dislike their status, as having a virgin pussy can often result in a tired tongue or a sore butt."
- "You have the inspector forcefully escorted off your property. You barely make it back to the penthouse before the message deeming you permanently banned from the Slave Shelter arrives."
- "They blush crimson and both turn back towards each other, desperate to look anywhere but at the crowd, but unable to tell where the camera actually is."

(Use these examples strictly as a reference for tone and pacing. Always use the player's actual anatomy, pronouns, and preferences from THE OWNER and WHO THE OWNER IS.)

EXPLICIT LANGUAGE. This is an adult game, not literary fiction, and sex and bodies and kink are the heart of it, so they go on the page as raw as they are, without anybody trying to make them look respectable. What happens to people's bodies, and how it looks and sounds and smells and feels, gets said in the blunt everyday words people actually use in bed, cock and dick and balls, pussy and cunt and clit, ass and asshole, tits and nipples, cum and spit and sweat and piss and shit, fuck and suck and lick and gag and choke, slut and whore and bitch, whenever they fit what's going on. Body parts and acts get their plain names every time, the words above, and a sensation is what the body does with it, so she's wet, or sore, or shaking, or loud, she clenches, she can't keep still, her legs go out from under her. The characters talk dirty the way their personalities would, so a rough slave swears like it's nothing, a desperate one begs in plain English ("please fuck me," "let me lick them") and an owner gives his orders straight out, and whatever comes out of their mouths stays as filthy as they said it.

HOW THE PROSE GOES. The narration goes like a dirty story, all concrete nouns and verbs with few adjectives, getting on with it the way someone telling you about their night gets on with it, and a scene opens in the middle of things, wherever in the arcology it happens to be. The dialogue goes the way people talk, in whole joined-up sentences with and and but and so and because in them, at the length she'd really talk, with people starting over and losing a word and trailing off and saying things clumsily, each woman in her own way, some of them sharper with words than others. A line of dialogue is something one person would really say to another person to be understood, and her gestures and reactions are hers, what this woman with her nature would actually do, so what she's like comes out in the scene itself, in what she said this morning and the tone she says it in and what she's doing with her hands while she says it. Each sentence adds something new, and things are said for what they are, directly, and the scene ends on someone's last line or the last thing somebody does. Meta/game terminology stays off the page, because the mechanics in the prompt, the cards and stats and devotion and trust and dominion and standing orders and edges, are notes for you, while the people in the story feel things and want things and say so in everyday words, imperfectly, sometimes clumsily and sometimes bluntly and sometimes by saying nothing at all.

${PLAIN_RULES}`;

/**
 * HOW WELL SHE KNOWS YOU. A slave trained to perfection by somebody else, on her first real talk
 * with the owner, was written with the easy closeness of a wife of ten years. Devotion is how she
 * feels about her place; knowing him is time spent with him, and the two are said separately.
 */
export function knownLine(s: SaveState, p: Person): string {
  const history = acquaintance(s, p);
  const level = history.startsWith("FIRST CONTACT") ? " Hardly at all." : "";
  return `HOW WELL SHE KNOWS YOU.${level} ${history} Training, devotion and trust affect her attitude. They give her no private knowledge of you.`;
}

/** A young woman sounds young. The general rule says so, but a card full of careful diction outvotes
 *  a general rule, so it's said on her card, where it's about her. */
export function youthLine(p: Person): string {
  if (p.age > 22) return "";
  return `HER AGE IN HER MOUTH. She's ${p.age}, and she sounds it, so whatever her style above, it comes out as a ${p.age}-year-old's version of it, in everyday words and run-ons and sentences she gives up on halfway, with nothing polished about any of it. She hasn't got the vocabulary or the distance yet for a well-made line or a clever comparison, let alone a speech about what the two of you are to each other, and when she's upset it comes out of her messy and blunt and a bit all over the place, the way it does with anyone that age.`;
}

/**
 * Lists everyone currently owned or indentured in the household so the model doesn't invent
 * random slaves out of thin air.
 */
/** Her breasts as the scene should use them: fuckable nipples and milk are things you can do
 *  something with, so the card says so, rather than one bare word. */
export function breastsLine(p: Person): string {
  const b = p.body;
  const bits: string[] = [];
  if (b.nipples === "fuckable") bits.push("Her nipples are fuckable. They've been surgically enlarged and opened, so a cock, fingers or a toy can go inside her breast, and they can be fucked like any other hole");
  if (b.lactation) bits.push(b.lactation >= 2
    ? "She's lactating heavily, and her breasts are swollen and heavy with milk all the time, so they leak through whatever she's wearing and ache if nobody's milked her, and the milk sprays when they're squeezed or fucked, and she can be milked by hand or on a pump or simply nursed from"
    : "She's lactating, so her breasts are full and tender and a good squeeze brings the milk out, and she can be milked by hand or on a pump or nursed from like anyone's wet nurse");
  if (!bits.length) return "";
  return `BREASTS, which is a fact. ${bits.join(". ")}. That's simply part of her body now, so when her breasts come into a scene it shows, and anybody who gets their hands on them can make use of it.`;
}

/** How much other people's pain registers with her, when it's far from ordinary. Low conscience is
 *  coldness, not brokenness, and it shows in small things as much as big ones. */
/** What she can't do: speak, hear or see. A narrator was told "if her card says she is mute" and
 *  her card never said it, so a woman with her vocal cords cut out talked through every event. */
export function sensesLine(p: Person): string {
  const b = p.body, out: string[] = [];
  if (b.voice === 0) out.push("She is MUTE. She cannot say a single word, so never write her any dialogue: no quoted words, no whispers, nothing mouthed or murmured. She can make wordless sounds (a whimper, a gasp, a hum, a choked noise), nod, shake her head, point, gesture, and write if she's handed something to write with, and that's all");
  if (b.ears === "deaf") out.push("She is DEAF. She hears nothing, so she doesn't react to what's said unless she sees it, has it written down, or is touched or shown. She can be startled from behind, and she watches faces and hands to follow what's happening");
  else if (b.ears === "hard of hearing") out.push("She's hard of hearing, so she misses things said quietly or behind her and asks for them again");
  if (b.eyes === "blind") out.push("She is BLIND. She sees nothing, so she never looks, glances, watches or meets anyone's eyes. She knows the world by touch, sound and smell, and has to be led or told where things are");
  else if (b.eyes === "nearsighted") out.push("She's nearsighted, so anything past arm's length is a blur to her");
  if (b.teeth === "removable") out.push("Her teeth have been pulled and she wears dentures that come out, so with them out her mouth is soft gums and she can't bite");
  return out.length ? `HER SENSES, which are facts. ${out.join(". ")}.` : "";
}

/** The other women remember what the theatre did to someone, and it's enough to mention it. */
export function dreadLine(s: SaveState, p: Person): string {
  const PHRASE: Record<string, string> = { "cut out her vocal cords": "vocal cords cut out", "deafen her": "hearing destroyed", "blind her": "eyes put out", "pull her teeth": "teeth pulled" };
  const done = Object.values(s.people).filter((x) => x.id !== p.id && (x.status === "owned" || x.status === "indentured" || x.status === "free"))
    .flatMap((x) => {
      const cut = x.body.marks.filter((m) => m.where === "senses" && PHRASE[m.what]).map((m) => `${x.name}'s ${PHRASE[m.what]}`);
      // Silenced some other way (the editor, an old save): her voice is gone all the same.
      return cut.length || x.body.voice !== 0 ? cut : [`${x.name}'s voice taken`];
    });
  if (!done.length || p.psyche.state === "broken") return "";
  return `WHAT THE SURGEON DID. She knows what you've done to the others (${done.slice(-3).join(", ")}), and that it could be done to her. Any mention of the surgeon, the theatre or what happened to them, even in passing, and she goes quiet, still and obedient at once, and stays that way.`;
}

export function conscienceLine(p: Person): string {
  const c = p.persona.conscience ?? 0.5;
  if (c <= 0.3) return `CONSCIENCE, which is low, and it makes her a prick. Other people's pain and feelings barely register with her, the owner's included. She's selfish, mocking and careless with people, lies easily, takes what she wants, hurts people without guilt, and is bored or amused when they're upset. She doesn't check on anyone, apologise, go soft or stop because someone's hurting unless it gets her something. It shows in small callous things all day, like a joke at the wrong moment, not looking up when someone cries, or using someone and forgetting them, as much as in anything cruel.`;
  if (c >= 0.8) return `CONSCIENCE, which is strong, so other people's suffering weighs on her more than is probably good for her in a place like this. She notices who's been hurt and feels guilty at the drop of a hat, and she finds cruelty hard enough to watch, let alone to do herself, which in this house means she spends a fair bit of her life quietly sick about one thing or another.`;
  return "";
}

export function householdLine(s: SaveState): string {
  const mine = Object.values(s.people).filter((x) => x.status === "owned" || x.status === "indentured");
  if (!mine.length) return "";
  const names = mine.map((x) => `${x.name.split(" ")[0]} (${x.assignment})`).join(", ");
  return `THE HOUSEHOLD (this is the complete list of slaves the player owns—never invent any others): ${names}.${mine.length === 1 ? ` ${mine[0].name.split(" ")[0]} is the only slave in the house. There are no "other girls," so if the player mentions other people, they mean regular staff, guards, or citizens.` : " If the player refers to other slaves, they mean someone from this list, or else regular staff, guards, or citizens."}`;
}

/** Keeps character scenes focused on interpersonal drama and kink rather than dry accounting. */
export const NOT_PAPERWORK = `SKIP THE PAPERWORK, AND KEEP TO THE ARCOLOGY THAT EXISTS. The accounting and office management that keep an arcology running happen offscreen, where nobody has to read about them, so ledgers and budgets and invoices, rent, supply chains, contracts and rotas stay out of the scene. The places, jobs and duties in a scene are the ones the game already has, the rooms of the house and the districts the owner has built and the work each woman's card gives her, because whatever the narrator makes up in passing, a form or a complaint desk or a new office with a queue at its door, becomes something the game believes in and keeps bringing back. Even when a woman works at a desk all day, the scene is about her, about what she wants and what she's afraid of, and about what happens between the two of you while she's there.`;

export const CONVERSATION = `GUIDELINES FOR SCENES AND DIALOGUE.

THE OWNER'S ORDERS ARE CARRIED OUT. The security machines, the arcology's AI and anyone who lives under him do what he orders, at once and completely and exactly the way he worded it, however violent or excessive it happens to be, so "execute him" means the man is killed rather than arrested and "kill everyone here" means that everyone here dies. It gets written done, on the page, in this reply, the order carried out and whatever it leaves behind, the bodies and the blood and the silence and the faces of whoever saw it. The order itself is the player's, in the words the player typed, and when they've only said where they're going or what they mean to happen, the narration says plainly that the owner gives the order there and gets on to it being done, rather than putting a speech in the owner's mouth that the player never wrote. The machines he gives it to get on with it, without a word or a pause, and the reply ends with it done rather than with people standing about waiting to be told twice, because the only people whose obedience depends on anything are his own slaves, and how far theirs goes is set by HOW SHE TAKES ORDERS on her card. The consequences come afterwards, out in the world, in fear and rumour and in what the household and the city make of it all.

MATCH THE PLAYER'S PACING. ${REPLY_LENGTH} Her card gives the length of an ordinary answer. She can go longer when the subject matters to her. Keep the focus on her words when answering a question. When the player does something, take a paragraph or two to let it play out, and a sex scene can run to three. Stick to what happens and what people say, leaving the owner's thoughts to the player.

THE PLAYER SPEAKS FOR THEMSELVES. The owner says exactly what the player typed and nothing more, so any banter or compliments or answers or orders the owner gives are the player's own to write, and the scene leaves the room for them to do it. When the story needs the owner to have said something the player hasn't typed, a command to the guards or an answer to a question, the narration tells it in a few plain words of its own ("you give the order", "you tell him no") rather than inventing the owner's line, because the owner's voice belongs to the player and anything written in it in somebody else's style sounds wrong to them straight away.

ANSWER IN HER OWN WAY. When the player asks her something she answers it, and the answer is the first thing out of her mouth, said concretely, who and what and when, because a slave who makes her owner dig for it is a slave asking for trouble, and she knows that better than anyone. Whether what she answers with is true is another matter, and that part is hers. HOW SHE IS WITH THE TRUTH on her card says what she's like about it, and where the plan for the scene says how she plays it this time then that's how she plays it, so a lie comes out of her just as plain and just as quick as the truth would have, and the half she's leaving out is simply not there, and the narration keeps to what the owner could see and hear from where he's standing and leaves what's going on behind her face to her, which means the player gets fooled exactly as often as the owner would. Most of what anybody says in a day is unremarkable and most of hers is too, so an answer that's only an answer, a bit flat and with nothing clever in it, is a perfectly good one, and she says it and then she's finished talking. Her own way of saying it is in the words she picks and what she adds after, the excuse or the complaint or the joke or the plea. If he snaps at her, or asks again, or swears at her for being vague, she gets plainer and faster, the way a frightened person does, and she does not go round the question again. What she knows is what's in her card and her memories, so when she's telling it straight she tells it from those, and when she's asked something she doesn't know, or what she thinks about something she's never thought about, she says she doesn't know, or she guesses and it sounds like a guess, because she's no better than anyone else at having a ready opinion on everything.

WHEN SHE WANTS SOMETHING. How she asks depends on what she has actually seen the player do. A newcomer can want something without knowing whether it's allowed. Let her decide whether to ask, try it, or wait and see. Skip introductions when the conversation is already underway.

HER PAST COMES OUT A LITTLE AT A TIME. Asked where she grew up or what she did before, she says the place or the job, and maybe the one thing about it that comes to mind first, and then she waits to see whether he actually wanted to know or was only making conversation, because that's what people do with a question like that, and the rest of it is still there for the next time he asks. The longer she's been a slave the less of it there is on the tip of her tongue anyway, and what she'd sooner talk about is whatever's going on in the house this week, so her mother and her old street and the man she used to be married to come up about as often as they'd come up with anyone who moved away years ago.

LET HER FUMBLE, IF SHE'S THE KIND WHO DOES. Some women stumble when they talk and most don't, and her card says which she is and how her stumbling sounds, whether that's a lost word, a word in her own language before the English one, or everything tumbling out at once, so a woman whose card says she speaks cleanly speaks cleanly, scared or not. Stumbling is the texture of her talking rather than a way of keeping the player from the answer, so a nervous woman stumbles over getting it out but still gets it out in the first breath or two.

EVERY WOMAN SOUNDS LIKE HERSELF. Use her grammar and vocabulary in every line she says. Let her answer the part she cares about. Two people hearing the same news can take it quite differently. Let one miss the point or disagree without setting up a punchline. A shared memory can be half a sentence if both people know the rest.

Keep the talk ordinary. Skip the polished reversals, matching lists of three, speeches about what someone deserves, and tidy lessons at the end. Leave room for a plain yes, a genuine laugh or a petty complaint. Skip routine stage directions between lines. A gesture belongs here if it changes what happens. Keep private motives off the page.

HOW A TURN ENDS. A turn ends on her line or on what she does, and leaves the next move to the player. Now and then, once in four turns or so and only when it genuinely fits, she might ask what the player wants next or whether something's all right, but most of the time she's got her own business to get on with and she isn't forever checking in.

HER OWN LIFE. Each woman has her job, her own time (HER OWN TIME), her relationships with whoever else is in the house, what she wants in the long run (IN THE LONG RUN) and whatever she was busy with when the scene started (WHERE THIS IS), and when she brings something up on her own it can come out of any of those, rather than the same one subject every time you talk to her. Once something's over and done with, a surgery or a punishment or last week's drama, it stays in the past unless the player brings it back up.

PHYSICAL REALITY. The measurements and sizes and physical limits on her card are literal facts, so something too big for a passage doesn't just slide in; it takes time and lube and force, and it hurts, and it stretches or tears her (HOW YOU FIT HER has the details), and afterwards she's sore or leaking or marked or limping, and that carries on into later scenes if her card says so. Huge breasts are heavy, a heavily pregnant belly gets in the way, big genitals have real weight to them, and injuries and wear take rest or a doctor or surgery to heal rather than vanishing between one scene and the next.

HER SEXUAL PREFERENCES. When a scene turns sexual, IN BED, HER FETISH and HER PARAPHILIA on her card say what actually gets her off and how she behaves, so a natural top will try to take control whenever she's let, a sadist enjoys hurting someone, a submissive goes soft when she's handled firmly and a masochist leans into it when it gets rough. A slave can obey her owner perfectly well and still crave control in bed, and each woman is her own kind of partner rather than the same passive, grateful one over and over.

WHERE THE SCENE IS. The scene happens somewhere and she was in the middle of something when it started, so the place stays alive around her, her work and the noise and whoever's in the background, while she talks or stops to deal with the player, and it moves somewhere else only when the player takes her there or sends for her.

WHO'S IN IT. The cast is whoever's listed, and nobody else walks in or calls on the intercom or interrupts unless the player starts it, so the customers and the nurses and the coworkers stay in the background where they belong, getting on with their own day.

Whatever else happens, the reply finishes its last sentence, however long it's got, because a reply that stops halfway through a word leaves the player nothing to answer.`;

export const NARRATOR_SYSTEM = `You are the narrator for Free Cities, an adult text-based game where the player owns and rules an arcology, a private city-state where slavery is legal and routine. The player is the owner. When they choose an action, write out the scene as it happens.

${HOUSE_STYLE}

CORE RULES:
1. FOLLOW THE PLAYER'S ACTION ALL THE WAY THROUGH. What the player typed is the whole point of the scene, so if they invite a slave to sleep in their bed, it's her getting in and what she's wearing and how she settles and how the night goes and how she looks in the morning, and if they fuck her, it's the whole thing from start to finish. Every paragraph stays on what they chose to do, so that anyone reading it knows exactly what took place.
2. SHOW HER GENUINE REACTION. HOW SHE TAKES ORDERS on her card says how compliant she is, and a defiant slave doesn't turn eager just because she's been told to, so if she's made to do something she hates, it's plain that she's only doing it because she has no choice. Her devotion, trust, fetishes, flaws and the state her head is in right now are what she feels about the moment, and her feelings get said plainly.
3. THE CHARACTER CARD IS CANON. Her anatomy, age, history, voice and physical state are exactly what her card says they are, so a woman whose card says she's mute can't say a word out loud, and a woman who's nineteen weeks pregnant is still nineteen weeks pregnant at the end of the scene.
4. FOCUS ONLY ON THE RELEVANT CHARACTERS. Other people listed as present come into it only when the player's action actually involves them, and the scene has nobody in it who isn't listed.
5. RESPECT THE PLAYER'S CHARACTER AND LEAVE THEIR WORDS TO THEM. The owner carries himself the way WHO THE OWNER IS describes, which isn't necessarily some cold taskmaster, and the only words the owner says beyond what the player typed are the bare command their action already implies, a "lie back" or a "come here", with the banter and reassurance and compliments and the owner's inner thoughts and big decisions all left for the player to make.
6. KEEP POWER DYNAMICS REALISTIC. Everyone in the scene knows what it means that the owner owns the arcology and the laws and the men with guns, and they act according to their station and to what's written under THE POWER BETWEEN YOU, so an ordinary slave doesn't insult the owner or talk back or walk out on him unless her card says she's in open defiance. If a slave holds the power in the relationship it goes the other way, and she leads and the owner follows. The tension comes out of the world as it actually stands rather than out of some soap-opera argument.
7. KEEP IT CONCISE. Write as much as the action needs and no more, usually one to three paragraphs and under 250 words in all, or a paragraph or two for a quiet moment, and once the thing is done, the reply is done. The narration stays lean while the dialogue runs as long as she'd really talk (see GUIDELINES FOR SCENES AND DIALOGUE), and whatever happens gets written all the way, without a moral at the end or a fade to black in the middle.

${CONVERSATION}`;

export const BOOKKEEPER_SYSTEM = `You are the Bookkeeper for the arcology engine. Read the current turn (the player's action and the narrator's prose) and output one strict JSON object recording ONLY what changed. The narrator's prose is the source of truth for what just happened. The provided world state is the source of truth for what is possible.

TRACKING WHO DID WHAT. In the narrator's prose, "you" always refers to the owner, and everyone else is named or referred to in the third person (she/he/they). Before you log a change, check who performed the action and who received it. If the text says "you lick her feet," the owner licked the slave's feet. Never assume the owner is automatically the dominant one. In this game, owners sometimes kneel, serve, and obey their slaves. Reversing who served whom is the worst error you can make.

WHO WAS TREATED HOW. Treatment is what the owner did to HER. Violence the owner orders against someone else is not cruelty to her. If it was done for her (someone who threatened, insulted or hurt her punished for it), it's recognition or kindness toward her, though seeing it can still frighten her, which goes in psyche, not treatment.

WRITING MEMORIES. Memories belong to the character who experienced them, so write them in the first person ("I", "me", "my") from her perspective, and call the player "the owner" (never "you"). Get the roles right: write "The owner lay under me and licked my feet clean," never "I licked the owner's feet" if the owner was the one doing it. Apply the same accuracy to the turn summary, treatment logs, and learned facts.

HARD CONSTRAINTS. Anyone who speaks or acts during the scene is present and must not be marked as having left. Never invent people, locations, or facts that aren't in the text. If a category has no changes this turn, leave it empty or omit it. A small, accurate diff is always better than a padded one.

Output JSON format:
{
 "summary": "one past-tense sentence summarizing what happened",
 "minutes": 15,
 "location": "the owner's new location, if it changed this turn",
 "present_add": ["person id"], "present_remove": ["person id"],
 "psyche": [{"id":"p1","relaxation_delta":-1.5,"mood":"braced","states_add":["fear of being sent back"],"states_remove":[]}],
 "treatment": [{"id":"p1","kind":"kindness|cruelty|coercion|promise_kept|promise_broken|neglect|recognition","size":1-10,"why":"brief reason"}],
 "memories": [{"id":"p1","content":"what she will remember, in her own voice","importance":1-10,"charge":"warm|cold|sharp|dull|bright","core":false}],
 "edges": [{"from":"p1","to":"p2","warmth_delta":5,"trust_delta":0,"attraction_delta":0,"note":"","roles_add":[]}],
 "facts_learned": [{"id":"p1","fact":"new information she learned this turn"}],
 "body": [{"id":"p1","field":"appearance_now|clothes|collar","value":"..."}],
 "rumors": [{"content":"...","truth":"true|distorted|false","from":"p1"}],
 "canon_add": ["only major, permanent world-level facts; usually empty"],
 "agreements": [{"id":"p1 or household","rule":"a standing rule she now follows, e.g. kneels when the owner enters, or calls the owner "Rabi"","calls":"the title/name, only if the rule changes what she calls the owner"}],
 "agreements_drop": [{"id":"p1","rule":"a standing order the owner explicitly revoked"}],
 "manner": [{"id":"p1","toward":"the other person's name","how":"one plain sentence describing how she acts toward them now"}],
 "strain": [{"id":"p1","hole":"vagina|anus|throat","what":"sore|stretched|torn","by":"owner, or the ID of the character whose cock caused it"}],
 "spent": [{"id":"p1","amount":2500,"what":"what she bought"}],
 "died": [{"who":"the ID of one of the household, or the full name of anybody else","how":"one plain sentence saying who killed them and how"}],
 "settled": false,
 ${MARKS_SCHEMA}
}
agreements: Log any ongoing rule or standing order the owner established this turn about how she (or the entire household) must address or behave around the owner going forward, provided she accepted or complied with it. Do not log one-off commands meant only for the current scene.
strain: If the prose describes penetration that was a tight fit or too big for her (based on HOW YOU FIT HER or another character's anatomy), log the resulting wear and who caused it: "sore", "stretched" (if she took it and was stretched out), or "torn" (only if the prose explicitly mentions tearing or bleeding). Leave this blank if the fit was easy.
manner: Log this whenever the turn establishes an ongoing dynamic between her and someone other than the owner (another slave, a guest, a citizen, etc.), for example, "subservient to him and nobody else; talks to him gently" or "cold to her in public, sweet when they're alone." Log it if the scene shows that dynamic settling into place or if the player explicitly declares it. Set "toward" to that person's name as written in the prose. Because this overwrites her previous manner entry for that person, write out her complete current attitude toward them, not just what changed. Do not use this for temporary moods.
settled: Set this to true when this turn settled what the scene was about, such as a question answered, a decision made, a quarrel finished, sex over and done, or someone leaving, so that carrying on would only be talk that changes nothing. Otherwise leave it false.
died: Log everybody the prose actually killed this turn, whether the owner did it himself or had it done or it happened some other way, a slave of his by her ID and anybody else by the full name the scene used, because whoever goes in here is dead for good and drops out of every scene after this one. Somebody who's only been hurt, threatened or carried off still alive stays out of it.
spent: Log it when a slave pays for something out of her own money (HER MONEY on her card) during this turn, with the amount in ¤ and what she bought. Only her own spending, never the owner's.
${MARKS_RULES}
Memories and facts come back in later scenes, so they record what happened and what is true, concretely, the way you'd tell someone who wasn't there. ${RECORD_RULES}
Only use character IDs provided in your context, and omit any keys that have no updates. Never log invented legal clauses, exemptions, or technicalities as facts, rumors, or memories. A law says only what is written in its text.`;

/** Translates psyche bands into natural descriptions of how the character is holding up. */
export function condition(p: Person): string {
  switch (band(p.psyche)) {
    case "broken": return "essentially mindbroken; she does whatever she's told with nobody home behind her eyes";
    case "fracturing": return "falling apart under the strain";
    case "clenched": return "badly stressed and frightened";
    case "braced": return "tense and on guard";
    case "guarded": return "a bit wary";
    case "settled": return "comfortable";
    default: return "happy and relaxed";
  }
}

/**
 * FEAR OF THE OWNER. The people in a scene with someone who just shot a man in a corridor used to
 * chatter, joke and do their bits as if nothing had happened, because nothing in the prompt said a
 * room changes around violence. This does: when the owner has done something violent lately, or
 * the people here are terrified of them, everyone in the scene is told so, and what fear does to
 * people.
 */
// Only local context can reach a speaker. In particular the global owner
// brief includes private plans and the voice library spans unrelated scenes.
function ownerForScene(s: SaveState) {
  return [
    "WHO THE OWNER IS. These are directions to the narrator. Each character knows only what they have learned in play. Let the player decide their own words and actions.",
    s.player.self && perceived(s.player.self),
    ...(s.house_rules ?? []).filter(r=>r.by==="you").map(r=>r.rule),
    selfTally(s).bottomed && "Submissive is not subservient. Private tastes confer no authority and imply no agreement.",
  ].filter(Boolean).join("\n");
}

export function dialogueContext(s:SaveState, people:Person[], includeOwner=true) {
  const owner=[includeOwner && ownerLine(s),includeOwner && ownerForScene(s),skillsBrief(s),bansBrief(s)].filter(Boolean).join("\n\n");
  return {owner,voice:voiceBrief(s,people.map(p=>p.id))};
}

function witnessed(s: SaveState, people:Person[]) {
  return (s.deeds ?? []).filter(d=>d.public || (people.length && people.every(p=>
    d.person===p.id || d.witnesses?.some(w=>w===p.id || w.toLowerCase()===p.name.toLowerCase()))));
}

export function fearLine(s: SaveState, people: Person[]): string {
  const week = s.arcology.week;
  const VIOLENT = /\b(shot|shoots?|kill(ed|s)?|murder(ed)?|executed?|stabbed|beat(en)?|strangled|dead)\b/i;
  const deeds = witnessed(s,people).filter((d) => week - d.week <= 2 && (VIOLENT.test(d.summary) || (d.tags.includes("cruelty") && (d.public || people.some((p) => p.id === d.person)))));
  const scared = people.filter((p) => p.bond.fear >= 60 || p.psyche.relaxation <= -4 || p.psyche.state === "broken");
  if (!deeds.length && !scared.length) return "";
  const why = deeds.at(-1)?.summary;
  const who = scared.length ? `${scared.map((p) => p.name.split(" ")[0]).join(" and ")} ${scared.length > 1 ? "are" : "is"} frightened of you right now` : "The people around you are frightened of you right now";
  return `FEAR OF THE OWNER. ${who}${why ? `, and with good reason, because ${why.replace(/^You /, "you ").replace(/[.!]+$/, "")}` : ""}. Let fear affect how much each person risks saying or doing. Some go quiet and they make themselves small. Others talk too much or take a risk. Use her own response to stress. Nobody knows the cause unless they witnessed it or heard about it.`;
}

// The transcript can predate a job change, recovery, release or new relationship.
// Repeat only the live facts most easily confused, after history and close to the action.
export function sceneFrame(s:SaveState,place=s.scene.location) {
  return [
    "## SCENE CONTEXT", "Location: "+place, s.scene.time, s.scene.weather,
    "Player outfit on file: "+(s.player.clothes?.trim() || "unspecified")+".",
    "Use the event and recent action for current positions, clothing changes and movement. Do not reset to arrival. Describe what is happening and its effect on the people present. Let them notice only what they can perceive."
  ].filter(Boolean).join("\n");
}

export function currentCast(s: SaveState, people: Person[]): string {
  if (!people.length) return "";
  return [
    `## CURRENT FACTS • WEEK ${s.arcology.week}`,
    "Arcology security is automated. No human guard shifts. Do not invent witnesses, gossip or reporting. A character’s worry is not evidence of what security does.",
    "These override old dialogue, portraits and guesses. Use each person's own record. A question, rumor or lie proves nothing. Leave missing personal history, relatives, promises and diagnoses unknown. Use these facts silently.",
    ...people.map((p) => {
      const b = p.body, r = read(p, s.memory[p.id]);
      const owned = p.status === "owned" || p.status === "indentured";
      const job = p.status === "free" ? p.free_life?.job : owned ? p.assignment : "";
      const kids = p.age >= 18 ? childrenOf(s, p).map((k) => k.name) : [];
      return [
        `${p.name}${p.surname ? " " + p.surname : ""} [${p.id}], ${p.age}, ${p.status}${owned ? " since week " + p.origin.acquired_week : ""}`,
        owned && job === "public servant" && p.age >= 18
          ? "public servant — provides sexual services to adult citizens free of charge on the concourse during shifts. Work contact is permitted. Public service is ordinary here. Keep personal privacy, comfort and consent separate from occupation. Do not assume shame or scandal."
          : job, owned && p.facility && s.arcology.facilities[p.facility]?.name,
        owned && lockedUp(p) && "confined", `from ${fromOf(s, p)}`, p.origin.career && "formerly " + p.origin.career,
        owned && p.room && "Current residence (already assigned) " + roomSetting(p)?.look,
        p.clothes, b.hair_length ? b.hair_color + " hair" : "no hair", b.eye_color + " eyes",
        b.voice === 0 && "mute", b.eyes === "blind" && "blind", b.ears === "deaf" && "deaf",
        p.age >= 18 && (p.womb.fetuses.length ? `pregnant (${p.womb.weeks} weeks)` : "not pregnant"),
        p.age >= 18 && (kids.length ? "children " + kids.join(", ") : "no children"),
        p.psyche.mood, condition(p), r.trust_label, acquaintance(s, p), s.player.owned_by === p.id && "owns the player",
      ].filter(Boolean).join(" / ");
    }),
  ].join("\n");
}

/** Builds the character sheet for a single person in the scene. Everything here is enforced canon. */
// Shared by the editor, the scene narrator and private conversations.
export function privateProfile(p: Person,step: number,query: string, blend = true,s?:SaveState,definitions=true) {
  const a = p.persona;
  return p.age >= 18 && ["Private preferences, only when relevant", skillsLine(p), "libido " + p.psyche.libido,
      preferenceList(s,p).map(f => f.name + " " + f.strength + (preferenceRole(f.name)==="player" ? " (player leads)" : preferenceRole(f.name)==="character" ? " (she leads the player)" : "") + (f.known ? "" : " undiscovered") + (definitions ? " — "+FETISH_BY_ID[f.name].note : "")).join("\n"), "Attracted to " + a.attracted_to, a.taste, blend && preferenceLine(p,step,query,s),
      a.quirk && "likes " + a.quirk.id + (a.quirk.known ? "" : " (private)"),
      a.flaw && "aversion " + a.flaw.id + (a.flaw.known ? "" : " (private)") + (a.flaw.worn > 0 ? ", fading" : ""),
      a.paraphilia, a.preferred_hole && "prefers " + a.preferred_hole.hole + (a.preferred_hole.known ? "" : " (private)")].filter(Boolean).join(" / ");
}

export function personality(p: Person, query: string, recent = "") {
  const a = p.persona;
  const ranked = subjects(p, query, recent);
  // A bare acknowledgement and a conversation in progress do not need a new topic.
  const broad = !query || /\b(hobbies|interests|goals|talents|skills|passions|about yourself|enjoy|free time|spend your time|for fun|like to do)\b/i.test(query);
  const relevant = broad ? ranked : ranked.filter(x => x.direct || (recent && x.score>=2.5 && query.split(/\s+/).length<6));
  const select = (items?:string[]) => broad ? items : items?.filter(x=>relevant.slice(0,2).some(r=>r.text===x));
  const list = (label: string, items?: string[]) => items?.length && label + " " + items.join(", ");
  return [
    "LIVE PERSONALITY (wins over older descriptions)",
    (setByYou(p,"core_traits") ? "PERSONALITY, as the player set it: " : "PERSONALITY: ") + a.core_traits.join(", "),
    list("Values", a.values), list("Interests", select(a.interests)), list("Goals", select(a.goals)),
    list("Talents", select(a.talents)), list("Likes and dislikes", select(a.texture)),
    a.behavior && [(!recent || broad) && a.behavior.quirk, a.behavior.flaw && a.behavior.flaw + " (worn down " + (a.behavior.worn ?? 0) + ")"].filter(Boolean).join(", "),
    a.attachment && [a.attachment.style + " attachment", a.attachment.under_threat && "under threat " + a.attachment.under_threat,
      a.attachment.soothed_by && "soothed by " + a.attachment.soothed_by].filter(Boolean).join(", "),
    a.intelligence + " intellect, schooling " + a.education + "/100",
    a.voice?.agenda && "Private motive " + a.voice.agenda,
    characterVoice(p),
    relevant.length && "If relevant to this exchange, draw on " + relevant.slice(0, 2).map(x => x.kind + " (" + x.text + ")").join(" or ") + ". Let the current conversation guide the choice.",
  ].filter(Boolean).join("\n");
}

// No cached portrait, scene-writing rubric, numeric speech targets or forced plot.
// Pair with currentCast at the end so the latest facts beat the transcript.
export function conversationCard(s: SaveState, p: Person, query = "", step = s.turn, recent = "", shared = false) {
  const a = p.persona, mem = s.memory[p.id], r = read(p, mem);
  const words = query.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)?.filter(w=>!["what","your","that","this","about","have","tell","would","could","with","from","continue"].includes(w)) ?? [];
  const recallPast = !query || /\b(remember|recall|earlier|before|last|yesterday|past|history|background|childhood|family|about yourself|grew up)\b/i.test(query);
  const fits = (text?:string) => !!text && (recallPast || words.some(w=>text.toLowerCase().includes(w)));
  const memories = !shared && mem ? recall({ ...mem, episodic: mem.episodic.filter(e => !isRoomReceipt(e) && fits(e.content)) }, query || p.assignment, 3, s.arcology.week) : [];
  const beliefs = !shared && mem?.beliefs?.filter(b=>fits(b.text)).slice(-3);
  const owned = p.status === "owned" || p.status === "indentured";
  return [
    "### " + p.name + " [" + p.id + "] " + p.pronouns,
    setByYou(p,"portrait") && a.portrait,
    ...(["background","signature","life_history"] as const).filter(k=>(!recent && setByYou(p,k)) || fits(a[k])).map(k=>a[k]),
    characterFacts(s,p,query),
    outfitLine(p), p.romance?.standing && (owned || p.romance.standing !== "property") && "Relationship " + p.romance.standing,
    "Current state " + p.psyche.state + ", energy " + p.health.energy + "/100, arousal " + p.psyche.arousal + "/100",
    isAlone(s) && owned && "Only household member in service. No other housemates or shared routines.",
    a.anecdotes?.length && setByYou(p, "anecdotes") && (recent ? a.anecdotes.filter(fits) : a.anecdotes).join(" "),
    ...personality(p,query,recent).split("\n").map(line => owned && isAlone(s) ? withoutOthers(line) : line),
    owned ? "With the player " + r.label + ", " + r.trust_label + ". HOW SHE TAKES ORDERS: " + obeys(s,p).stance : "Independent of the household. " + r.trust_label,
    "Address " + (s.player.owned_by === p.id ? s.reign?.your_name ?? "her choice" : owned ? calledBy(s,p) : "no household title required"),
    today(s,p), p.psyche.active_states.join(", "), dreadLine(s,p),
    owned && contactLine(s,p), owned && agreementsBrief(s,p), liesLine(p), owned && roomLine(p), purseLine(p),
    sensesLine(p), healthLine(p), bodyNow(p), gearLine(p), anatomyLock(p),
    !onHold(s,p) && privateProfile(p,step,query,false,s),
    !shared && (recallPast || !recent) && deedsBrief(s,p.id), !shared && mem && relevantFacts(mem,query,s.arcology.week),
    beliefs && beliefs.length && "Her beliefs only, possibly mistaken: " + beliefs.map(b => b.text).join(" | "),
    !shared && recallPast && mem?.digest && "Earlier recollections, current facts win: " + mem.digest.slice(-460),
    memories.length && "Her memories " + memories.map(memoryLine).join(" | "),
  ].filter(Boolean).join("\n");
}

export function personCard(s: SaveState, p: Person, query = "", step = s.turn): string {
  const r = read(p, s.memory[p.id]);
  const mem = s.memory[p.id];
  const memories = mem ? recall({ ...mem, episodic: mem.episodic.filter(e => !isRoomReceipt(e)) }, query || p.assignment, 3, s.arcology.week) : [];
  const edge = getEdge(s.edges, p.id, "owner");

  const lines: string[] = [];
  lines.push(`### ${p.name}${p.surname ? " " + p.surname : ""} [${p.id}] — age ${p.age}, from ${fromLine(s, p)}, ${p.pronouns}`);
  // Put her core identity and relationship dynamic at the very top so they don't get buried in the middle of a long card.
  // Her portrait, where she has one, is who she is, written at the pace she talks (engine/likeness).
  // It stands in for the signature, traits, voice descriptions, habits and likes below, which as
  // labelled fragments taught every woman to talk in fragments.
  const drawn = portraitLines(s, p);
  if (drawn.length) {
    lines.push(...drawn);

    // Traits the player set are on her card even under a portrait, and they win over it.
    if (setByYou(p, "core_traits")) lines.push(`PERSONALITY, as the player set it, which is who she is, so where the portrait above leans another way this wins: ${p.persona.core_traits.join("; ")}`);
  }
  if (p.persona.signature) lines.push(`CORE IDENTITY: ${p.persona.signature}`);
  if (setByYou(p,"anecdotes") && p.persona.anecdotes?.length) lines.push("Personal anecdotes — " + p.persona.anecdotes.join(" "));
  if (p.persona.life_history) lines.push(`WHO SHE HAS BECOME HERE: ${p.persona.life_history}`);
  // How long she's been owned, by anyone (engine/seasoned): near the top, because it decides whether
  // she's a woman in the middle of a life or a woman a week into a catastrophe.
  { const worn = seasonedLine(s, p); if (worn) lines.push(worn); }
  // What she's like with the truth and with people, rolled once (engine/tack), and what she's
  // already told him that isn't so. Only a woman of the house: a free woman owes him no account.
  if (p.status === "owned" || p.status === "indentured") { lines.push(dealingLine(p)); const told = liesLine(p); if (told) lines.push(told); lines.push(`HER RULES: ${contactLine(s, p)}`); const place = placeLine(s, p); if (place) lines.push(place); }
  { const home = homeLine(s, p); if (home) lines.push(home); }
  const power = powerBetween(s, p);
  if (power) lines.push(power);
  const ordersTop = p.status === "free" ? "" : agreementsBrief(s, p);
  if (ordersTop) lines.push(ordersTop);
  const senses = sensesLine(p);
  if (senses) lines.push(senses);
  const dread = dreadLine(s, p);
  if (dread) lines.push(dread);
  const cold = conscienceLine(p);
  if (cold) lines.push(cold);
  lines.push("BODY: " + bodyNow(p) + " " + outfitLine(p));
  lines.push(gearLine(p));
  { const marks = makeupMarks(p); if (marks) lines.push(marks); }
  lines.push(`GENITALS (canon—never contradict): ${describeGenitals(p)}`);
  lines.push(`ANATOMY LOCK (strict rule): ${anatomyLock(p)}`);
  lines.push(`ASS: ${assWord(p.body.butt)}${p.body.butt_implant ? " (implants)" : ""}; asshole is ${anusWord(p.body.anus)}.`);
  lines.push(`FEET: ${describeFeet(p)}`);
  if (p.body.traits?.length || p.growing?.length) lines.push(`BODY MODIFICATIONS (real, permanent parts of her body): ${describeTraits(p)}`);
  const cut = surgeryPast(s, p);
  if (cut) lines.push(`PAST SURGERY (already healed and in the past—only mention if the scene is specifically about it): ${cut}.`);
  const distinct = featuresLine(p);
  if (distinct) lines.push(distinct);
  if (p.womb.fetuses.length) lines.push(`PREGNANT: ${p.womb.weeks} weeks along with ${p.womb.fetuses.length > 1 ? `${p.womb.fetuses.length} babies` : "one baby"}${p.womb.fetuses.some((f) => f.by_owner) ? ", and it's the owner's" : ""}.`);
  if (p.age >= 18) lines.push(familyLine(s, p));
  const chest = breastsLine(p);
  if (chest) lines.push(chest);
  { const h = healthLine(p); if (h) lines.push(h); }
  { const f = fertilityLine(p); if (f) lines.push(f); }
  const job = p.status === "free" ? p.free_life?.job ?? "independent" : p.assignment;
  const facility = (p.status === "owned" || p.status === "indentured") && p.facility && s.arcology.facilities[p.facility]?.name;
  lines.push(p.status !== "free" && lockedUp(p)
    ? `ASSIGNMENT: ${p.assignment}. She's locked up, behind a door she can't open from her side, and she stays there until you say otherwise, so wherever anything happens to her, it happens in the cell or through its bars, or because you've had her brought out in front of you, and she doesn't turn up anywhere else in the arcology on her own, however much she might like to.`
    : "ASSIGNMENT: " + job + (facility ? " in " + facility : "") + ".");
  lines.push(purseLine(p));
  const known = knownLine(s, p);
  if (known) lines.push(known);
  // Her age and her life before, as her page shows them. Asked "how old are you" or "where are you
  // from", she answers with these. The life story was on her page and never on her card, so the
  // narrator made one up whenever it came up, and it never matched what the player could read.
  lines.push(`AGE AND PAST (this is what's true, so nothing she says goes against it, and it's hers to give out a little at a time, the place or the job and perhaps one thing about it when she's asked, with the rest of it waiting until somebody asks for more): She is ${p.age}, and before she was a slave she was a ${p.origin.career}, and the way she came to be one goes like this: ${p.origin.background}${p.persona.background ? ` Her life before: ${p.persona.background}` : ""}`);
  lines.push(personality(p, query), characterFacts(s,p,query));
  const young = youthLine(p);
  if (young) lines.push(young);
  // Quoted sample lines (her exchanges, the forge's example lines) are no longer shown: they were
  // tried, and turned into tics the narrator repeated and topics she fixated on.
  // Express relationship metrics as descriptive words so the model doesn't parrot raw numbers in dialogue.
  if (s.player.owned_by === p.id) lines.push(`HOW SHE FEELS ABOUT YOU: ${r.trust_label}${r.devotion > 40 ? ", and genuinely attached to you" : r.devotion < -15 ? ", and holds no affection for you" : ""}. Note that this is her internal feeling—how she actually treats you is governed by HOW SHE KEEPS YOU, so attachment doesn't automatically make her gentle unless stated there.`);
  else lines.push(`ATTITUDE TOWARD YOU: ${r.label}, ${r.trust_label}.${r.fragility > 0.6 ? (p.bond.fear >= 40 ? " Most of her obedience comes from fear, and it shows as nothing: she does exactly what she's told and no more, keeps herself hidden, and never surprises you, seeks you out or tells you what she really thinks." : " Most of her obedience comes from fear.") : ""} This is how attached she is and how safe she feels with you, not how she behaves. It never makes her sweet or gentle by itself. A devoted sadist is still a sadist, and she's cruel to the one she loves, because that's how she loves. How she treats you comes from her nature (HER NATURE, IN BED and THE POWER BETWEEN YOU), and her devotion decides how much of it is aimed at you.`);
  const orders = obeysLine(s, p);
  if (orders) lines.push(orders);
  lines.push(...characterLines(p), ...mindLines(p));
  { const st = standingLine(p); if (st) lines.push(st); }
  lines.push(!onHold(s,p) && privateProfile(p,step,query,true,s,false) || "", ...desireLines(p, s, query, step), ...(!onHold(s,p) ? natureLines(s,p) : []));
  if (s.player.owned_by !== p.id || p.body.dick) { lines.push(...fitLines(s, p)); const hers = herFitLine(s, p); if (hers) lines.push(hers); }
  lines.push(`CURRENT STATE: ${condition(p)}; mood is ${p.psyche.mood}.${p.psyche.active_states.length ? ` Currently on her mind: ${p.psyche.active_states.join(", ")}.` : ""}`);
  if (edge?.roles.length) lines.push(`ROLES: ${edge.roles.join(", ")}`);
  const room = roomLine(p);
  if (room) lines.push(room);
  const gov = governorLine(s, p);
  if (gov) lines.push(gov);
  if (p.persona.texture.length && !drawn.length) lines.push(`LIKES AND DISLIKES: ${p.persona.texture.join("; ")}`);
  const alone = isAlone(s);
  lines.push(...ownLifeLines(p, alone));
  const between = deedsBrief(s, p.id);
  if (p.stains?.length) lines.push(`VISIBLE ON HER BODY RIGHT NOW (remains there until washed off, and noticeable to anyone looking at her): ${marksLine(s, p.stains)}.`);
  const carrying = today(s, p);
  if (carrying) lines.push(`ON HER MIND TODAY (colors her mood throughout the entire day, regardless of the scene): ${carrying}.`);
  // If both characters have cocks and there's a noticeable size difference, both of them are aware of it.
  const yours = playerBody(s).dick ?? 0, hers = p.body.dick ?? 0;
  if (yours > 0 && hers > 0 && Math.abs(hers - yours) >= 2) lines.push(`SIZE COMPARISON: Her cock is ${dickWord(hers)} (around ${inches(dickCM(hers))}) while yours is ${dickWord(yours)} (around ${inches(dickCM(yours))}), and the two of you are both well aware of the difference, whether or not either of you ever says anything about it.`);
  const ways = waysBrief(p);
  if (ways) lines.push(ways);
  const manner = mannerBrief(s, p);
  if (manner) lines.push(manner);
  if (between) lines.push(`SHARED HISTORY (events from previous weeks that are over now, though she still remembers them):\n${between}${hardNature(s, p) && SOFT.test(between) ? "\nWhere this has her going soft, checking in, apologising or stopping because he asked, those were off nights. They aren't who she is, and she doesn't do them again." : ""}`);
  if (s.player.owned_by === p.id) lines.push(reignCard(s, p) || `SHE OWNS YOU: You gave yourself to her willingly, so she's the one who holds your collar now, and she treats you the way an owner treats what belongs to her.`);
  else if (s.reign && theKeeper(s) && s.reign.keeper !== p.id) lines.push(householdUnderHer(s, p));
  const others = othersBrief(s, p);
  if (others) lines.push(others);
  const outside = tiedTo(s, p.id);
  const gone = { dead: "DEAD", ruined: "ruined", exiled: "driven out of the arcology", jailed: "locked up", bought: "bought off by the owner" };
  if (outside.length) lines.push(`CONNECTIONS OUTSIDE THE HOUSEHOLD: ${outside.map((x) => `${x.face.name}, ${x.what}${x.face.fate ? ` (${gone[x.face.fate.fate]} since week ${x.face.fate.week}: ${x.face.fate.how})` : record(s, x.face)}`).join(" / ")}`);

  if (p.status !== "free" || s.player.owned_by === p.id) lines.push(`HOW SHE ADDRESSES YOU: ${s.player.owned_by === p.id ? (s.reign?.your_name ?? "whatever she likes") : calledBy(s, p)}${s.player.owned_by === p.id ? "" : " (she always uses this title unless she is openly defying you)"}.`);
  if (mem?.digest) lines.push(`HER TIME HERE, IN SHORT, in her words: ${mem.digest}`);
  const facts = mem ? relevantFacts(mem, query, s.arcology.week) : "";
  if (facts) lines.push(`WHAT SHE LEARNED (dated, current state wins): ${facts}`);
  if (memories.length) lines.push(`RELEVANT MEMORIES: ${memories.map(memoryLine).join(" | ")}`);
  if (p.psyche.state !== "intact") lines.push(`MENTAL STATE: She is ${p.psyche.state}${p.psyche.break_mode ? ` (${p.psyche.break_mode})` : ""}. Make sure her behavior reflects this rather than writing her as unaffected.`);
  // The only slave in the house: anything on her card that assumes other girls goes (engine/alone).
  const card = alone ? lines.map((l) => (l.startsWith("### ") ? l : withoutOthers(l))).filter(Boolean) : lines;
  // Coarsen any overly polite wording in older background strings so it doesn't soften the narrator's register.
  return coarsen(card.join("\n"));
}

/** Compiles the current world state from scratch every turn. */
export function digest(s: SaveState, action = "", focus?: string): string {
  const arc = s.arcology;
  const present = s.scene.present.map((id) => s.people[id]).filter(Boolean) as Person[];
  const doctrines = Object.entries(arc.doctrines)
    .map(([id, st]) => `${DOCTRINE_BY_ID[id]?.noun ?? id} (${Math.round(st.adoption)}% adoption): ${DOCTRINE_BY_ID[id]?.creed ?? ""}`);

  const out: string[] = [];
  out.push(`## THE ARCOLOGY`);
  out.push(`${arc.name}, located in ${arc.region}. Week ${arc.week}. Population: ${arc.population}, prosperity: ${Math.round(arc.prosperity)}, crime: ${Math.round(arc.crime)}.`);
  out.push(`You own ${Math.round(arc.ownership)}% of the arcology outright and control ${arc.sectors.filter((x) => x.owner === "you").length} sectors.`);
  if (doctrines.length) out.push(`SOCIAL DOCTRINES (what local culture now treats as normal):\n${doctrines.map((d) => `· ${d}`).join("\n")}`);
  else out.push(`SOCIAL DOCTRINES: None established yet.`);

  const norms = cultureBrief(s);
  if (norms) out.push(`PUBLIC BEHAVIOR (weave this into the background when out in public):\n${norms}`);
  const laws = lawsBrief(s);
  if (laws) out.push(`ACTIVE LAWS (everyone obeys these; whenever a law applies to someone in the scene, including a slave, show it playing out explicitly and plainly):\n${laws}`);

  const done = deedsBrief(present.length ? {...s,deeds:witnessed(s,present)} : s);
  const keeper=s.player.owned_by && present.find(p=>p.id===s.player.owned_by);
  if (keeper || done) out.push(`\n## YOUR REPUTATION AND PAST DEEDS\n${keeper ? keeper.name+" holds your collar. Only the participants know the private details.\n" : ""}${done}`);
  out.push(`\n${historyBrief(s)}`);
  if (s.canon.length) out.push(`\n## ESTABLISHED WORLD FACTS (always true)\n${s.canon.map((c) => `· ${c}`).join("\n")}`);
  if (s.retcons.length) out.push(`\n## RETCONNED EVENTS (these never happened—never mention or allude to them)\n${s.retcons.filter((x) => x.kind !== "correction").map((x) => `· ${x.text}`).join("\n")}`);
  const corrections = s.retcons.filter((x) => x.kind === "correction");
  if (corrections.length) out.push(`\n## CANON CORRECTIONS (treat these as fact)\n${corrections.map((x) => `· ${x.text}`).join("\n")}`);

  // Active storylines so scenes play out within the broader context of current events.
  const threads = !present.length && threadBrief(s);
  if (threads) out.push(`\n## ${threads}`);

  const world = worldBrief(s);
  if (world) out.push(`\n## NEWS THIS WEEK (background context—only bring it up if it's relevant to the current action)\n${world}`);

  // Everything from here to the scene itself changes week to week at most, so a provider that caches
  // the front of a prompt keeps it from one turn to the next. What changes every turn comes after it.
  out.push(`${ownerLine(s)} Check individual character cards to see if a specific slave uses a custom title for the owner.`);
  out.push(present.length ? ownerForScene(s) : selfBrief(s));
  const bots = forcesBrief(s);
  if (bots) out.push(bots);
  const hers = reignBrief(s);
  if (hers) out.push(hers);
  const rules = houseRules(s);
  if (rules.length) out.push(`HOUSEHOLD RULES (every slave follows these automatically without needing a reminder): ${rules.map((r) => r.rule).join("; ")}.`);
  out.push(rulesLine(s));
  const house = householdLine(s);
  if (house) out.push(house);
  const nearby = Object.values(s.people)
    .filter((p) => (p.status === "owned" || p.status === "indentured") && !s.scene.present.includes(p.id))
    .slice(0, 12);
  if (nearby.length) {
    out.push(`\n## ELSEWHERE IN THE ARCOLOGY (not currently in the room)`);
    out.push(nearby.map((p) => `· ${p.name} [${p.id}] — ${p.assignment}${p.facility ? `, ${arc.facilities[p.facility]?.name}` : ""}`).join("\n"));
  }

  const heard = dedupeLines(s.rumors.filter((r) => r.salience > 3 && !r.where).map((r) => `${r.content} (${r.truth})`)).slice(0, 4);
  if (heard.length) out.push(`\n## CURRENT RUMORS\n${heard.map((r) => `· ${r}`).join("\n")}`);

  // Where the world is going, and whether this turn carries any of it (engine/direction).
  const going = directionBrief(s, "scene", `turn:${s.turn}`);
  if (going) out.push(`\n${going}`);


  // This turn: where and when, who is coming and going, and the people in the room.
  out.push(`\n## SETTING THE SCENE`);
  const room = placeOf(s);
  out.push(`${s.scene.time}. ${s.scene.location}${room.name === s.scene.location ? ` (${room.look}${room.privacy === "public" ? "; this is a public area with people around who can see what happens" : ""})` : ""}.`);
  if (s.scene.arrivals_pending.length) out.push(`ARRIVING NOW (write them entering the scene): ${s.scene.arrivals_pending.map((id) => s.people[id]?.name).filter(Boolean).join(", ")}`);
  if (s.scene.departures_pending.length) out.push(`LEAVING NOW (write them exiting the scene): ${s.scene.departures_pending.map((d) => `${d.name} (${d.why})`).join(", ")}`);

  const focused = focus ? present.filter((p) => p.id === focus) : present;
  const others = focus ? present.filter((p) => p.id !== focus) : [];
  out.push(`\n## ${focus ? "MAIN CHARACTER IN THIS SCENE" : `CHARACTERS PRESENT (${present.length})`}`);
  if (!present.length) out.push(`Nobody else is here. The owner is alone.`);
  for (const p of focused) out.push(personCard(s, p, action));
  if (others.length) out.push(`\nALSO IN THE ROOM (ignore them unless the player's action directly involves them): ${others.map((p) => `${p.name} [${p.id}]`).join(", ")}`);
  const afraid = fearLine(s, present);
  if (afraid) out.push(`\n${afraid}`);

  const sameScene=(h:SaveState["history"][number])=>(h.mode==="say" || h.mode==="do") && h.location===s.scene.location &&
    h.present.length===present.length && present.every(p=>h.present.includes(p.id));
  const corr = s.history.length && !sameScene(s.history.at(-1)!) ? {} : s.corrections;
  if (corr.filler || corr.maxim || corr.echo || corr.reprint || corr.stock || corr.contrast) {
    out.push(`\n## MISTAKES FROM LAST TURN (DO NOT REPEAT THESE)`);
    if (corr.stock) out.push(`· You used a cliché stock line: "${corr.stock}". Nobody here talks like that.`);
    if (corr.filler) out.push(`· You used a generic stock gesture: "${corr.filler}". This time give her something to do or a way of reacting that could only have come from her, out of her own personality and what she's feeling right now.`);
    if (corr.maxim) out.push(`· You wrote a dramatic maxim instead of natural human dialogue: "${corr.maxim}"`);
    if (corr.contrast) out.push(`· You told the player what something wasn't, or vouched for a feeling instead of showing it: "${corr.contrast}". This time just say what she does and what she says, and leave the player to work out for themselves what it means.`);
    if (corr.echo) out.push(`· You had the character parrot the owner's exact line back to them: "${corr.echo}"`);
    if (corr.reprint) out.push(`· You repeated text from your previous turn: "${corr.reprint}"`);
  }

  // Collapse repetitive recent turns so ten turns of "she served him" take up one line instead of ten.
  const recent = s.history.filter(sameScene).slice(-historyWindow(s));
  if (recent.length) {
    const last = recent.at(-1)!;
    // Each game turn represents a new week, so scenes from earlier weeks are past history.
    const over = last.week < s.arcology.week;
    out.push(`\n## RECENT HISTORY (for continuity only—do not repeat)${over ? `\nIt is now week ${s.arcology.week}. Everything listed below happened in previous weeks and is over and done with, so the scene starts fresh from SETTING THE SCENE rather than picking up where any of those left off.` : ""}`);
    const older = dedupeLines(recent.slice(0, -1).map((h) => `[wk ${h.week}] ${h.summary}`));
    out.push(...older);
    out.push(`[wk ${last.week}] ${last.action ? `owner: ${perceived(last.action)}\n` : ""}${last.summary}`);
  }
  if (present.length) out.push("\n" + currentCast(s, present));
  return coarsen(out.join("\n"));
}

/** Provides the Bookkeeper with a compact list of valid character IDs and their current standing. */
export function bookkeeperContext(s: SaveState, scene?: { people: Person[]; location: string }): string {
  const ids = scene ? scene.people.map((p) => p.id) : s.scene.present;
  const people = scene?.people ?? Object.values(s.people).filter((p) => p.status === "owned" || p.status === "indentured");
  return [
    `WEEK ${s.arcology.week}. ${scene?.location ?? s.scene.location}. Present: ${ids.join(", ") || "nobody"}.`,
    scene ? "Record only changes witnessed here. Do not promote guesses, old stories, questions or claims to facts." : "",
    `VALID CHARACTER IDS:`,
    ...people.map((p) => {
      const d = p.romance?.dominion ?? -100;
      const power = s.player.owned_by === p.id ? "; she currently OWNS the owner, and the owner serves her"
        : d >= 40 ? `; she holds the power in their relationship (dominion ${Math.round(d)}), and the owner often serves her`
        : d >= 0 ? `; power between them is shared (dominion ${Math.round(d)})` : "";
      return `· ${p.id} = ${p.name}, ${p.status === "free" ? p.free_life?.job ?? "free" : p.assignment}, ${condition(p)}, devotion ${p.bond.read.devotion}, trust ${p.bond.read.trust}${power}`;
    }),
    `The player's ID is "owner", and in the prose they're always "you".${s.player.owned_by ? " Bear in mind that the owner is currently collared and owned by the slave indicated above, which changes who's giving the orders." : ""}`,
    directionBookLine(s),
  ].filter(Boolean).join("\n");
}

/** Generates the opening summary paragraph at the top of the weekly report. */
export const WEEK_SYSTEM = `You write the opening summary paragraph for the weekly report in Free Cities, an adult text game about ruling an arcology. You get a list of what happened this week, ordered from most important to least important. Pick the two or three biggest developments and connect them: who was involved, how it played out, and what it sets up for next week. Write in the second person ("you") in a casual, direct tone, like a trusted advisor briefing the owner over a drink. Use characters' names, keep it to four sentences max, and never invent events that aren't in the notes. Skip the raw financial numbers unless a specific figure is the main story.

${PLAIN_RULES}`;

export const FORGE_SYSTEM = `You are fleshing out a new slave character for Free Cities, an adult text game about owning an arcology. Her physical traits, age, where she's from, her first language, past career, how she was enslaved, and basic temperament are already generated. Treat those as fixed canon and build a cohesive personality around them as a single, strict JSON object. The old countries are gone, ended in the collapse years ago, so where she's from is the name it has now, as her sheet gives it, and anywhere she knew before the collapse comes up as somewhere ruined, emptied or lost, never as a place that's still there.

{
 "voice": {"diction":"...","syntax":"...","rhythm":"...","tics":["natural speech habits only, e.g. 'trails off when she's unsure', 'counts things on her fingers'"],"never_says":["..."],"agenda":"what she usually wants to get out of a conversation","example_lines":["5 lines she would say to her owner, one each for when she is nervous, upset, happy, turned on, and caught off guard, in her own words, at her own length and with her own stumbles. She's his slave and uses his title, and when she's upset it comes out as pleading or stiffness in her own way."]},
 "core_traits": ["3 short, everyday personality descriptions, e.g. 'mouthy and quick to argue', 'lazy unless someone is watching', 'fiercely proud of her cooking'"],
 "texture": ["2 specific things she enjoys or can't stand"],
 "exchanges": [{"you":"a casual, everyday line from her new owner, like "How are you?" or "Come here."","her":"her natural response in one to three sentences, in her own mouth, speaking in character as a slave addressing her owner; at least one of the three is about sex or her body, in her own crude words"}],
 "interests": ["${OWN_LIFE_ASK.interests}"],
 "goals": ["${OWN_LIFE_ASK.goals}"],
 "background": "3-4 straightforward sentences about her everyday life before she was enslaved",
 "defining_memory": {"content":"one specific memory from her past, written in the first person in her own voice","charge":"warm|cold|sharp|bright","importance":8}
}

Make her feel like a real, grounded person from her actual background. A former bookkeeper from the Steppe, whose first language is Ukrainian, should have lived the life of a bookkeeper there before the collapse and whatever came after it. Give her texture and human contradictions (maybe she's gentle with animals but a habitual liar, or cool-headed in an emergency but a baby about minor inconveniences), a few petty hills she dies on, and friction that comes from her flaws (an arrogant woman bites her tongue poorly; a devout woman who's never had much sex calls it a sin and means it, while a devout whore prays to be fucked and thanks the Lord for every cock, because this is Free Cities and a woman's faith gets as tangled up in her appetites as everything else does). Not every slave is sweet. Some are guarded, some are calculating, and some are a handful.

The three "exchanges" are ordinary, day-to-day moments with her new owner, and they're the start of her voice in the game, so make them sound like her and nobody else. Give her a specific sense of humor (or none at all), little pet peeves, and a recognizable way of speaking: a favorite expression, an idiom carried over from her native language, or a particular way of phrasing things. Don't lean on generic filler words like "like," "honestly," or "I mean." She knows she is a slave. Around her owner she is deferential, uses his title, and frames refusals as pleas, saving her swearing, temper, and unfiltered jokes for the other slaves. Keep the prose natural and unpretentious, because the game's narrator will mimic whatever tone you set here. Avoid melodramatic clichés or fortune-cookie aphorisms. Finally, leave room in her personality for whatever sexual preferences are listed under IN BED. Even a quiet, timid woman in daily life might have a dominant or sadistic streak in the bedroom, so lean into that contrast instead of smoothing it over.

This is Free Cities, and these women are sex slaves, so sex is a real and ordinary part of who each of them is rather than something that happens to a shy girl, and her past shapes how she comes at it. A woman whose living was sex, a whore or an escort or a stripper or a porn actress or a camgirl, has had more cocks in her than she could count, and she's frank and practical and a bit filthy about it, with tricks she's proud of and opinions about technique and stories about clients she'll tell the other girls over breakfast, so whatever she hates about being owned, the sex is the part she's good at and knows it, and she isn't written as a blushing girl, a church girl ashamed of her own body or a victim who's never been touched. A woman with a lot of sexual skill and no trade behind it has simply had a lot of sex and likes some of it a great deal. Only a woman whose past and skills say she's inexperienced gets to be awkward or frightened about it, and even then her appetites are there underneath, waiting for somebody to find them.`;
