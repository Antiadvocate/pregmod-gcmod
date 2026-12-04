/**
 * THE ORIGINAL'S EVENTS — one slave, one moment, a few things you can do about it.
 *
 * The original was full of small events about a single slave, each fired by what she was: the
 * arrogant one who won't kneel for guests, the devout one praying through her shift, the new one
 * crying at night, the one you walk in on in the shower who covers herself, the frightened one who
 * loves you anyway, the whore who turned a client away. Warp had a few; with a model on, they were
 * replaced by "what she wants this week", so the friction they carried went missing.
 *
 * These come back as their own stream: one or two a week, chosen from whoever they fit, never the
 * same woman for the same thing within two months. With a model the narrator rewrites each around
 * the real woman (engine/living's writeEvent); without one, these words stand. The first of them is
 * the one the rest of the friction leads to: she misbehaved this week (engine/compliance), and it's
 * on your desk until you deal with it.
 */
import type { PendingEvent, Person, SaveState } from "./types";
import { registerEvents, type EventDef } from "./events";
import { applyTreatment, read } from "./obedience";
import { clamp, shove } from "./psyche";
import { resolveAct } from "./intimacy";
import { lockUp } from "./governor";
import { obeys, experienced } from "./compliance";
import { remember } from "./memory";
import { rng } from "./rng";
import { betweenEvents, rulesOf } from "./houserules";
import { ACT_BY_ID } from "../data/intimacy";

const owned = (s: SaveState) => Object.values(s.people).filter((p) => (p.status === "owned" || p.status === "indentured") && p.age >= 18 && s.player.owned_by !== p.id);
const others = (s: SaveState, p: Person) => owned(s).filter((o) => o.id !== p.id);
const first = (p: Person) => p.name.split(" ")[0];
const stanceOf = (s: SaveState, p: Person) => obeys(s, p).stance;
const flawOf = (p: Person) => p.persona.behavior?.flaw;
/** Do it to her, and say how it went. */
const act = (s: SaveState, p: Person, id: string): string => {
  const out = resolveAct(s, p, id);
  if ("error" in out) return "";
  return {
    wanted: "She loved every second of it, and didn't bother pretending otherwise.",
    willing: "She went along with it, and some of it she liked.",
    endured: "She endured it, and it was obvious that's all it was.",
    hated: "She hated every second of it, and she'll be remembering it for a good while yet.",
    nothing: "It did nothing for her either way, and she let it happen.",
  }[out.landing];
};
const usable = (p: Person, ...ids: string[]) => ids.find((id) => !!ACT_BY_ID[id] && (id !== "vaginal" || p.body.vagina !== null)) ?? "oral";

const def = (d: Omit<EventDef, "endogenous"> & { endogenous?: boolean }): EventDef => ({ endogenous: true, classic: true, ...d });

export const CLASSICS: EventDef[] = [
  def({
    id: "cl_discipline", severity: "notable",
    candidates: (s) => owned(s).filter((p) => p.misbehaved && s.arcology.week - p.misbehaved.week <= 1).map((person) => ({ person })),
    weight: () => 8,
    seed: (_s, c) => `${c.person!.name} ${c.person!.misbehaved!.what} this week, and of course the whole household knows about it by now, so they're all keeping half an eye on you to see what you're going to do about it.`,
    options: [
      { id: "private", label: "Punish her in private", note: "she learns, and her flaw wears down",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "coercion", size: 5, why: `punished for what she did` }, s.arcology.week); shove(p!.psyche, -0.6, { hard: true }); return `You take ${first(p!)} somewhere quiet and make her understand, thoroughly and without any need for an audience, and whatever else she gets up to she doesn't do that again this week.`; } },
      { id: "public", label: "Punish her in front of the household", note: "everyone learns",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "coercion", size: 7, why: `punished in front of everyone` }, s.arcology.week); shove(p!.psyche, -1, { hard: true }); for (const o of others(s, p!)) { o.bond.fear = clamp(o.bond.fear + 3, 0, 100); o.bond.indulged = Math.max(0, (o.bond.indulged ?? 0) - 10); } return `You have the household gather round to watch, and ${first(p!)} is punished where every one of them can see it, so every one of them remembers it the next time they find themselves thinking about pushing you.`; } },
      { id: "cell", label: "Have the guards take her to a cell", note: "a week locked up",
        resolve: (s, _e, p) => { const line = lockUp(s, p!, "locked up for what she did"); for (const o of others(s, p!)) o.bond.indulged = Math.max(0, (o.bond.indulged ?? 0) - 5); return `The guards come for ${first(p!)} and she goes with them, one way or another, whether she walks or has to be carried. ${line}`; } },
      { id: "let", label: "Let it go", note: "she'll take it as permission",
        resolve: (s, _e, p) => { p!.bond.indulged = clamp((p!.bond.indulged ?? 0) + 15, 0, 100); for (const o of others(s, p!)) o.bond.indulged = clamp((o.bond.indulged ?? 0) + 5, 0, 100); return `You let it go, and ${first(p!)} notices that nothing happened to her, and so, it turns out, does every other girl in the house, who all file the fact away for later.`; } },
    ],
  }),
  def({
    id: "cl_arrogant", severity: "minor",
    candidates: (s) => owned(s).filter((p) => flawOf(p) === "arrogant" && stanceOf(s, p) !== "hollow").map((person) => ({ person })),
    weight: () => 2.5,
    seed: (_s, c) => `${c.person!.name} won't kneel when your guests come in, and instead she stands by the wall with her chin up as if she's the one receiving them, which one of the guests finds funny enough to laugh at out loud.`,
    options: [
      { id: "break", label: "Put her on her knees in front of them", note: "her pride breaks a little",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "coercion", size: 6, why: "made to kneel in front of guests" }, s.arcology.week); const r = act(s, p!, usable(p!, "degradation", "oral")); return `You take her by the back of the neck and put her down where she belongs, and you keep her there for as long as it takes while your guests settle in to watch. ${r}`; } },
      { id: "serve", label: "Have her serve the guests, on her knees", note: "a lesson they enjoy",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "coercion", size: 4, why: "made to serve the guests" }, s.arcology.week); s.arcology.rep += 60; return `${first(p!)} spends the evening on her knees with a tray, and then later on without one, and your guests go home very happy indeed and tell people about it. (+60 reputation)`; } },
      { id: "laugh", label: "Laugh it off", note: "she'll do it again",
        resolve: (_s, _e, p) => { p!.bond.indulged = clamp((p!.bond.indulged ?? 0) + 10, 0, 100); return `You laugh along with the guest, and ${first(p!)} takes that as a win, so the next time guests come she stands by the wall a little taller than before.`; } },
    ],
  }),
  def({
    id: "cl_devout", severity: "minor",
    candidates: (s) => owned(s).filter((p) => flawOf(p) === "devout").map((person) => ({ person })),
    weight: () => 2.5,
    seed: (_s, c) => `You find ${c.person!.name} on her knees by her bed, praying under her breath, and without looking up she asks God to forgive her for whatever she's going to be made to do today.`,
    options: [
      { id: "forbid", label: "Forbid her prayers", note: "her faith wears",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "coercion", size: 5, why: "her prayers were forbidden" }, s.arcology.week); return `You take the beads out of her hands and tell her who she answers to now, and she doesn't argue with you about it, but she does cry, quietly, for a long time after.`; } },
      { id: "use", label: "Use her while she's on her knees", note: "",
        resolve: (s, _e, p) => { const r = act(s, p!, usable(p!, "oral", "throat")); return `She's already kneeling, which saves everyone some time, and you don't let her get to the end of the prayer. ${r}`; } },
      { id: "pray", label: "Let her pray", note: "she'll be grateful",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "kindness", size: 3, why: "let her pray" }, s.arcology.week); return `You leave her to her prayers, and later on, passing you in the corridor, she thanks you for it, very quietly and without quite meeting your eye.`; } },
    ],
  }),
  def({
    id: "cl_liberated", severity: "notable",
    candidates: (s) => owned(s).filter((p) => flawOf(p) === "liberated" && others(s, p).length > 0).map((person) => ({ person })),
    weight: () => 2.5,
    seed: (s, c) => `${c.person!.name} has been telling the other girls they don't have to put up with this, that they're people and you can't own a person, and ${others(s, c.person!).map(first).slice(0, 2).join(" and ")} have been listening to her rather more closely than you'd like.`,
    options: [
      { id: "public", label: "Make an example of her", note: "the others fall in line",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "coercion", size: 7, why: "made an example of for preaching" }, s.arcology.week); for (const o of others(s, p!)) o.bond.fear = clamp(o.bond.fear + 4, 0, 100); return `You punish her where the others can see, and afterwards, in front of all of them, you ask her whose she is, and she answers you, and they all hear her do it.`; } },
      { id: "recant", label: "Make her take it back, in front of them", note: "humiliating",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "coercion", size: 4, why: "made to recant" }, s.arcology.week); shove(p!.psyche, -0.8, { hard: true }); return `${first(p!)} stands up in front of the household and says she was wrong, that she's property and glad of it, though her voice breaks about halfway through and everyone listening notices.`; } },
      { id: "ignore", label: "Ignore it", note: "it spreads",
        resolve: (s, _e, p) => { for (const o of others(s, p!)) o.bond.resentment = clamp(o.bond.resentment + 3, 0, 100); return `You let her talk, and the others keep on listening, and before long a couple of them have started looking at you in a way they didn't before.`; } },
    ],
  }),
  def({
    id: "cl_whore_refuses", severity: "notable",
    candidates: (s) => owned(s).filter((p) => (/whore|public servant/.test(p.assignment) || p.facility === "brothel") && !experienced(p) && ["resists", "fights", "reluctant"].includes(stanceOf(s, p))).map((person) => ({ person })),
    weight: () => 3,
    seed: (_s, c) => `A client is in your office, red in the face, because ${c.person!.name} turned him away last night after he'd already paid and told him exactly where he could put it.`,
    options: [
      { id: "watch", label: "Have her serve him now, while you watch", note: "she'll hate it",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "coercion", size: 5, why: "made to serve the client she refused" }, s.arcology.week); const r = act(s, p!, usable(p!, "vaginal", "oral")); return `You send for her and have her give him what he paid for, there and then, with you sitting in the chair across the room to make sure she does. ${r}`; } },
      { id: "refund", label: "Refund him, and punish her", note: "costs ¤500",
        resolve: (s, _e, p) => { s.arcology.cash -= 500; applyTreatment(p!, { kind: "coercion", size: 4, why: "punished for refusing a client" }, s.arcology.week); return `You refund him out of your own pocket, and then you deal with ${first(p!)} yourself, so that she knows exactly what her little moment of pride cost. (−¤500)`; } },
      { id: "off", label: "Take her off the street", note: "",
        resolve: (s, _e, p) => { p!.assignment = "rest"; p!.facility = undefined; p!.bond.indulged = clamp((p!.bond.indulged ?? 0) + 10, 0, 100); s.arcology.rep = Math.max(0, s.arcology.rep - 40); return `You take her off the street, and the client goes round telling everyone who'll listen that your whores get to pick and choose their customers now, which does your name no good at all. (−40 reputation)`; } },
    ],
  }),
  def({
    id: "cl_shower", severity: "minor",
    candidates: (s) => owned(s).filter((p) => !experienced(p) && ["resists", "fights", "reluctant"].includes(stanceOf(s, p))).map((person) => ({ person })),
    weight: () => 2,
    seed: (_s, c) => `You walk into the bathroom and find ${c.person!.name} in the shower, and when she sees you she turns to the wall with her arms over herself and doesn't move, as if that might make you go away.`,
    options: [
      { id: "take", label: "Take her there, against the tiles", note: "she won't want it",
        resolve: (s, _e, p) => { const r = act(s, p!, usable(p!, "vaginal", "anal")); return `You step into the shower, clothes and all, and turn her around against the tiles before she can think of anything to say. ${r}`; } },
      { id: "watch", label: "Make her finish showering while you watch", note: "",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "coercion", size: 2, why: "made to shower while the owner watched" }, s.arcology.week); return `You lean on the sink and tell her to carry on, and to turn around while she's at it, and she does, slowly, gone red right down to the collarbones.`; } },
      { id: "leave", label: "Leave her be", note: "",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "kindness", size: 1, why: "left alone in the shower" }, s.arcology.week); return `You leave her be, and she stays under the water a long time after you've gone, and when she finally comes out she's pink and very quiet.`; } },
    ],
  }),
  def({
    id: "cl_new_tears", severity: "minor",
    candidates: (s) => owned(s).filter((p) => p.economics.weeks_owned <= 4 && ["resists", "terrified", "reluctant", "fights"].includes(stanceOf(s, p))).map((person) => ({ person })),
    weight: () => 3,
    seed: (_s, c) => `${c.person!.name} has been crying every night since she got here, and tonight she's sitting up in bed when you look in, and she asks you, very quietly, why you're doing this to her.`,
    options: [
      { id: "comfort", label: "Sit with her until she sleeps", note: "",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "kindness", size: 5, why: "sat with her on a bad night" }, s.arcology.week); return `You sit on the edge of the bed until she stops, and she doesn't understand why you did it, but she remembers it all the same.`; } },
      { id: "truth", label: "Tell her the truth, that she's yours now", note: "",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "coercion", size: 3, why: "told what she is now" }, s.arcology.week); return `You tell her plainly what she is now and what happens to slaves who make trouble, and from then on she stops crying anywhere you might hear it.`; } },
      { id: "use", label: "Give her something else to think about", note: "",
        resolve: (s, _e, p) => { const r = act(s, p!, usable(p!, "vaginal", "oral")); return `You pull back her blanket and give her something else to cry about for a while. ${r}`; } },
    ],
  }),
  def({
    id: "cl_bad_dream", severity: "minor",
    candidates: (s) => owned(s).filter((p) => p.bond.fear > 40 || p.psyche.relaxation < -3).map((person) => ({ person })),
    weight: () => 1.5,
    seed: (_s, c) => `${c.person!.name} wakes the whole dormitory screaming, and when you get there she's sitting up soaked in sweat and won't say what it was she dreamed.`,
    options: [
      { id: "hold", label: "Hold her", note: "", resolve: (s, _e, p) => { applyTreatment(p!, { kind: "kindness", size: 4, why: "held after a nightmare" }, s.arcology.week); shove(p!.psyche, 0.6); return `You hold her until she stops shaking, and in the morning she can't quite look at you, but she stays close to you all day all the same.`; } },
      { id: "bed", label: "Take her to your bed", note: "", resolve: (s, _e, p) => { const r = act(s, p!, "sleeping together"); return `You take her back to your bed and keep her there with you until morning. ${r}`; } },
      { id: "back", label: "Tell her to go back to sleep", note: "", resolve: (s, _e, p) => { applyTreatment(p!, { kind: "neglect", size: 2, why: "sent back to sleep after a nightmare" }, s.arcology.week); return `You tell her to be quiet and go back to sleep, and she does lie down, but she stays awake until morning.`; } },
    ],
  }),
  def({
    id: "cl_devoted_fearful", severity: "minor",
    candidates: (s) => owned(s).filter((p) => read(p).devotion > 40 && p.bond.fear > 40).map((person) => ({ person })),
    weight: () => 2,
    seed: (_s, c) => `${c.person!.name} brings you your coffee and her hands are shaking so badly that it spills, because she loves you and she's terrified of you, and right now she honestly can't tell which of the two it is.`,
    options: [
      { id: "reassure", label: "Tell her she's safe with you", note: "", resolve: (s, _e, p) => { applyTreatment(p!, { kind: "kindness", size: 5, why: "told she was safe" }, s.arcology.week); p!.bond.fear = clamp(p!.bond.fear - 8, 0, 100); return `You take the cup out of her hands and tell her she's safe with you, and she doesn't quite believe it, but you can see how badly she wants to.`; } },
      { id: "keep", label: "Keep her afraid", note: "", resolve: (s, _e, p) => { applyTreatment(p!, { kind: "coercion", size: 2, why: "kept afraid" }, s.arcology.week); return `You let the silence go on until she's apologised for the coffee twice over, and then you let her go, and she runs.`; } },
      { id: "bed", label: "Take her to bed, gently", note: "", resolve: (s, _e, p) => { const r = act(s, p!, "slow"); return `You take her hand and lead her to your bed, slowly, giving her every chance to stop shaking on the way. ${r}`; } },
    ],
  }),
  def({
    id: "cl_desperate", severity: "minor",
    candidates: (s) => owned(s).filter((p) => p.psyche.arousal > 70 && rulesOf(s).release === "you" && read(p).devotion > 0).map((person) => ({ person })),
    weight: () => 2,
    seed: (_s, c) => `${c.person!.name} stops you in the corridor, flushed and pressing her thighs together, because she isn't allowed to touch herself and she's been wound up for days now, and she asks you, please, for permission, or failing that for you.`,
    options: [
      { id: "fuck", label: "Give her what she's asking for", note: "", resolve: (s, _e, p) => { const r = act(s, p!, usable(p!, "vaginal", "anal")); return `You take her into the nearest room and give her exactly what she asked for. ${r}`; } },
      { id: "wait", label: "Make her wait", note: "", resolve: (s, _e, p) => { const r = act(s, p!, "teasing"); return `You tell her no, and then, since you've got her there anyway, you make it a great deal worse. ${r}`; } },
      { id: "once", label: "Let her see to herself, this once", note: "", resolve: (s, _e, p) => { p!.psyche.arousal = clamp(p!.psyche.arousal - 50, 0, 100); applyTreatment(p!, { kind: "kindness", size: 2, why: "allowed to get off" }, s.arcology.week); return `You give her permission, just this once, and she thanks you three times over and is gone down the corridor before you've even finished the sentence.`; } },
    ],
  }),
  def({
    id: "cl_gluttonous", severity: "minor",
    candidates: (s) => owned(s).filter((p) => flawOf(p) === "gluttonous").map((person) => ({ person })),
    weight: () => 2,
    seed: (_s, c) => `The kitchen staff caught ${c.person!.name} in the pantry again, with her cheeks full and a cake already half gone.`,
    options: [
      { id: "punish", label: "Punish her", note: "her flaw wears", resolve: (s, _e, p) => { applyTreatment(p!, { kind: "coercion", size: 4, why: "caught stealing food" }, s.arcology.week); return `She's punished for it, and put on plain rations for a week while the kitchen staff watch her like hawks and rather enjoy doing it.`; } },
      { id: "stuff", label: "Make her eat all of it", note: "cruel", resolve: (s, _e, p) => { applyTreatment(p!, { kind: "cruelty", size: 4, why: "made to eat until she was sick" }, s.arcology.week); p!.health.health = clamp(p!.health.health - 3, -100, 100); return `You make her finish it, and then the next one after that, and she's sick in the morning.`; } },
      { id: "let", label: "Let her have it", note: "", resolve: (_s, _e, p) => { p!.bond.indulged = clamp((p!.bond.indulged ?? 0) + 8, 0, 100); p!.body.weight = clamp(p!.body.weight + 2, -100, 200); return `You tell the kitchen staff to let her have it, and ${first(p!)} takes that as a promise, which the pantry is going to find out about soon enough.`; } },
    ],
  }),
  def({
    id: "cl_mean_girls", severity: "minor",
    candidates: (s) => betweenEvents(s) && owned(s).length >= 3 ? owned(s).filter((p) => p.bond.fear > 30 || p.psyche.relaxation < -2).map((person) => ({ person })) : [],
    weight: () => 2,
    seed: (s, c) => `The other girls have turned on ${c.person!.name}, so her food gets knocked off her tray and her bed is wet when she gets to it, and ${others(s, c.person!).map(first).slice(0, 2).join(" and ")} laugh about it where she can hear them.`,
    options: [
      { id: "stop", label: "Stop it", note: "", resolve: (s, _e, p) => { applyTreatment(p!, { kind: "kindness", size: 4, why: "you stopped the others" }, s.arcology.week); for (const o of others(s, p!)) applyTreatment(o, { kind: "coercion", size: 2, why: "told to leave her alone" }, s.arcology.week); return `You tell the household it stops, and it does stop, at least anywhere you can see it, so ${first(p!)} gets to eat in peace for once.`; } },
      { id: "let", label: "Let them sort it out", note: "", resolve: (_s, _e, p) => { shove(p!.psyche, -0.8, { hard: true }); return `You let it run its course, and ${first(p!)} learns exactly where she stands in the house, which turns out not to be anywhere good.`; } },
      { id: "join", label: "Join in", note: "", resolve: (s, _e, p) => { applyTreatment(p!, { kind: "cruelty", size: 4, why: "the owner joined in" }, s.arcology.week); const r = act(s, p!, "degradation"); return `You make it worse, and the others love you for it, the way people do when the person with the power turns out to be on their side. ${r}`; } },
    ],
  }),
  def({
    id: "cl_mindbroken", severity: "minor",
    candidates: (s) => owned(s).filter((p) => p.psyche.state === "broken").map((person) => ({ person })),
    weight: () => 1.5,
    seed: (_s, c) => `${c.person!.name} is standing in the corridor in the morning, exactly where someone told her to wait last night, and it's plain that she's been standing there the whole night through.`,
    options: [
      { id: "bed", label: "Put her to bed", note: "", resolve: (s, _e, p) => { applyTreatment(p!, { kind: "kindness", size: 2, why: "put to bed" }, s.arcology.week); return `You walk her back to her bed and tell her to sleep, and she lies down and is asleep before you've even reached the door.`; } },
      { id: "use", label: "Use her where she stands", note: "", resolve: (s, _e, p) => { const r = act(s, p!, usable(p!, "vaginal", "oral")); return `She doesn't react when you start, or when you finish, or at any point afterwards. ${r}`; } },
    ],
  }),
  // The other half of the house: the women who like it, the women who sell it and are good at it,
  // and the women who've worked out that giving the owner what he likes is how you stay alive here.
  def({
    id: "cl_good_night", severity: "minor",
    candidates: (s) => owned(s).filter((p) => (/whore|public servant|glory hole|club/.test(p.assignment) || p.facility === "brothel" || p.facility === "club") && p.psyche.state !== "broken" && (experienced(p) || !["resists", "fights"].includes(stanceOf(s, p)))).map((person) => ({ person })),
    weight: (_s, c) => 3 + (experienced(c.person!) ? 2 : 0),
    seed: (_s, c) => { const p = c.person!; return `${p.name} comes in off the street at dawn still in her heels, with her makeup gone soft and a fold of notes tucked into the top of her stocking that's well over what any client was charged, and she's so pleased with herself she can hardly stand still. She had a client last night who knew exactly what he was doing, and another one after him who didn't but paid like he did, and she wants to tell you all about both of them, in detail, ${experienced(p) ? "the way a professional talks shop, with the odd boast about what she got them to pay for" : "half shy about how much she ended up liking it"}, and she's still warm from the night and keeps looking at you as if the night isn't quite over yet.`; },
    options: [
      { id: "take", label: "Take her before she showers", note: "she'll love it",
        resolve: (s, _e, p) => { const r = act(s, p!, usable(p!, "vaginal", "anal")); applyTreatment(p!, { kind: "kindness", size: 3, why: "the owner wanted her straight off the street" }, s.arcology.week); const m = s.memory[p!.id]; if (m) remember(m, { content: "I came in off the street happy and the owner wanted me before I'd even washed, and I liked that", week: s.arcology.week, importance: 5, charge: "warm" }); return `You don't let her get as far as the shower, and she laughs and kicks the heels off on the way to the bed. ${r}`; } },
      { id: "tell", label: "Have her tell it while she works on you", note: "",
        resolve: (s, _e, p) => { const r = act(s, p!, "oral"); return `You sit back and have her kneel and tell you every bit of it between mouthfuls, which she does, with relish. ${r}`; } },
      { id: "tip", label: "Let her keep the tip", note: "",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "kindness", size: 4, why: "allowed to keep her tip" }, s.arcology.week); p!.bond.indulged = clamp((p!.bond.indulged ?? 0) + 6, 0, 100); return `You tell her the tip is hers, and she kisses you on the mouth, which she's never done without being told to, and goes off to bed humming.`; } },
      { id: "back", label: "Send her back out for the morning trade", note: "+¤400, and she's tired",
        resolve: (s, _e, p) => { s.arcology.cash += 400; p!.health.energy = clamp(p!.health.energy - 20, 0, 100); return `You tell her if she's that good at it she can do the morning shift as well, and she pulls a face and goes, and she comes back at noon with another four hundred and blisters on both heels. (+¤400)`; } },
    ],
  }),
  def({
    id: "cl_angling", severity: "minor",
    candidates: (s) => owned(s).filter((p) => p.psyche.state !== "broken" && p.bond.fear >= 35 && read(p, s.memory[p.id]).devotion < 40 && !["arrogant", "bitchy", "liberated", "spiteful"].includes(flawOf(p) ?? "")).map((person) => ({ person })),
    weight: (_s, c) => 2.5 + c.person!.bond.fear / 40,
    seed: (_s, c) => `${c.person!.name} has been watching what you like, the way a frightened animal watches the hand that feeds it, and tonight she's waiting for you in your room on her knees, in exactly what you like to see a woman in, with her hair the way you like it and her eyes down, and when you come in she tells you in a soft little voice that she's been thinking about you all day and wants to be good for you. It's a performance and she isn't very good at hiding that it is, because her hands won't keep still and she keeps glancing up to see whether it's working, but she's chosen to do it, and what she wants out of it, whether that's to be safe or to be spared something or just to have you look at her as something other than a problem, is written all over her.`,
    options: [
      { id: "work", label: "Let it work", note: "she learns this is how",
        resolve: (s, _e, p) => { const r = act(s, p!, usable(p!, "vaginal", "oral")); applyTreatment(p!, { kind: "kindness", size: 4, why: "it worked when she offered herself" }, s.arcology.week); p!.bond.fear = clamp(p!.bond.fear - 6, 0, 100); const m = s.memory[p!.id]; if (m) remember(m, { content: "I put myself on my knees for the owner the way he likes and it worked, he was kind afterwards, so that's how it's done here", week: s.arcology.week, importance: 6, charge: "warm" }); return `You let her have what she came for, and a good deal more than that, and afterwards she lies very still beside you, working out what she did right so she can do it again. ${r}`; } },
      { id: "take", label: "Take it and give her nothing", note: "",
        resolve: (s, _e, p) => { const r = act(s, p!, usable(p!, "throat", "oral")); applyTreatment(p!, { kind: "coercion", size: 2, why: "offered herself and got nothing for it" }, s.arcology.week); return `You take everything she's offering and send her off afterwards without a word, and she goes back to her bed knowing she'll have to try harder next time. ${r}`; } },
      { id: "name", label: "Tell her you can see what she's doing", note: "and that it's a good start",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "recognition", size: 3, why: "the owner saw through her and liked it anyway" }, s.arcology.week); shove(p!.psyche, 0.4); return `You tell her you can see exactly what she's doing, and that it's the smartest thing she's done since she got here, and she goes red to the ears and then, for the first time, actually smiles at you.`; } },
    ],
  }),
  def({
    id: "cl_caught_touching", severity: "minor",
    candidates: (s) => owned(s).filter((p) => p.psyche.state !== "broken" && (p.psyche.arousal > 55 || p.psyche.libido > 70) && rulesOf(s).release !== "you").map((person) => ({ person })),
    weight: (_s, c) => 2 + c.person!.psyche.libido / 50,
    seed: (_s, c) => `You walk in on ${c.person!.name} in the middle of the afternoon with her hand down the front of her clothes and her eyes shut, going at it so hard she doesn't hear the door, and when she finally does see you she freezes for one second and then, instead of stopping, bites her lip and keeps going, slower, watching you.`,
    options: [
      { id: "join", label: "Finish it for her", note: "",
        resolve: (s, _e, p) => { const r = act(s, p!, usable(p!, "vaginal", "anal")); return `You push her hand out of the way and finish what she started. ${r}`; } },
      { id: "show", label: "Make her finish where you can watch", note: "",
        resolve: (s, _e, p) => { p!.psyche.arousal = clamp(p!.psyche.arousal - 50, 0, 100); applyTreatment(p!, { kind: "recognition", size: 2, why: "the owner watched her get herself off and liked it" }, s.arcology.week); return `You pull up a chair and tell her to carry on, properly, legs open, and she does, and she doesn't take her eyes off you the whole time, and when she comes she says your name.`; } },
      { id: "deny", label: "Stop her right there", note: "she'll be desperate",
        resolve: (_s, _e, p) => { p!.psyche.arousal = clamp(p!.psyche.arousal + 25, 0, 100); return `You tell her to take her hand out and keep it out until you say otherwise, and she does, with a whine, and spends the rest of the day shifting in her seat.`; } },
    ],
  }),
  def({
    id: "cl_shows_off", severity: "minor",
    candidates: (s) => owned(s).filter((p) => experienced(p) && p.psyche.state !== "broken" && stanceOf(s, p) !== "fights").map((person) => ({ person })),
    weight: () => 2.5,
    seed: (_s, c) => { const p = c.person!; return `${p.name} has decided you don't know what you've got. She was a ${p.origin.career ?? "whore"} before she was yours, and a good one, and she tells you so, leaning in the doorway with one hip out, and says there's a thing she used to do that made men's eyes roll back in their heads, that she'd bet money you've never had it done to you properly, and that she'd like to show you right now, if you'd stop pretending to work.`; },
    options: [
      { id: "show", label: "Let her show you", note: "",
        resolve: (s, _e, p) => { const r = act(s, p!, usable(p!, "throat", "oral")); applyTreatment(p!, { kind: "recognition", size: 3, why: "the owner let her show off what she's good at" }, s.arcology.week); return `You push your chair back and tell her to prove it, and she does, and she wasn't lying. ${r}`; } },
      { id: "film", label: "Film it and sell it", note: "+¤1,500 and reputation",
        resolve: (s, _e, p) => { s.arcology.cash += 1500; s.arcology.rep += 15; const r = act(s, p!, usable(p!, "vaginal", "oral")); return `You have a camera brought in and let her do it for an audience, which she plainly prefers, and the clip is all over the Free Cities by the end of the week, which pays fifteen hundred and does your name no harm at all. ${r}`; } },
      { id: "later", label: "Tell her later", note: "",
        resolve: (s, _e, p) => { applyTreatment(p!, { kind: "neglect", size: 1, why: "told later" }, s.arcology.week); return `You tell her later, and she says she'll hold you to it, and she does.`; } },
    ],
  }),
];

registerEvents(CLASSICS);

/** This week's one or two, by who they fit. Discipline first: what she did is on your desk. */
export function selectClassics(s: SaveState): PendingEvent[] {
  const week = s.arcology.week;
  const log = (s.event_log ??= {});
  const r = rng(`classics:${s.arcology.name}:${week}`);
  const waiting = new Set(s.events.map((e) => `${e.kind}:${e.person ?? ""}`));
  const pool: { d: EventDef; p: Person; w: number }[] = [];
  for (const d of CLASSICS) for (const c of d.candidates(s)) {
    const p = c.person;
    if (!p || waiting.has(`${d.id}:${p.id}`)) continue;
    if (week - (log[`${d.id}:${p.id}`] ?? -99) < (d.id === "cl_discipline" ? 1 : 8)) continue;
    pool.push({ d, p, w: d.weight(s, c) });
  }
  if (!pool.length) return [];
  const out: PendingEvent[] = [];
  const used = new Set<string>();
  // What she did is on your desk whatever else happens: up to two of those first, then the rest.
  const picks = pool.filter((x) => x.d.id === "cl_discipline").slice(0, 2);
  const want = 1 + (owned(s).length >= 4 && r.chance(0.5) ? 1 : 0);
  for (const x of picks) used.add(x.p.id);
  for (let k = 0; k < want; k++) {
    const left = pool.filter((x) => x.d.id !== "cl_discipline" && !used.has(x.p.id));
    if (!left.length) break;
    const pick = r.weighted(left, (x) => x.w);
    used.add(pick.p.id);
    picks.push(pick);
  }
  for (const pick of picks) {
    log[`${pick.d.id}:${pick.p.id}`] = week;
    out.push({
      id: `e${week}-${pick.d.id}-${pick.p.id}`, kind: pick.d.id, person: pick.p.id,
      seed: pick.d.seed(s, { person: pick.p }), options: pick.d.options.map((o) => ({ id: o.id, label: o.label, note: o.note || undefined })),
      week, severity: pick.d.severity,
    });
  }
  return out;
}
