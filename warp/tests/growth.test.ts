/**
 * WHO SHE HAS BECOME — a woman who has lived through something since she was last read is written
 * again as who she is now, her new self leads her card, and she isn't read again for weeks.
 */
import { check } from "./harness.ts";

const store: Record<string, string> = {};
const g = globalThis as unknown as Record<string, unknown>;
const hadLS = "localStorage" in g, oldLS = g.localStorage, oldFetch = g.fetch, hadLoc = "location" in g, oldLoc = g.location;
g.localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } };
if (!hadLoc) g.location = { origin: "http://test" };
const { setApiKey } = await import("../src/config.ts");
const { newGame } = await import("../src/engine/state.ts");
const { dueToGrow, growPersona } = await import("../src/engine/growth.ts");
const { personCard } = await import("../src/engine/prompts.ts");
const { remember } = await import("../src/engine/memory.ts");
setApiKey("sk-test");

let asked = "";
g.fetch = async (_u: string, init: { body: string }) => {
  asked = JSON.parse(init.body).messages[1].content;
  const out = {
    core_traits: ["calls the owner's cock 'the little thing' to his face and means it", "fixes anything that rattles and lectures you on the tolerances"],
    speech_pattern: "dry, blunt, amused",
    voice: { diction: "engineer's words for bodies", syntax: "short", rhythm: "flat, then a laugh", tics: ["says 'tolerance' about everything", "swears 'kurva' when she cums"], never_says: ["sorry"], agenda: "to be served", example_lines: ["Out of spec again, little thing.", "Kneel. Mouth. Now."] },
    life_history: "Arrived braced in week 1. Courted publicly in week 31. Carried at the Feast of Soles.",
    signature: "She measures the owner's mouth with her cock like she's checking a weld.",
  };
  return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(out) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 });
};

const s = newGame({ seed: "grow", starting_slaves: 3 } as never);
s.models.forge_model = "test/model";
const p = Object.values(s.people).find((x) => x.status === "owned")!;
p.persona.voice = { diction: "says 'like' a lot", tics: ["says 'honestly'"], example_lines: ["I mean, it's just..."] };
p.economics.weeks_owned = 20;
p.persona.exchanges = [{ you: "How are you?", her: "Fine." }];
s.arcology.week = 30;
check("nobody is read again for nothing", !dueToGrow(s).includes(p));
remember(s.memory[p.id], { content: "courted in front of the whole arcology", week: 25, importance: 10, core: true });
remember(s.memory[p.id], { content: "carried at the front of the Feast of Soles", week: 27, importance: 9 });
check("after big things happen to her, she's due", dueToGrow(s)[0] === p);
const ok = await growPersona(s, p);
check("she's written again", ok && p.persona.voice?.tics?.[0] === "says 'tolerance' about everything" && p.persona.grown_week === 30);
check("the old fillers are gone, not added to", !JSON.stringify(p.persona.voice).includes("honestly"));
check("she was read from what happened to her", asked.includes("Feast of Soles") && asked.includes("WHO SHE WAS WHEN SHE ARRIVED"));
const card = personCard(s, p, "");
check("who she's become leads her card", card.indexOf("ONLY HER") < card.indexOf("BODY:") && card.includes("WHO SHE HAS BECOME HERE: Arrived braced"));
check("and she isn't read again next week", !dueToGrow(s).includes(p));

// What the player set stays set, and the rest grows a trait at a time.
{
  const { markSet, growTraits, releaseSet } = await import("../src/engine/locks.ts");
  const { unsoften } = await import("../src/engine/soft.ts");
  const q = Object.values(s.people).find((x) => x.status === "owned" && x.id !== p.id)!;
  q.persona.voice = { diction: "plain", example_lines: ["Yes."] };
  q.persona.core_traits = ["blushes when she's praised", "hums while she cleans", "keeps a list of every kindness"];
  q.persona.signature = "She thanks the owner for everything, gently.";
  q.persona.life_history = "Arrived in week 1.";
  q.persona.portrait = "An old portrait of somebody else entirely.";
  for (const k of ["core_traits", "signature", "life_history"]) markSet(q, k);
  check("editing her traits throws out the portrait that stood in for them", !q.persona.portrait);
  const set = JSON.stringify([q.persona.core_traits, q.persona.signature, q.persona.life_history]);
  await growPersona(s, q);
  check("a reading leaves what the player set exactly as it was", JSON.stringify([q.persona.core_traits, q.persona.signature, q.persona.life_history]) === set, q.persona.core_traits);
  check("and the model is told those parts are the player's", asked.includes("WHAT THE PLAYER SET") && asked.includes("core traits"));
  check("a reading keeps her sample lines, so she isn't forged again next week", (q.persona.voice?.example_lines ?? []).length > 0);
  q.persona.conscience = 0.1;
  unsoften(s, q);
  check("nothing strikes out a trait the player wrote for being too soft", q.persona.core_traits.includes("blushes when she's praised"));
  check("the card shows them as the player's", /PERSONALITY, as the player set it[^\n]*blushes when she's praised/.test(personCard(s, q, "")));
  const grown = growTraits(["a", "b", "c", "d"], ["x", "y", "z", "b"]);
  check("left to grow, she changes one trait at a time", grown.filter((x) => !["a", "b", "c", "d"].includes(x)).length === 1 && grown.length === 4, grown);
  // The forge only fills in what she's missing: it used to replace a bought woman's traits in week one.
  const { enrichPerson } = await import("../src/engine/forge.ts");
  const w = Object.values(s.people).find((x) => x.status === "owned" && x.id !== p.id && x.id !== q.id)!;
  w.persona.core_traits = ["the traits she was bought with"]; w.persona.background = "the life on her page";
  await enrichPerson(s, w);
  check("the forge doesn't write over the woman you bought", w.persona.core_traits[0] === "the traits she was bought with" && w.persona.background === "the life on her page" && asked.includes("the traits she was bought with"), w.persona.core_traits);
  releaseSet(q, "core_traits");
  const before = [...q.persona.core_traits];
  await growPersona(s, q);
  check("released, the next reading moves one trait and keeps the rest", q.persona.core_traits.filter((x) => before.includes(x)).length >= before.length - 1, q.persona.core_traits);
}

{
  const { compareReplies } = await import("../src/engine/editorPreview.ts");
  const requests: {model:string; messages:{content:string}[]; temperature:number}[] = [];
  const signal = new AbortController().signal;
  g.fetch = async (_url:string, init:{body:string}) => {
    requests.push(JSON.parse(init.body));
    const content = requests.length === 1 ? "QUIET" : '"Can I show you something?"';
    return new Response(JSON.stringify({choices:[{message:{content}}]}));
  };
  const model = "test/model", line = "Do you have a minute?";
  await compareReplies(model,line,"same","same",signal);
  const stopped = new AbortController();
  stopped.abort();
  await compareReplies(model,line,"first","second",stopped.signal);
  check("identical and cancelled comparisons make no requests", !requests.length);
  const pair = await compareReplies(model,line,"FIRST CARD","SECOND CARD",signal);
  const sent = requests.map(x => x.messages[1].content);
  check("same question and model, separate contexts without bookkeeping", requests.length === 2 &&
    requests.every(x => x.model === model && x.temperature === 0) &&
    sent.every(x => x.endsWith(line)) && sent[0].startsWith("FIRST CARD") &&
    sent[1].startsWith("SECOND CARD") && !sent[1].includes("FIRST CARD"));
  check("a silent preview is a valid result", pair[0] === "(No reply.)" && pair[1].includes("show you"));
}
g.fetch = oldFetch;
if (hadLS) g.localStorage = oldLS; else delete g.localStorage;
if (!hadLoc) delete g.location; else g.location = oldLoc;
