import { check } from "./harness";

// The model is faked, as in the conversation tests: the fetch answers with whatever `reply` holds.
const store: Record<string, string> = {};
const g = globalThis as unknown as Record<string, unknown>;
const oldLS = g.localStorage, oldFetch = g.fetch, hadLoc = "location" in g;
g.localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } };
if (!hadLoc) g.location = { origin: "http://test" };
const { setApiKey } = await import("../src/config.ts");
const { newGame } = await import("../src/engine/state.ts");
const { historyBrief, homeFate, loreOf } = await import("../src/engine/history.ts");
const { personCard, digest } = await import("../src/engine/prompts.ts");
const { weightBrief } = await import("../src/engine/fates.ts");
const { continuitySlips } = await import("../src/engine/continuity.ts");
const { goingsCandidates, cityFolk } = await import("../src/engine/goings.ts");
const { generateCityStory } = await import("../src/engine/citystory.ts");
setApiKey("sk-test");
let reply = "";
const bodies: string[] = [];
g.fetch = async (_u: string, init: { body: string }) => {
  bodies.push(init.body);
  return new Response(JSON.stringify({ choices: [{ message: { content: reply } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 });
};

const s = newGame({ seed: "lore", starting_slaves: 2 } as never);
s.models.narrator_model = "test/model";
const [a] = Object.values(s.people).filter((x) => x.status === "owned");

// One history, the same every time it's asked for, and in every prompt that writes people.
const h = historyBrief(s);
check("the old world came apart, years ago, and nobody goes home", /the old world came apart/.test(h) && /nobody pops home/.test(h) && /refugees, convoys and slave ships/.test(h), h);
check("the arcology was something before the owner took it, and is his since week 1", /Before the owner took it, it was/.test(h) && /since week 1/.test(h));
check("what a slave is, and that nobody asks her whether she means to stay", /A slave here is property/.test(h) && /nobody asks a slave what she means to do with her life/.test(h));
check("it's kept on the save and doesn't change", historyBrief(s) === h && !!s.lore && JSON.stringify(loreOf(s)) === JSON.stringify(s.lore));
check("a homeland's fate is the same for everyone from there", homeFate(s, "French") === homeFate(s, "French") && !!s.lore!.homes.French);
check("it's in the scenes, the events and the main turn", weightBrief(s).includes("THE WORLD THEY ALL GREW UP IN") && digest(s).includes("THE WORLD THEY ALL GREW UP IN"));
const card = personCard(s, a);
check("her card says where she's from and what became of it", /WHERE SHE COMES FROM: /.test(card) && (/no going back/.test(card) || /won't be going back/.test(card)), card.match(/WHERE SHE COMES FROM[^\n]*/)?.[0]);
check("and that she's the owner's and knows whose arcology it is", /KNOWS OF HER PLACE: she's the slave of the owner/.test(card) && new RegExp(`owner owns ${s.arcology.name}`).test(card));

// Three months in a six-week-old city.
s.arcology.week = 6;
const slips = (t: string) => continuitySlips(s, t, []);
check("months longer than the arcology has stood are caught", slips(`"I've been in this city three months and I still don't know who's who."`).some((x) => /only 6 weeks old/.test(x)));
check("a month is fine in week six", !slips(`"I've been here a month."`).some((x) => /weeks old/.test(x)));
check("years still are", slips(`"Eleven years on these decks."`).some((x) => /weeks old/.test(x)));

// Real people from the city, not a clerk from an office nobody built.
const folk = cityFolk(s, "t");
check("an event is offered residents who exist, with their jobs", folk.names.length === 3 && /PEOPLE FROM THE CITY/.test(folk.line), folk.line);
s.people[a.id].assignment = "whore" as never;
const out = goingsCandidates(s).find((x) => x.key === `out:${a.id}`);
check("her event at work carries them", !!out && (out.offered ?? []).length === 3 && out.facts.some((f) => /PEOPLE FROM THE CITY/.test(f)), out?.facts);

// The city's own story, with none of the owner's slaves in it.
s.deeds = [{ week: 6, public: true, summary: "The owner had the dockers shot on the quay." }] as never;
const [r1] = folk.names;
reply = JSON.stringify({ title: "The quay", situation: `${r1} keeps the shutters down on the morning after, and nobody on the street says the dockers' names.`, options: [{ label: "Pay for the funerals", effect: "cash", value: -3000 }, { label: "Let it lie", effect: "nothing" }], cast: [r1] });
const e = await generateCityStory(s);
check("something big becomes a story about the city's people", !!e && !e.person && e.options.length === 2 && e.id === `city-6`, e);
check("and its prompt has no slave in it", !bodies.at(-1)!.includes(a.name), bodies.at(-1)?.slice(0, 200));
reply = JSON.stringify({ title: "The quay", situation: `${a.name.split(" ")[0]} hears about it from ${r1}.`, options: [{ label: "Pay", effect: "cash" }, { label: "Leave it", effect: "nothing" }] });
s.events = [];
check("one that drags a slave in anyway is thrown away", (await generateCityStory(s)) === null);

g.fetch = oldFetch; g.localStorage = oldLS;
