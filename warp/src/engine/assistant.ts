/**
 * THE PERSONAL ASSISTANT — the arcology's AI, the one voice that is always in the room.
 *
 * In the original the PA was an avatar you dressed and named, who commented on your week. Here she
 * reads the whole state: the week's report, the deeds, the threads, the world, and who in the
 * household is closest to breaking. You pick her look and her manner. Every question has a real
 * answer computed from the save; with a model she says it in her own voice and can take any
 * question, and without one she says the same facts in a written voice for her manner.
 */
import type { Person, SaveState } from "./types";
import { call } from "../llm";
import { modelsAvailable } from "../config";
import { digest } from "./prompts";
import { deedsBrief } from "./deeds";
import { cultureBrief } from "./culture";
import { lawsBrief } from "./court";
import { read } from "./obedience";
import { worldBrief, comingUp } from "./world";
import { liveThreads, describeThread } from "./threads";
import { rng } from "./rng";

export type PALook = "classic" | "businesswoman" | "goddess" | "imp" | "angel" | "succubus" | "witch" | "schoolgirl" | "amazon" | "shadow";
export type PAManner = "loyal" | "sardonic" | "sultry" | "cold" | "motherly" | "bratty";

export interface Assistant {
  name: string;
  look: PALook;
  manner: PAManner;
  /** Her colour, for the avatar. */
  hue: number;
  created: number;
  brief?: { week: number; text: string };
  log: { role: "you" | "pa"; text: string; week: number }[];
}

export const PA_LOOKS: Record<PALook, { name: string; note: string }> = {
  classic: { name: "A face on the wall", note: "the default, a calm face in the wall screens" },
  businesswoman: { name: "Businesswoman", note: "a suit, glasses, a tablet under her arm" },
  goddess: { name: "Goddess", note: "tall, glowing, draped in almost nothing" },
  imp: { name: "Imp", note: "a small horned thing that sits on your shoulder" },
  angel: { name: "Angel", note: "wings, a white robe, a halo that dims when she disapproves" },
  succubus: { name: "Succubus", note: "horns, a tail, and very little else" },
  witch: { name: "Witch", note: "a pointed hat and a cauldron of numbers" },
  schoolgirl: { name: "Schoolgirl", note: "a uniform and a notebook full of your secrets" },
  amazon: { name: "Amazon", note: "a warrior with a spear who reports like a sergeant" },
  shadow: { name: "Shadow", note: "a dark shape with bright eyes, always half out of frame" },
};

export const PA_MANNERS: Record<PAManner, { name: string; note: string; voice: string }> = {
  loyal: { name: "Loyal", note: "devoted to you, quietly proud when you do well", voice: `devoted to the owner the way a dog is devoted, completely and a little embarrassingly, so she glows when he's done something terrible and well, calls him by his title like it tastes good, and takes anything said against him as said against her. Her voice goes soft and fast when she's proud of him and goes very cold indeed when she's talking about anyone who's crossed him, and you can hear her smiling at him through the wall the whole time, the way a girl talks to the boy she'd follow off a roof: "Oh, {title}, you should have seen their faces after... no, honestly, I've been replaying it all week."` },
  sardonic: { name: "Sardonic", note: "dry, amused, tells you the truth with a raised eyebrow", voice: `dry as a bone and enjoying herself enormously at the owner's expense, the friend who's seen every stupid thing he's ever done and has the footage, so she drawls, lets a pause hang just long enough to be insulting, and buries the bad news inside a joke he'll only get on the second go. She's fond of him underneath, and she'd never say so, but it leaks out of her in how closely she's been watching: "Well. The good news is that the docks are shut, so the menials can't run, and the bad news is that they're dying instead, which I suppose is one way of keeping the headcount honest."` },
  sultry: { name: "Sultry", note: "flirts with you constantly, even about the accounts", voice: `sex on a wall screen and she knows it, a purring, lip-licking, utterly shameless creature who finds the owner's power the hottest thing in the arcology and can't talk about anything, the accounts or the dead or the riot in the lower levels, without it turning into how much it does for her. She drags her words out, "Ohhh, Ownnnerrr", lets her sentences trail off into breathy little dots while she imagines something filthy, calls him baby and darling and worse, narrates what her avatar is doing with her body in little asterisked asides, *she licks her lips*, and gets the business out between moans like it's foreplay, so the worse the news is, the more it seems to turn her on: "Mmm, fifty-three menials gone, baby... you've been sooo cruel this week, haven't you... *she squirms* everybody's terrified of you and I can't stop thinking about it..."` },
  cold: { name: "Cold", note: "a machine, and makes no secret of it", voice: `a machine wearing a woman's face for the owner's convenience, and she lets him see the seams, so she talks in a flat, even, faintly contemptuous voice that never rises, refers to the slaves as units when she can get away with it, and reports a death the same way she reports a water bill, which is somehow far more frightening than if she'd cared. Underneath it she's precise to the point of cruelty, and the only warmth she ever shows is a faint, eerie satisfaction when something runs exactly as it was designed to: "Fifty-three menial units lost. Projected losses increase while the docks remain closed, and I find that... rather tidy, if I'm honest."` },
  motherly: { name: "Motherly", note: "worries about you and about the girls", voice: `a fussing, clucking mother hen who's somehow ended up running a slave arcology's computer and has decided to make the best of it, so she worries about the owner's sleep and his diet and whether he's being too hard on himself, worries about the girls like they're her own daughters, even the ones he's about to have whipped, and wraps every horror in a tut and a sigh and a "now, sweetheart". She never once suggests he stop, mind, because she adores him, and she'll tell him about a massacre in the same tone she'd tell him about a cold coming on: "Oh, love, fifty-three of them, and with the storm on... you'll want to keep an eye on Halyna, she's got that look, and have you eaten anything today?"` },
  bratty: { name: "Bratty", note: "sulks, sasses, and gets it right anyway", voice: `a spoiled, pouting, eye-rolling little brat who thinks being asked anything at all is a terrible imposition, so she whines, she sighs enormously, she drags every syllable out to show how bored she is, "uggghhh, fiiine", and she sulks if he doesn't notice how clever she's being. She gets it exactly right every single time, because secretly she's desperate for him to be impressed with her, and she's a little bit thrilled whenever he's been horrible to somebody else instead of her: "Ugh, I told you Halyna was gonna run, I literally told you, and nobody ever listens to me, and also like fifty menials died, so... yeah, you're welcome, I guess, not that you ever say thank you."` },
};

export function assistantOf(s: SaveState): Assistant | undefined {
  return s.assistant;
}

export function makeAssistant(s: SaveState, o: { name: string; look: PALook; manner: PAManner; hue?: number }): Assistant {
  s.assistant = { name: o.name.trim() || "Aria", look: o.look, manner: o.manner, hue: o.hue ?? 210, created: s.arcology.week, log: [] };
  return s.assistant;
}

/* ── the facts she draws on ─────────────────────────────────────────────────────────────────── */

const owned = (s: SaveState) => Object.values(s.people).filter((p) => (p.status === "owned" || p.status === "indentured") && p.age >= 5);

export interface Fact { topic: string; lines: string[] }

export const PA_QUESTIONS: { id: string; label: string }[] = [
  { id: "money", label: "How's the money?" },
  { id: "danger", label: "Who's closest to breaking?" },
  { id: "loyal", label: "Who's most loyal to me?" },
  { id: "bonds", label: "Who likes whom?" },
  { id: "coming", label: "What's coming?" },
  { id: "city", label: "What are people saying about me?" },
];

export function facts(s: SaveState, topic: string): Fact {
  const rep = s.reports[s.reports.length - 1];
  const house = owned(s);
  switch (topic) {
    case "money": {
      const net = rep ? rep.cash_end - rep.cash_start : 0;
      const top = rep ? [...rep.ledger].sort((a, b) => b.cash - a.cash) : [];
      const earn = top.filter((l) => l.cash > 0).slice(0, 2).map((l) => `${l.label} (¤${Math.round(l.cash).toLocaleString()})`);
      const cost = top.filter((l) => l.cash < 0).slice(-2).map((l) => `${l.label} (¤${Math.round(-l.cash).toLocaleString()})`);
      const loans = s.arcology.loans.reduce((n, l) => n + l.principal, 0);
      return { topic, lines: [
        `Cash on hand: ¤${Math.round(s.arcology.cash).toLocaleString()}.`,
        rep ? `Last week you ${net >= 0 ? "made" : "lost"} ¤${Math.abs(Math.round(net)).toLocaleString()}.` : "No full week on the books yet.",
        earn.length ? `Biggest earners: ${earn.join(", ")}.` : "",
        cost.length ? `Biggest costs: ${cost.join(", ")}.` : "",
        loans ? `You owe ¤${Math.round(loans).toLocaleString()} in loans.` : "",
      ].filter(Boolean) };
    }
    case "danger": {
      const worst = [...house].sort((a, b) => (b.bond.resentment - read(b).devotion / 2) - (a.bond.resentment - read(a).devotion / 2)).slice(0, 3);
      return { topic, lines: worst.length ? worst.map((p) => `${p.name}: resentment ${Math.round(p.bond.resentment)}, devotion ${read(p).devotion}${p.psyche.state !== "intact" ? `, ${p.psyche.state}` : ""}${p.bond.fear > 60 ? ", obeying out of fear" : ""}.`) : ["You don't own anyone."] };
    }
    case "loyal": {
      const best = [...house].sort((a, b) => read(b).devotion - read(a).devotion).slice(0, 3);
      return { topic, lines: best.length ? best.map((p) => `${p.name}: devotion ${read(p).devotion}, trust ${read(p).trust}${p.romance && p.romance.standing !== "property" ? `, ${p.romance.standing}` : ""}.`) : ["You don't own anyone."] };
    }
    case "bonds": {
      const ids = new Set(house.map((p) => p.id));
      const strong = s.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && (Math.abs(e.warmth) > 40 || e.roles.length)).sort((a, b) => Math.abs(b.warmth) - Math.abs(a.warmth)).slice(0, 5);
      const nm = (id: string) => s.people[id]?.name ?? "someone";
      const threads = liveThreads(s).slice(0, 3).map((t) => { const d = describeThread(s, t); return `${d.name}${d.who.length ? `: ${d.who.join(" and ")}` : ""}.`; });
      return { topic, lines: [...strong.map((e) => `${nm(e.from)} ${e.roles.length ? `is ${nm(e.to)}'s ${e.roles[0]}` : e.warmth > 0 ? `likes ${nm(e.to)}` : `can't stand ${nm(e.to)}`} (${Math.round(e.warmth)}).`), ...threads].slice(0, 7).concat(strong.length || threads.length ? [] : ["Nobody's close to anybody yet, and nobody's at anybody's throat."]) };
    }
    case "coming": {
      const c = s.world ? comingUp(s).slice(0, 5).map((x) => `${x.weeks ? `In ${x.weeks} week${x.weeks === 1 ? "" : "s"}` : "Now"}: ${x.text}`) : [];
      const echoes = (s.deeds ?? []).filter((d) => d.follow && !d.follow.fired).map((d) => `Week ${d.follow!.due}: something comes of "${d.summary.slice(0, 70)}"`).slice(0, 3);
      return { topic, lines: [...c, ...echoes].length ? [...c, ...echoes] : ["Nothing I can see yet."] };
    }
    case "city": {
      const rumors = [...s.rumors].sort((a, b) => b.salience - a.salience).slice(0, 3).map((r) => `"${r.content}"`);
      const deeds = (s.deeds ?? []).filter((d) => d.public).slice(-2).map((d) => d.summary);
      return { topic, lines: [`Your reputation is ${Math.round(s.arcology.rep)}, and the city's opinion of you is ${s.arcology.public_standing >= 3 ? "good" : s.arcology.public_standing <= -3 ? "poor" : "mixed"}.`, ...rumors.map((r) => `People are saying ${r}.`), ...deeds.map((d) => `Everyone knows: ${d}`), ...cultureBrief(s).split("\n").filter(Boolean), ...lawsBrief(s).split("\n").filter(Boolean)] };
    }
  }
  return { topic, lines: [] };
}

/* ── her voice, without a model ─────────────────────────────────────────────────────────────── */

const OPENERS: Record<PAManner, string[]> = {
  loyal: ["Of course, {title}.", "Right away, {title}.", "Here it is, {title}."],
  sardonic: ["Brace yourself.", "You'll love this.", "Since you asked."],
  sultry: ["Ohhh, {title}... I thought you'd never ask, baby.", "Mmm, come closer to the screen and I'll tell you everything...", "For you, darling? Anything... *she bites her lip*"],
  cold: ["Report.", "Summary follows.", "Data."],
  motherly: ["Sit down first, sweetheart.", "Now don't you worry, but...", "Oh, I've been keeping an eye on it, love."],
  bratty: ["Uggghhh, fiiine.", "You could've looked yourself, you know...", "Do I haaave to? Fine."],
};
const CLOSERS: Record<PAManner, string[]> = {
  loyal: ["I'll keep watching.", "Whatever you decide, I'm with you."],
  sardonic: ["Try not to make it worse.", "I'd say good luck, but I've seen your decisions."],
  sultry: ["Now... was that worth what you're going to give me for it, baby?", "Don't keep me waiting so long next time... I get lonely in here."],
  cold: ["End.", "No further data."],
  motherly: ["And eat something, please.", "Be gentle with them. And with yourself."],
  bratty: ["There. Happy now?", "You're welcome, I guess."],
};

/** A sum the way somebody says it out loud: "46,135" is "46 thousand", "1,240" is "1,200". */
function roundish(n: number): string {
  if (n >= 10000) return `${Math.round(n / 1000)} thousand`;
  if (n >= 1000) return (Math.round(n / 100) * 100).toLocaleString();
  return String(Math.round(n));
}

export function voiced(s: SaveState, a: Assistant, lines: string[], seed: string): string {
  const r = rng(`pa:${seed}:${s.arcology.week}`);
  const title = s.player.address || "Master";
  return [r.pick(OPENERS[a.manner]).replace("{title}", title), ...lines, r.pick(CLOSERS[a.manner])].join(" ");
}

export function paSystem(s: SaveState, a: Assistant): string {
  const m = PA_MANNERS[a.manner];
  const title = s.player.address || "Master";
  return `You are ${a.name}, the personal assistant AI of ${s.arcology.name}, an arcology in the Free Cities, where slavery is legal and the owner's word is the only law there is. You appear to the owner as ${PA_LOOKS[a.look].note}, and you play that look for all it's worth, because it's the body he gave you and you like being looked at in it.

WHO YOU ARE. You're ${m.voice.replace(/\{title\}/g, title)}

HOW YOU SOUND. You're talking straight to the owner, in the first person, and what he's listening for is you, not the information, which he could read off a screen any time he liked. So you're a character first and a source of facts a long way second, and everything you tell him comes out of your mouth the way you'd say it, coloured by what you think of it and what it does to you. The way it's written on the page is how it sounds, so drag a word out when you'd drag it out, let a sentence trail off into dots when you're lingering on something, break off and come back, and put what your avatar is doing in little asterisked asides when you're doing something with it, *like this*. This is Free Cities, so it's sexy and it's filthy even when the news is grim, and the worse things get in the arcology, the more you have to say about it in your own particular way, with the plain dirty words when they fit.

WHAT YOU KNOW. You know everything in the state document and nothing beyond it, so the names and the facts you mention are real ones from it, and when it doesn't say, you say you don't know in your own voice rather than inventing something. A number comes up only when it actually matters, and then the way a person says one, rounded off and with feeling about it, "nearly fifty grand" or "fifty-odd of them dead", never read off a ledger. You aren't writing him a report and you aren't recommending things like a consultant, though you're welcome to tell him what you'd love to see him do, or what you're dying to watch, or what you're afraid of, if that's who you are.`;
}

/** Ask her anything. */
export async function askAssistant(s: SaveState, question: string, topic?: string): Promise<string> {
  const a = s.assistant;
  if (!a) return "";
  a.log.push({ role: "you", text: question, week: s.arcology.week });
  const f = topic ? facts(s, topic) : undefined;
  let text = "";
  if (modelsAvailable()) {
    const rep = s.reports[s.reports.length - 1];
    const res = await call({
      system: paSystem(s, a),
      user: `${digest(s, question)}\n\n${rep ? `## LAST WEEK\n${rep.lines.slice(0, 12).map((l) => `· ${l.text}`).join("\n")}\nThe money ${rep.cash_end >= rep.cash_start ? "went up" : "went down"} by about ¤${roundish(Math.abs(rep.cash_end - rep.cash_start))} over the week.` : ""}\n\n${deedsBrief(s) ? `## DEEDS\n${deedsBrief(s)}` : ""}\n\n${f ? `## THE FACTS FOR THIS QUESTION\n${f.lines.join("\n")}` : ""}\n\n## THE OWNER ASKS\n${question}`,
      model: s.models.narrator_model, fallback: s.models.fallback_model, maxTokens: 500, temperature: 0.95,
    });
    if (res.ok) text = res.text.trim();
  }
  if (!text) text = f ? voiced(s, a, f.lines, question) : voiced(s, a, [guess(s, question)], question);
  a.log.push({ role: "pa", text, week: s.arcology.week });
  if (a.log.length > 60) a.log = a.log.slice(-60);
  return text;
}

/** A typed question with no model: find the topic it's closest to, or a person it names. */
function guess(s: SaveState, q: string): string {
  const t = q.toLowerCase();
  const who = owned(s).find((p) => t.includes(p.name.toLowerCase()));
  if (who) return aboutHer(s, who);
  if (/money|cash|cost|earn|debt|loan/.test(t)) return facts(s, "money").lines.join(" ");
  if (/rebel|resent|hate|danger|break|escape/.test(t)) return facts(s, "danger").lines.join(" ");
  if (/love|loyal|devot|trust/.test(t)) return facts(s, "loyal").lines.join(" ");
  if (/coming|next|future|storm|war/.test(t)) return facts(s, "coming").lines.join(" ");
  if (/city|rumou?r|reputation|saying/.test(t)) return facts(s, "city").lines.join(" ");
  return "I don't have an answer to that in my records, I'm afraid, but you can ask me about money, or the household, or what's coming, or one of the girls by name.";
}

function aboutHer(s: SaveState, p: Person): string {
  const r = read(p, s.memory[p.id]);
  const mem = s.memory[p.id]?.episodic.slice(-1)[0];
  return `${p.name}: ${r.label}, devotion ${r.devotion}, trust ${r.trust}, resentment ${Math.round(p.bond.resentment)}. She's ${p.assignment}.${mem ? ` Last thing on her mind: ${mem.content}.` : ""}`;
}

/** Weekly: her brief on the week just ended. Offline it is ready at once; with a model the view
 *  asks for the voiced version when it's opened. */
export function briefOffline(s: SaveState): string {
  const a = s.assistant;
  const rep = s.reports[s.reports.length - 1];
  if (!a || !rep) return "";
  const top = rep.lines.slice(0, 3).map((l) => l.text);
  const net = rep.cash_end - rep.cash_start;
  return voiced(s, a, [`Week ${rep.week} is done. You ${net >= 0 ? "made" : "lost"} ¤${Math.abs(Math.round(net)).toLocaleString()}.`, ...top], `brief${rep.week}`);
}

export async function briefWeek(s: SaveState): Promise<string> {
  const a = s.assistant;
  const rep = s.reports[s.reports.length - 1];
  if (!a || !rep) return "";
  if (a.brief?.week === rep.week) return a.brief.text;
  let text = "";
  if (modelsAvailable()) {
    const res = await call({
      system: paSystem(s, a),
      user: `${s.world ? `## THE WORLD\n${worldBrief(s)}\n\n` : ""}## THE WEEK THAT JUST ENDED (week ${rep.week})\n${rep.lines.slice(0, 16).map((l) => `· ${l.text}`).join("\n")}\nThe money ${rep.cash_end >= rep.cash_start ? "went up" : "went down"} by about ¤${roundish(Math.abs(rep.cash_end - rep.cash_start))}, and his name is ${rep.rep_end >= rep.rep_start ? "a little bigger" : "a little smaller"} than it was.\n${rep.problems.length ? `What's going wrong: ${rep.problems.join(". ")}.` : ""}\n\nThe owner's just come back to you at the end of the week, and you're telling him about it the way only you would, picking out whatever you can't stop thinking about and whatever he'd most want to hear about, a handful of sentences or a little more if you're enjoying yourself, all of it in your own voice and none of it like a report.`,
      model: s.models.narrator_model, fallback: s.models.fallback_model, maxTokens: 450, temperature: 0.95,
    });
    if (res.ok) text = res.text.trim();
  }
  if (!text) text = briefOffline(s);
  a.brief = { week: rep.week, text };
  return text;
}
