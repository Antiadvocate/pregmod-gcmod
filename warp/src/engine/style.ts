/**
 * PLAIN WORDS — the tics a chat model brings to fiction, named so it can be told not to, and the
 * few that can be fixed after the fact.
 *
 * A model writing for this game drifts toward the voice of an assistant: dashes everywhere, "a
 * testament to", a closing line that sums the scene up, somebody's breath catching. The register
 * file (register.ts) keeps the sex crude; this keeps the sentences from sounding like a chatbot
 * wrote them. PLAIN_RULES goes into every prompt that writes something people read; `plain` runs
 * over every reply.
 */

export const PLAIN_RULES = `WORDS AND HABITS THAT GIVE AWAY A MACHINE WRITER. A model writing fiction drifts toward a voice everybody has learned to spot, and the moment a reader spots it they stop believing anything on the page, so the writing here stays clear of it. In the narration, clauses are joined with words rather than bolted together with dashes, which belong in dialogue, where somebody breaks off or gets cut off. The stock words and phrases of that voice stay out entirely, testament and tapestry and palpable and visceral and electric, delve and intricate and nestled, unspoken and unreadable, a beat, the weight of, the air thick with, something shifted, a flicker of, a mix of, a hint of, ministrations, despite herself, in that moment, a breath she didn't know she was holding, the ghost of a smile, padded and sauntered and the rest of their family, because each of them is a little flag saying a machine wrote this. A feeling gets shown once and then trusted, rather than shown and explained and vouched for, and a thing gets said for what it is rather than set against what it isn't. Whatever she wants comes out of her mouth, badly, or doesn't come out at all, rather than being tidied into a neat question in her head, and a reply ends where the last thing happened instead of on a line that sums it all up or hints at what's coming. Write it the way a person tells a story to a friend over a drink, saying what happened and who said what and how they said it, what it cost and what it was like to be there.

NOBODY TALKS LIKE A SCREENWRITER. Once the flowery prose is gone, this is the habit that gives a model away fastest, people talking in lines built to be quoted, balanced and clever and mirrored, with abstract nouns doing physical things. Real people say the plain thing, or the wrong thing, and they trail off and repeat themselves and start a sentence twice and say "I don't know" and stop halfway through a thought, and past a sentence or two their talk comes out lumpy and stops because they ran out or somebody interrupted, rather than because a speech has built to a closing line and landed it. Pressure makes it worse, not better, so frightened people stammer and over-explain and apologise and beg or go quiet, angry people get loud and say the same thing three times, and someone cornered or hurt or jealous fires back something clumsy or mean or just loud, because a perfect comeback is something people think of on the stairs on the way home. How sharp someone is with words comes from her age, her schooling and the life she's had, as her card gives them, so a nineteen-year-old talks like a nineteen-year-old and a dockworker talks like a dockworker, and most people simply aren't witty. The narration doesn't read anybody's mind through comparisons either, so there's one at most in a reply and usually none, and what she does is left for the player to read.

NOBODY TALKS ABOUT CONSENT. This is a slave city, and the player chooses what happens to him and to them, so when he asks someone to rape him or force him, use him or hurt him, or does it to her, the scene goes on without stopping for a negotiation or a lecture about how he asked. Someone who wants it takes it, and someone who doesn't fights, or begs, or freezes, or gives in, the way a person does, and none of them sound anything like a counsellor.

NOBODY ANNOUNCES WHO THEY ARE. A card tells you what someone is like so that you can show it, and it's never something she says about herself, so nobody names or explains her own kink or trait or habit or psychology out loud, because that's the writer reading the card aloud through her mouth. Wanting something is fine and asking for it plainly is fine, and she can name a price and hold out her hand and let her face do the rest, or tell you to get on your knees without adding a word about what kneeling does for her. The history and the arrangement between the two of you live in how she acts rather than in her reciting them back to you, and her desire comes out sideways and only partly, in a look held too long or a demand with no reason given, a joke that's a bit too pointed, a change of subject or her mood turning when she gets what she wanted, and the player gets to work it out.

EACH REPLY IS SHAPED BY WHAT'S HAPPENING. One reply might be a single line of speech, another might start in the middle of something, another might end on what somebody does rather than on everyone standing about waiting for the player, so they don't all fall into the same act-speak-react-wait pattern one after another. A gesture or an object or a detail used last time, fiddling with a ring or silk over an arm or a bell set down, gets left behind while the scene moves on. Keep track of where everyone is, too, so that whoever left the room or went behind the curtain is the one who comes back out.

NO REPORT VOICE. Nobody in this game talks like a status report or a press release or a ledger, all implemented and as-you-commanded, order maintained and morale high and everything under control. When a number matters it comes up the way a person would mention it, the way someone says "we're down to two weeks of grain" with a face on them, and the rest of the time the numbers stay in the prompt, where they belong.

THE PLAYER HAS TO BE ABLE TO FOLLOW IT. Whoever brings something up says plainly what it is, who it's about by name, what happened and what they want, in words the player could follow after reading nothing but this scene, and the people and things they talk about are ones somebody in the scene has actually named. What they bring up is what's on the cards or what's already happened in the scene, rather than a worry or a rumour or a deal or a history made up on the spot and talked about as if the player already knew it, because feelings can come out sideways but facts can't. Show what happened before anyone reacts to it, so that in a sentence the player knows who these people are and what they were doing or saying, and then the reaction comes. A joke or a dig has to land on the first read, so it's the line somebody actually said, plainly and crudely, the way people really mock each other, and anything that needs a second read to work out isn't a joke at all, it's homework.`;

/** A reply cut off mid-sentence (the token limit, a dropped stream) ends at its last whole
 *  sentence instead of on "and I want to be rough". Only for prose: an options list doesn't end in
 *  a full stop. */
export function finishLast(text: string): string {
  const t = text.trimEnd();
  if (!t || /[.!?…"”’'*)\]]$/.test(t)) return text;
  let end = -1;
  for (const m of t.matchAll(/[.!?…]["”’']?(?=\s|$)/g)) end = m.index! + m[0].length;
  return end > t.length / 2 ? t.slice(0, end) : text;
}

/** You said you didn't follow: the next reply explains, plainly, and adds nothing. Without this a
 *  model asked "fine about what?" answered with two more things nobody had heard of, and then
 *  settled the matter for the player and moved on. */
// Match standalone questions only. A question followed by an order still goes through the normal reader.
export function asksForContext(input: string) {
  const line = input.toLowerCase().trim().replace(/[’]/g, "'").replace(/^[.?!…"“\s]+|[.?!…”"\s]+$/g, "")
    .replace(/\b(?:the fuck|the hell|on earth|exactly)\b/g, "").replace(/\s+/g, " ").trim();
  return /^(?:wait[, ]+)?(?:what|huh|what (?:are you|is (?:she|he)) (?:talking about|on about|asking|saying)|what (?:do you mean|happened|is going on|is this about|did i miss|are you asking for)|what's (?:going on|this about)|i (?:don't|do not) (?:follow|understand|get it|know what you're talking about)|explain(?: that| yourself)?|can you explain(?: that)?|why are you telling me this|wtf(?: are you talking about)?)$/.test(line);
}

const LOST = /\b(what do you mean|what are you (talking about|asking|saying|on about)|what (is|was) (she|he|this|that|it) (talking|on) about|i don'?t (understand|get it|follow|know what you mean)|makes? no sense|confus(ed|ing)|wait,? what|who (is|are) (they|them)|\w+ about what\s*[?.!]*\s*$)|^\s*(what|huh|sorry)\?+\s*$/i;

/**
 * RECORDS ARE WHAT HAPPENED, NOT WHAT IT MEANT. What a scene leaves behind (the ways between two
 * people, a lasting fact, a memory, something learned) goes back into every later prompt, so a
 * record written as a relationship contract ("neither of them pretends the money was a favour",
 * "being paid for her cock is not the same as being kept") teaches every later scene to talk like
 * one. Records are concrete, and a line that reads like analysis is dropped before it's kept.
 */
export const RECORD_RULES = `HOW TO WRITE WHAT'S KEPT. Later scenes read back everything you record, so what goes down is what happened or what people actually do, in concrete terms, the sort of thing you could have filmed. A way between them is a thing they do, like "she has him kiss each toe before she'll talk to him" or "he pays her in cash, left on the dresser, before she touches him", and a fact is something now true in the world, like "Chloé has her own key to the silk shop", rather than anybody's reading of what the relationship means. The player's lines mean what they say, so if somebody in the scene misunderstood him, the mix-up was hers and the record puts it down that way. Analysis and therapy words and talk of terms and arrangements stay out of it, and when nothing concrete was settled, the record is simply left empty, because an empty line costs nothing and an invented one gets read back as the truth for weeks.`;

const ANALYSIS = /\b(neither (of them|one)|pretend(s|ing)? (the|that|it was|it wasn)|(is|was|isn't|wasn't) not the same as|isn'?t the same as|not the same thing|the one thing|plainly|what it means|the terms|the arrangement|the dynamic|boundar(y|ies)|as (a|an) (favou?r|kindness|gift)|without (either|anyone) (saying|admitting)|keeps? (it|things) (honest|clean|simple)|is about (power|control|trust)|understands? that)\b/i;
/** A record that reads like analysis of the relationship rather than something that happened. */
export const soundsLikeAnalysis = (text: string): boolean => ANALYSIS.test(text);

/** A list of clauses as plain sentences: each capitalised and closed with a full stop. */
export function sentences(xs: string[]): string {
  return xs.map((x) => x.trim()).filter(Boolean).map((x) => `${x.charAt(0).toUpperCase()}${x.slice(1)}${/[.!?"”]$/.test(x) ? "" : "."}`).join(" ");
}

export function didntFollow(said: string | null | undefined): string {
  if (!said || (!LOST.test(said) && !asksForContext(said))) return "";
  return "THE PLAYER DIDN'T FOLLOW THAT. Before anything else, whoever said it explains it plainly in a sentence or two. They say who they meant by name, what happened, and what they want, using only what's on the cards and in the scene so far. If it had no basis there, they say they got muddled and drop it. Don't add anything new, like new people, worries, rumours or stakes, and don't settle it for the player.";
}

/** Fix what can be fixed mechanically. In the narration, dashes between words become commas and a
 *  dash at a break becomes a full stop. Inside what people say they stay: people break off,
 *  interrupt themselves and get cut off, and "I didn't, wait" is not how anyone stammers.
 *  Markdown emphasis is dropped everywhere. */
export function plain(text: string): string {
  if (!text) return text;
  const json = /^\s*[[{]/.test(text);
  const speech = json ? /\\"(?:[^"\\]|\\(?!"))*?\\"|“[^”]*”/g : /"[^"\n]*"|“[^”]*”/g;
  const kept: string[] = [];
  const masked = text.replace(speech, (m) => `\u0000${kept.push(m) - 1}\u0000`);
  const narration = masked
    .replace(/(\d)\s*[—–]\s*(\d)/g, "$1 to $2")
    .replace(/([a-z,])\s*[—–]\s*([A-Z])/g, (_m, a: string, b: string) => (a === "," ? `, ${b}` : `${a}. ${b}`))
    .replace(/(\w)\s*[—–]+\s*(\w)/g, "$1, $2")
    .replace(/\s*[—–]+\s*/g, ", ")
    .replace(/,\s*,/g, ",");
  return narration
    .replace(/\u0000(\d+)\u0000/g, (_m, i: string) => kept[Number(i)])
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s.,!?)]|$)/g, "$1$2");
}
