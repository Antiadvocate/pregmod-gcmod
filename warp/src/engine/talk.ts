/**
 * ON THE LINE — talking to a rival ruler, or to the woman you put in charge of a city.
 *
 * You say what you like. The model plays the other side and reports, alongside what they said,
 * what (if anything) was agreed. The engine then checks every agreement against what is actually
 * on the table (engine/diplomacy TERMS, engine/governor GOV_ORDERS) and applies only those. The
 * conversation is kept, and every deal goes into the chronicle, so the next time you speak they
 * remember the last time.
 */
import { allowed as mayI, NOT_ALLOWED } from "./kept";
import type { SaveState } from "./types";
import { call, parseJson } from "../llm";
import { modelsAvailable } from "../config";
import { coarsen, FC_VOICE } from "./register";
import { HOUSE_STYLE, personCard } from "./prompts";
import { PLAIN_RULES, didntFollow } from "./style";
import { chronicle, chronicleBrief } from "./chronicle";
import { applyTerm, powerBrief, rulerOf, talkOf, termsFor, TALK_PER_WEEK, WARMTH_PER_WEEK } from "./diplomacy";
import { powerById, shift } from "./power";
import { lawsOf } from "./court";
import { LAW_BY_ID } from "../data/laws";
import { DOCTRINE_BY_ID } from "../data/doctrines";
import { governorBrief, governorshipOf, GOV_ORDERS } from "./governor";
import { DYNAMIC_EFFECTS } from "./dynamic";
import { remember } from "./memory";
import { clamp } from "./psyche";
import { worldBrief } from "./world";
import { weekSnapshot } from "./snapshot";
import { skill, practise } from "./player";

export interface TalkResult { ok: boolean; says: string; deals: string[]; error?: string }

function yourLaws(s: SaveState): string {
  const ls = lawsOf(s).map((x) => LAW_BY_ID[x.id]).filter(Boolean);
  return ls.length ? `YOUR LAWS (id: name: text):\n${ls.map((l) => `· ${l.id}: ${l.name}: ${l.text}`).join("\n")}` : "YOUR LAWS: none yet.";
}
function yourDoctrines(s: SaveState): string {
  const ds = Object.entries(s.arcology.doctrines).map(([id, d]) => `${id} (${DOCTRINE_BY_ID[id]?.noun ?? id}, ${Math.round(d.adoption)}%)`);
  return ds.length ? `YOUR DOCTRINES (id): ${ds.join(", ")}` : "YOUR DOCTRINES: none yet.";
}
const logText = (log: { role: string; text: string; week: number }[], you: string, them: string) =>
  log.slice(-14).map((l) => `[week ${l.week}] ${l.role === "you" ? you : them}: ${l.text}`).join("\n");

const POWER_SYSTEM = `You play the ruler of another city in Free Cities, an adult game about owning an arcology where slavery is legal. The player owns their own arcology. They are talking to you directly, by video link or in person. Answer as this ruler, in the first person, in their own voice and manner.

How you behave:
- You know exactly how strong the player is compared to you, what you think of them, and what has passed between you. A ruler facing someone who could crush them is careful. One who is stronger isn't. Insults and threats land. Flattery works on the vain, and money works on the greedy.
- You may agree to things only from TERMS YOU WOULD SIGN NOW, and only when the player has actually asked for them or offered them in what they said. Haggle if you want, refuse, make a counter-offer, ask for something in return. If the player asks for a term from TERMS YOU WILL NOT SIGN, refuse it in your own words, for the reason that's given.
- If something is agreed, say so plainly in your reply, with the numbers.
- Write one to three short paragraphs. Mostly speech, plus what you do while you say it when that matters.
- Talk like a person with interests, not a diplomat reading a communique. Mention real things: your own city's troubles, a grudge, something the player did that you heard about this week, your vice. Never say anything like "we look forward to fruitful cooperation".

${HOUSE_STYLE}

Output ONE strict JSON object and nothing else:
{"says":"what you say and do","agreed":[{"term":"term id","value":"amount, id or count if the term takes one","detail":"anything specific, short"}],"warmth":0}
"warmth" is how far this exchange moved your opinion of the player, from -5 to 5. "agreed" stays [] unless a deal was actually struck in this exchange.`;

/** Say something to a power. Mutates the save. */
export async function speakToPower(s: SaveState, id: string, said: string): Promise<TalkResult> {
  const p = powerById(s, id);
  if (!p) return { ok: false, says: "", deals: [], error: "no such power" };
  if (!mayI(s, "calls")) return { ok: false, says: "", deals: [], error: NOT_ALLOWED.calls(s.people[s.player.owned_by!]?.name ?? "She") };
  if (!modelsAvailable()) return { ok: false, says: "", deals: [], error: "Talking needs a model. Set one in Settings." };
  const talk = talkOf(s, id);
  const week = s.arcology.week;
  if (!talk.used || talk.used.week !== week) talk.used = { week, n: 0, warmth: 0 };
  if (talk.used.n >= TALK_PER_WEEK) return { ok: false, says: "", deals: [], error: "They've stopped taking your calls this week. Try again next week." };
  const ruler = rulerOf(s, p);
  const terms = termsFor(s, p);
  const open = terms.filter((t) => !t.why).map((t) => `· ${t.id}: ${t.term.label}. Value: ${t.term.value}.${t.cap !== undefined ? ` At most ${t.cap.toLocaleString()}.` : ""}`);
  const shut = terms.filter((t) => t.why).map((t) => `· ${t.id}: ${t.term.label}. Not now: ${t.why}.`);
  const res = await call({
    system: `${POWER_SYSTEM}\n\n${FC_VOICE}`,
    user: [
      powerBrief(s, p),
      chronicleBrief(s, [`place:${id}`], 10),
      weekSnapshot(s),
      `THE PLAYER: owner of ${s.arcology.name}, population ${s.arcology.population.toLocaleString()}, prosperity ${Math.round(s.arcology.prosperity)}, reputation ${Math.round(s.arcology.rep)}, cash ¤${Math.round(s.arcology.cash).toLocaleString()}.`,
      yourLaws(s), yourDoctrines(s),
      `THE WORLD: ${worldBrief(s).replace(/\n/g, " ")}`,
      `TERMS YOU WOULD SIGN NOW:\n${open.join("\n") || "· none"}`,
      `TERMS YOU WILL NOT SIGN:\n${shut.join("\n") || "· none"}`,
      talk.log.length ? `THE CONVERSATION SO FAR:\n${logText(talk.log, "the player", ruler.name)}` : `This is the first time you've spoken directly.`,
      `THE PLAYER SAYS NOW: ${said}`,
      didntFollow(said),
      PLAIN_RULES,
    ].filter(Boolean).join("\n\n"),
    model: s.models.narrator_model,
    fallback: s.models.fallback_model,
    json: true,
    maxTokens: 900,
    temperature: 0.85,
  });
  if (!res.ok) return { ok: false, says: "", deals: [], error: res.error || "no answer" };
  const out = parseJson<{ says?: string; agreed?: { term?: string; value?: string | number; detail?: string }[]; warmth?: number }>(res.text);
  if (!out?.says) return { ok: false, says: "", deals: [], error: "the answer came back garbled" };
  const says = coarsen(String(out.says)).slice(0, 2400);
  talk.used.n++;
  talk.log.push({ role: "you", text: said.slice(0, 600), week }, { role: "them", text: says, week });
  if (talk.log.length > 60) talk.log.splice(0, talk.log.length - 60);

  // A persuasive owner gets a little more out of every call, and loses a little less on a bad one.
  const charm = skill.charisma(s);
  const raw = Math.round(Number(out.warmth) || 0);
  const warmth = clamp(raw > 0 ? raw + Math.round(charm * 2) : raw < 0 ? Math.min(0, raw + Math.round(charm * 1.5)) : 0, -5, 5);
  practise(s, "charisma", 0.4);
  const room = WARMTH_PER_WEEK + Math.round(charm * 4) - Math.abs(talk.used.warmth);
  const by = Math.sign(warmth) * Math.min(Math.abs(warmth), Math.max(0, room));
  if (by) { shift(s, id, by); talk.used.warmth += by; }
  const deals: string[] = [];
  for (const a of (out.agreed ?? []).slice(0, 3)) {
    if (!a?.term) continue;
    const line = applyTerm(s, id, String(a.term), a.value, String(a.detail ?? ""));
    if (line) deals.push(line);
  }
  if (!deals.length && Math.abs(by) >= 3) chronicle(s, { keys: [`place:${id}`], text: `You spoke to ${ruler.name} of ${p.name}. ${by > 0 ? "It went well." : "It went badly."} You said: "${said.slice(0, 120)}"` });
  return { ok: true, says, deals };
}

export const GOV_VOICE = `WHO SHE IS TO THE OWNER. She is the owner's slave, whatever else she's become out there. Governing a city doesn't change that, any more than a nicer room would, because the owner put her there with a word and can drag her back in chains with another, and the guards in her own city obey the owner over her. Her power runs over the people of that city and stops dead at the owner. She talks to the owner the way her card says she does, going by SHE CALLS YOU and THE POWER BETWEEN YOU and by how devoted and how frightened of them she is, so a frightened one is careful and terribly eager to please, a devoted one is proud when she's done well for them and anxious when she hasn't, and a defiant one pushes, though she knows exactly what pushing can cost her. Only if THE POWER BETWEEN YOU says she leads does she talk to the owner as anything other than her owner.

WHEN THE OWNER IS DISPLEASED. If the owner threatens her, or criticises her, or punishes her, it lands, because she's scared of losing the city and of being brought home, of the cells, and of whatever they've done to her before, so she apologises or explains or begs or promises or simply breaks down, whichever of those she's the sort to do, and whichever it is, she never shrugs it off.

HOW SHE TALKS ABOUT HER CITY. She talks about it the way a woman talks about her own week, rather than like an official filing a report, telling the owner one or two things that actually happened, with names, and what was said and what she did about it, what she's afraid of and what she's proud of and what she needs. She's exactly as good at running the place as her card and HOW SHE RUNS IT say she is, so if she's out of her depth it comes out in excuses and in blaming other people and in being proud of something stupid, if she's ruthless it comes out in what she did to somebody, and if she's soft, people walk all over her and she tells you about it. If she needs something, she asks for it the way a slave asks her owner for something, which is not at all the way one colleague asks another. Something like this, in HER voice and with whatever she really calls the owner: "Master, I'm sorry, it's the docks again. Tomas, the dock boss, spat at my feet on Tuesday in front of everyone, so I had him kneel on the pier for the whole shift change, and now the crews won't load anything until I apologise, and I won't, not to him. But three ships are rotting at the pier and it's my fault. Please, could you spare me some soldiers, just so they see whose city it is?"`;

const GOV_SYSTEM = `You play one of the player's slaves in Free Cities, an adult game about owning an arcology where slavery is legal. The player put her in charge of another city, and she runs it for them. She's completely loyal to the player, and the city is theirs through her, but she runs it as herself. Her personality, her tastes and her flaws are all over how that city is run now. The player is talking to her, by video link or on a visit. Write her side of it.

How she behaves:
- Her card is fact. Her voice, what she calls the player, and THE POWER BETWEEN YOU on her card decide how she talks to them. She has power over thousands of people now. It shows in how she talks ABOUT them. It never shows in how she talks to the player, who owns her.
- Answer what the player actually said first. Then, if it fits, bring up what's really going on there, from WHAT'S GOING WRONG and PEOPLE SHE DEALS WITH. Don't repeat her last letter.
- When the player orders something, she does it if it is in ORDERS, and says so.
- When the player wants someone in her city killed, ruined, thrown out, locked up or bought off, that is deal_with, with their full name from PEOPLE SHE DEALS WITH, and it gets done. She has the owner's soldiers and the owner's name behind her, and nobody in her city is out of her reach. She can be scared, squeamish, sloppy or delighted about it, as her card says, but she never agrees and then lets it drop. Nobody she was told to deal with turns up again as if nothing happened. If she's soft she might plead for him first, but if the player says to do it anyway, she does it. If the player sends help through the support_ orders, record it. If the player is kind or cruel to her, that's a treatment, where a threat counts as coercion and a punishment counts as cruelty. If the player has her brought home, locked up or replaced, that's the order (recall or imprison), and you write her reaction to it.
- Write one to three short paragraphs, mostly of what she says, in her own speech.

${GOV_VOICE}

${HOUSE_STYLE}

Output ONE strict JSON object and nothing else:
{"says":"what she says and does","orders":[{"order":"order id","value":"if it takes one"}],"treatment":[{"effect":"kindness|cruelty|coercion|recognition|promise_kept|promise_broken|arouse|dominion_up|dominion_down","value":1}],"memory":"one line in her words of what she'll remember from this, or empty"}
"orders" is [] unless the player actually gave her an order she's carrying out, or promised help that's in ORDERS. For deal_with, the value is "Full Name: kill", or ruin, exile, jail or buy in place of kill.`;

/** Say something to a governor. Mutates the save. */
export async function speakToGovernor(s: SaveState, placeId: string, said: string): Promise<TalkResult> {
  const g = governorshipOf(s, placeId);
  const p = g ? s.people[g.person] : undefined;
  if (!g || !p) return { ok: false, says: "", deals: [], error: "nobody is governing there" };
  if (!mayI(s, "calls")) return { ok: false, says: "", deals: [], error: NOT_ALLOWED.calls(s.people[s.player.owned_by!]?.name ?? "She") };
  if (!modelsAvailable()) return { ok: false, says: "", deals: [], error: "Talking needs a model. Set one in Settings." };
  const week = s.arcology.week;
  if (!g.used || g.used.week !== week) g.used = { week, n: 0 };
  if (g.used.n >= TALK_PER_WEEK + 4) return { ok: false, says: "", deals: [], error: `${p.name} has a city to run. Call again next week.` };
  const orders = Object.entries(GOV_ORDERS).map(([id, o]) => `· ${id}: ${o.note}`);
  const res = await call({
    system: `${GOV_SYSTEM}\n\n${FC_VOICE}`,
    user: [
      personCard(s, p, said),
      governorBrief(s, g),
      chronicleBrief(s, [`gov:${placeId}`, p.id], 10),
      weekSnapshot(s),
      yourLaws(s),
      `ORDERS SHE CAN CARRY OUT:\n${orders.join("\n")}`,
      g.talk.length ? `THE CONVERSATION SO FAR, which is here for what was said rather than as a model of how to say it, and if she spoke to the owner as an equal anywhere in it, that was a slip she doesn't repeat now:\n${logText(g.talk, "the player", p.name)}` : "",
      `THE PLAYER SAYS NOW: ${said}`,
      didntFollow(said),
      PLAIN_RULES,
    ].filter(Boolean).join("\n\n"),
    model: s.models.narrator_model,
    fallback: s.models.fallback_model,
    json: true,
    maxTokens: 900,
    temperature: 0.9,
  });
  if (!res.ok) return { ok: false, says: "", deals: [], error: res.error || "no answer" };
  const out = parseJson<{ says?: string; orders?: { order?: string; value?: string | number }[]; treatment?: { effect?: string; value?: number }[]; memory?: string }>(res.text);
  if (!out?.says) return { ok: false, says: "", deals: [], error: "the answer came back garbled" };
  const says = coarsen(String(out.says)).slice(0, 2400);
  g.used.n++;
  // You called. That's what she needed, if that's what she needed.
  g.last_heard = week;
  for (const x of g.problems ?? []) if (x.kind === "her") x.severity -= 4;
  g.problems = (g.problems ?? []).filter((x) => x.severity > 0);
  g.talk.push({ role: "you", text: said.slice(0, 600), week }, { role: "her", text: says, week });
  if (g.talk.length > 60) g.talk.splice(0, g.talk.length - 60);
  const deals: string[] = [];
  for (const o of (out.orders ?? []).slice(0, 3)) {
    const def = o?.order ? GOV_ORDERS[String(o.order)] : undefined;
    if (!def) continue;
    const line = def.run(s, g, p, o.value);
    if (line) { deals.push(line); chronicle(s, { keys: [`gov:${placeId}`, p.id], title: "an order", text: `You told ${p.name}: "${said.slice(0, 100)}". ${line}` }); }
    if (o.order === "recall" || o.order === "imprison") break;
  }
  const allowed = new Set(["kindness", "cruelty", "coercion", "recognition", "promise_kept", "promise_broken", "arouse", "dominion_up", "dominion_down"]);
  for (const t of (out.treatment ?? []).slice(0, 2)) {
    if (!t?.effect || !allowed.has(String(t.effect))) continue;
    DYNAMIC_EFFECTS[String(t.effect)].run(s, p, clamp(Number(t.value) || 4, 1, 8));
  }
  const mem = s.memory[p.id];
  if (mem && out.memory && String(out.memory).trim()) remember(mem, { content: coarsen(String(out.memory)).slice(0, 240), week, importance: 6, charge: "warm" });
  return { ok: true, says, deals };
}
