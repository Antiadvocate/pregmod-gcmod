/**
 * HOW A CONVERSATION GOES — nobody walks into a private scene on a dice roll, what she's been
 * overusing is named so the next reply leaves it out, her card shows an ordinary exchange instead
 * of a pile of quirks, and a woman written by the old reading is read again.
 */
import { check } from "./harness.ts";

const store: Record<string, string> = {};
const g = globalThis as unknown as Record<string, unknown>;
const hadLS = "localStorage" in g, oldLS = g.localStorage, oldFetch = g.fetch, hadLoc = "location" in g, oldLoc = g.location;
g.localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } };
if (!hadLoc) g.location = { origin: "http://test" };
const { setApiKey } = await import("../src/config.ts");
const { newGame } = await import("../src/engine/state.ts");
const { openMoment, playMoment, momentsOf, overused } = await import("../src/engine/moments.ts");
const { personCard, CONVERSATION } = await import("../src/engine/prompts.ts");
const { dueToGrow, GROW_V } = await import("../src/engine/growth.ts");
setApiKey("sk-test");

const bodies: Record<string, unknown>[] = [];
let reply = "\"Bon. Fine, Master,\" she says. Bon. Bon, she puts the cup down.\n\nOPTIONS:\n- Ask more\n- Hold her\n- Kiss her\n- Leave";
// The bookkeeper writes down that something changed, as a real one would in a scene that's going
// somewhere; `bookFlat` makes it write down nothing, for the test of a scene that isn't.
let bookFlat = false;
g.fetch = async (_u: string, init: { body: string }) => {
  bodies.push(JSON.parse(init.body));
  const book = init.body.includes("You are the Bookkeeper");
  const content = book ? (bookFlat ? "{}" : JSON.stringify({ treatment: [{ id: "nobody", kind: "kindness", size: 6, why: "test" }] })) : reply;
  return new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 });
};

const s = newGame({ seed: "talk", starting_slaves: 4 } as never);
s.models.narrator_model = "test/model";
const [her, other] = Object.values(s.people).filter((p) => p.status === "owned" && p.age >= 18);
const id = openMoment(s, { person: her.id, title: "With her", source: "encounter", happened: "" });
for (const line of ["How are you?", "Tell me about your day.", "Did you eat?", "What do you think of the new room?", "Come sit.", "What's on your mind?", "Anything you need?", "Sleep well, then."]) await playMoment(s, id, line);
const m = momentsOf(s).find((x) => x.id === id)!;
check("nobody walks into a private scene", !(m.others ?? []).length && !bodies.some((b) => /SOMEONE WALKS IN|GETS IT WRONG/.test(JSON.stringify(b))), m.others);
check("other women are never written in", !(m.others ?? []).includes(other.id));
// The scene call, not the bookkeeper that follows it.
const scenes = bodies.filter((b) => JSON.stringify(b).includes("You continue a scene")) as { messages: { content: string }[]; temperature: number; presence_penalty?: number; max_tokens: number }[];
const last = scenes.at(-1)!;
check("a settled conversation need not continue", last.messages[0].content.includes("Leave all fields empty") && !last.messages[0].content.includes(CONVERSATION));
check("no novelty penalty and room for narration", last.temperature <= 0.85 && !last.presence_penalty && last.max_tokens >= 1200);
check("what she's been overusing is named for the next reply", /TOO MUCH LATELY[\s\S]*"bon"/.test(overused(s, her, m)), overused(s, her, m));
check("diagnostics stay out of dialogue", !last.messages[1].content.includes("TOO MUCH LATELY"));

her.persona.voice = { tics: ["'Bon.', under her breath"], example_lines: ["I am the bread, Master."] };
her.persona.exchanges = [{ you: "How are you?", her: "Tired. The rain kept me up." }];
const card = personCard(s, her, "");
check("her card quotes no sample lines: they turned into tics", !card.includes("SAMPLE EXCHANGE") && !card.includes("Tired. The rain kept me up.") && !card.includes("I am the bread"));
check("her habits are marked as rare", card.includes("OCCASIONAL HABITS"));

her.persona.grown_week = s.arcology.week; her.persona.grown_v = 1; her.economics.weeks_owned = 10;
check("a woman written by the old reading is read again", GROW_V >= 2 && dueToGrow(s).includes(her));
her.persona.grown_v = 6;
check("one whose voice was flattened by the reading that was taken back is read again", dueToGrow(s).includes(her));
her.persona.grown_v = 7;
check("one whose voice was sanded into polite small talk is read again, to get her mouth back", dueToGrow(s).includes(her));
her.persona.grown_v = GROW_V;
check("but one read by the current reading isn't read again", !dueToGrow(s).includes(her));

// Nobody talks in riddles, and "fine about what?" gets a plain answer, not two new mysteries.
{
  const { didntFollow, PLAIN_RULES } = await import("../src/engine/style.ts");
  const { whole, partIn, note, record } = await import("../src/engine/others.ts");
  const { MOMENT_SYSTEM } = await import("../src/engine/moments.ts");
  check("everyone who writes a scene is told the player has to follow it", PLAIN_RULES.includes("THE PLAYER HAS TO BE ABLE TO FOLLOW IT") && MOMENT_SYSTEM.includes("THE PLAYER HAS TO BE ABLE TO FOLLOW IT"));
  check("saying you don't follow is heard", !!didntFollow("....what are you asking? I don't understand. Fine about what") && !!didntFollow("what?") && !!didntFollow("What do you mean"));
  check("and ordinary talk isn't mistaken for it", ["Tell me about what happened at the canteen.", "Come here.", "What do you want for dinner?", "Who is she?", "How are you?"].every((x) => !didntFollow(x)));
  const { finishLast } = await import("../src/engine/style.ts");
  const { NARRATOR_SYSTEM } = await import("../src/engine/prompts.ts");
  check("the narrator doesn't put words in the owner's mouth", NARRATOR_SYSTEM.includes("LEAVE THEIR WORDS TO THEM") && CONVERSATION.includes("THE PLAYER SPEAKS FOR THEMSELVES"));
  check("an act is short", NARRATOR_SYSTEM.includes("under 250 words"));
  check("and nobody's voice is flattened into the same plain speech", !PLAIN_RULES.includes("TALK LIKE AN AI") && !/plainer, clumsier/.test(PLAIN_RULES));
  const cut = 'Then, as you finish the fourth nail, she sits up. Her grey eyes come up. "And then I want to be on top of you, and I want to be rough';
  check("a reply cut off mid-sentence ends at its last whole sentence", finishLast(cut).endsWith("Her grey eyes come up."), finishLast(cut));
  check("and a whole one is left alone", finishLast('She laughs. "That tickles."') === 'She laughs. "That tickles."');
  const at = bodies.length;
  await playMoment(s, id, "what are you asking? I don't understand. Fine about what");
  const sent = bodies.slice(at).find((b) => JSON.stringify(b).includes("You continue a scene")) as { messages: { content: string }[] } | undefined;
  check("then the next reply is told to explain plainly and add nothing", !!sent && /THE PLAYER DIDN'T FOLLOW THAT[^\n]*Don't add anything new/.test(sent.messages[1].content));

  const seed = "The storm has the workers' canteen on Block 3 packed, and Daryna is there with the household for the evening meal. Bohdan Kravets kneels in front of her on your order, head down, his mates at the next table watching with their jaws working. Half the canteen is watching too. A woman from the kitchen line, Nel Coster, an older cook with flour on her forearms, says quietly, 'Someone should tell her it's over. She's shaking.' Bohdan's mate mutters, 'He's knelt long enough.'";
  const part = partIn(seed, "Nel Coster");
  check("someone brought into an event remembers their own part of it", part.startsWith("A woman from the kitchen line, Nel Coster") && part.includes("She's shaking.") && !part.includes("storm"), part);
  check("and a record is whole sentences, never cut off mid-thought", /[.!?'"…]$/.test(whole(seed, 200)) && !whole(seed, 200).endsWith("at the next"), whole(seed, 200));
  const f = { name: "Nel Coster", pronoun: "she", age: 40, first: 1, last: 1, seen: 1 } as never;
  note(s, f, "week 4: she spoke up in the canteen.");
  check("with the week said once", !/week \d+: week/.test(record(s, f)), record(s, f));
}

// Nothing happens in isolation: a scene picked up after the world moved is told what happened, and
// the goings-on don't run on one thread.
{
  const { aroundBrief } = await import("../src/engine/snapshot.ts");
  const { goingsCandidates, bigLately } = await import("../src/engine/goings.ts");
  const w = newGame({ seed: "world moves", starting_slaves: 1 } as never);
  w.models.narrator_model = "test/model";
  const girl = Object.values(w.people).find((p) => p.status === "owned")!;
  const mid = openMoment(w, { person: girl.id, title: "At the silk shop", source: "event", happened: "Yvette holds up a bolt of green silk." });
  w.arcology.week += 2;
  w.deeds = [...(w.deeds ?? []), { id: "big", week: w.arcology.week - 1, summary: "You had half the lower city burned to the ground.", public: true, tags: [], witnesses: [], effects: [], source: "test" } as never];
  check("what else is going on is one list, with the big thing in it", /WHAT ELSE IS GOING ON[\s\S]*half the lower city burned/.test(aroundBrief(w)));
  bodies.length = 0;
  await playMoment(w, mid, "So, the dress.");
  const sent = (bodies.find((b) => JSON.stringify(b).includes("You continue a scene")) as { messages: { content: string }[] } | undefined)?.messages[1].content ?? "";
  check("a scene picked up weeks later is told what happened since", /WHAT'S HAPPENED SINCE THIS SCENE LAST MOVED[\s\S]*half the lower city burned/.test(sent), sent.slice(0, 200));
  bodies.length = 0;
  await playMoment(w, mid, "Go on.");
  const again = (bodies.find((b) => JSON.stringify(b).includes("You continue a scene")) as { messages: { content: string }[] } | undefined)?.messages[1].content ?? "";
  check("but not every turn after that", !/WHAT'S HAPPENED SINCE/.test(again));

  // Goings: a big thing is the city's story, not hers; her interests take turns; the last outsider sits out.
  girl.persona.interests = ["sews her own dresses", "plays cards with the guards", "reads trashy novels"];
  const cands = goingsCandidates(w).filter((c) => c.main.id === girl.id);
  check("something big is the city's own story, not told through her", !cands.some((c) => (c.kind as string) === "fallout") && bigLately(w).some((f) => /burned/.test(f)));
  const own = cands.find((c) => c.kind === "pursuit")!;
  const own1 = own.background!.join(" ");
  check("profile details never count as incidents in her free time", !own.facts.some(x => /One of her interests|Private interests|long run/.test(x)));
  w.goings_seen = [{ week: w.arcology.week - 1, person: girl.id, key: `own:${girl.id}`, title: "The dress", who: ["Yvette Charron"] }];
  const own2 = goingsCandidates(w).find((c) => c.main.id === girl.id && c.kind === "pursuit")!.background!.join(" ");
  check("her own time is one interest at a time, and it changes", /sews her own dresses/i.test(own1) && !/sews/i.test(own2) && /plays cards/i.test(own2), [own1, own2]);
  w.faces = { "yvette charron": { name: "Yvette Charron", pronoun: "she", age: 38, first: 1, last: 5, seen: 3, ties: [{ what: "her tailor", person: girl.id }] }, "nel coster": { name: "Nel Coster", pronoun: "she", age: 40, first: 1, last: 5, seen: 2, ties: [{ what: "a regular at the baths", person: girl.id }] } } as never;
  w.deeds.push({ id: "told", week: w.arcology.week - 1, summary: "You told Nel Coster to stop bothering Chloé.", public: false, tags: [], witnesses: [], effects: [], source: "test" } as never);
  girl.rules = { outsiders: "talk" };
  const out = goingsCandidates(w).find((c) => c.main.id === girl.id && c.kind === "outside")!.facts.join(" ");
  check("the outsider from her last goings-on sits this one out", !/Yvette/.test(out) && /Nel Coster/.test(out), out);
  check("and what the owner said about the others comes with them", /What the owner did about Nel Coster[^.]*stop bothering/.test(out));
}

// The city a scene opened in, what changed by the time it's picked up, and when a scene is over.
{
  const { citySnap, cityDelta } = await import("../src/engine/snapshot.ts");
  const { LAW_BY_ID } = await import("../src/data/laws.ts");
  const { openHooks, chronicle } = await import("../src/engine/chronicle.ts");
  const c = newGame({ seed: "city moves", starting_slaves: 1 } as never);
  c.models.narrator_model = "test/model";
  const girl = Object.values(c.people).find((p) => p.status === "owned")!;
  const law = Object.values(LAW_BY_ID)[0];
  const before = citySnap(c);
  c.laws = [...(c.laws ?? []), { id: law.id, week: c.arcology.week, by: "you" }];
  c.arcology.prosperity = Math.max(1, before.prosperity - 40);
  const delta = cityDelta(before, citySnap(c));
  check("what changed in the city is said in the game's terms", delta.some((d) => d.includes(law.name) && /became law/.test(d)) && delta.some((d) => /Prosperity fell/.test(d)), delta);

  const sceneCalls = () => bodies.filter((b) => JSON.stringify(b).includes("You continue a scene")).map((b) => (b as { messages: { content: string }[] }).messages[1].content);
  c.laws = [];
  const mid = openMoment(c, { person: girl.id, title: "In her room", source: "event", happened: "She's folding laundry." });
  bodies.length = 0;
  await playMoment(c, mid, "How was your day?");
  check("a scene opens with a picture of the city it's in", /THE CITY WHERE THIS HAPPENS/.test(sceneCalls()[0] ?? ""));
  c.laws = [{ id: law.id, week: c.arcology.week, by: "you" }] as never;
  bodies.length = 0;
  await playMoment(c, mid, "Have you heard the news?");
  const next = sceneCalls()[0] ?? "";
  check("and isn't given it again every turn", !/THE CITY WHERE THIS HAPPENS/.test(next));
  check("but is told exactly what changed since it last moved", new RegExp(`HOW THE CITY HAS CHANGED SINCE THIS SCENE LAST MOVED[\\s\\S]*${law.name}`).test(next), next.slice(0, 300));

  // Walking away, or turns that change nothing, only say it might be over: the player ends it. It
  // used to end on its own, and the player lost scenes they weren't done with.
  const leave = openMoment(c, { person: girl.id, title: "A word", source: "event", happened: "She waits." });
  await playMoment(c, leave, "Fine. I leave.");
  const lm = momentsOf(c).find((x) => x.id === leave)!;
  check("walking away only says it might be over", lm.open && !lm.ended && /leaving/.test(lm.winding ?? ""), [lm.open, lm.winding]);
  const flat = openMoment(c, { person: girl.id, title: "Small talk", source: "event", happened: "She hums." });
  bookFlat = true;
  for (const line of ["Nice weather.", "Mm.", "Yes."]) await playMoment(c, flat, line);
  const fm = momentsOf(c).find((x) => x.id === flat)!;
  check("two turns that change nothing leave it open, with a hint", fm.open && !fm.concluded && !!fm.winding, [fm.open, fm.winding, fm.flat]);
  const more = await playMoment(c, flat, "Anyway.");
  check("and it plays on when you carry on", more.ok && fm.open);
  bookFlat = false;

  // Threads left open close when they stop mattering.
  chronicle(c, { keys: [girl.id], text: "She was caught stealing.", hook: "what she does next", life: 2 });
  check("a fresh thread is open", openHooks(c, [girl.id]).some((h) => h.hook === "what she does next"));
  c.arcology.week += 3;
  check("and closed once its life is up", !openHooks(c, [girl.id]).some((h) => h.hook === "what she does next"));
  chronicle(c, { keys: [girl.id], text: "She ran.", hook: "where she went" });
  girl.status = "sold" as never;
  check("a thread about someone gone is over", !openHooks(c, [girl.id]).length);
}

// Answering an event in your own words: what you typed is what happened, not the nearest choice's
// canned line and numbers.
{
  const { playOwnAnswer } = await import("../src/engine/living.ts");
  const o = newGame({ seed: "own words", starting_slaves: 1 } as never);
  o.models.narrator_model = "test/model";
  const girl = Object.values(o.people).find((p) => p.status === "owned")!;
  const ev = { id: "cl_discipline-x", kind: "cl_discipline", person: girl.id, seed: `${girl.name} gave the maintenance crew orders all morning.`, options: [{ id: "private", label: "Punish her in private" }], week: o.arcology.week, severity: "notable" } as never;
  o.events.push(ev);
  const fear = girl.bond.fear, resent = girl.bond.resentment;
  reply = "You walk her back through her door and she kneels without a word.";
  const prose = await playOwnAnswer(o, ev, "She can suck my cock while I talk to the crew.");
  check("your own words are played out as what happened", prose.includes("kneels"));
  check("and the event is answered", !o.events.some((e) => e.id === "cl_discipline-x"));
  check("without the nearest choice's punishment landing on her", girl.bond.fear === fear && girl.bond.resentment === resent, [fear, girl.bond.fear, resent, girl.bond.resentment]);
  check("and the chronicle has what you actually did", (o.chronicle ?? []).some((c) => /own words: She can suck my cock/.test(c.text)));
  reply = "\"Bon. Fine, Master,\" she says. Bon. Bon, she puts the cup down.\n\nOPTIONS:\n- Ask more\n- Hold her\n- Kiss her\n- Leave";
}

{
  const { changeRoom, roomLine } = await import("../src/engine/rooms.ts");
  const { whereabouts } = await import("../src/engine/whereabouts.ts");
  const { placeOf } = await import("../src/engine/places.ts");
  const { reasonsOf } = await import("../src/engine/wants.ts");
  const { conversationCard } = await import("../src/engine/prompts.ts");
  const world = newGame({ seed: "old-suite", starting_slaves: 2 } as never);
  world.models.narrator_model = "test/model";
  world.arcology.cash = 500000;
  const [a,b] = Object.values(world.people).filter(p => p.status === "owned");
  a.assignment = "rest";
  a.facility = undefined;
  a.persona.interests = [];
  changeRoom(world,a,{axis:"space",level:2});
  a.today = { week: world.arcology.week, text: "still pleased about this: the owner gave me a small room of her own for my room" };
  const old = { ...whereabouts(world,a), look:"a small bedroom with a bed and a lamp" };
  const mid = openMoment(world,{person:a.id,title:"A visit",source:"encounter",where:old,happened:"You find her reading.",ready:true});
  const stamp = world.arcology.week;
  changeRoom(world,a,{axis:"space",level:4});
  for (const axis of ["bath","bed","view","climate"] as const)
    changeRoom(world,a,{axis,level:axis === "bed" || axis === "view" ? 3 : 2});
  const card = conversationCard(world,a,"How is your room?");
  check("the suite inventory is current and complete", ["spacious private suite","four-poster","deep tub","floor-to-ceiling","climate controlled"].every(x=>card.includes(x)));
  check("prior room purchases remain stored without being replayed in chat", world.memory[a.id].episodic.some(e=>e.content.includes("for my room")) && !card.includes("the owner gave me") && !card.includes("a small room of her own"));
  check("an upgrade isn't a continuing event", !JSON.stringify(reasonsOf(world,a)).includes("room was just changed"));
  world.scene.present = [a.id];
  world.scene.location = "her room";
  check("normal visits and room-wide scenes resolve the same suite", whereabouts(world,a).look.includes("suite") && placeOf(world).look.includes("suite"));
  check("room lookups don't change anyone else's address", !roomLine(b).includes("suite"));
  bodies.length = 0;
  reply = '"I like the view."';
  await playMoment(world,mid,"How is the view?");
  const packet = bodies[0] as { messages:{content:string}[] };
  const sent = packet.messages[1].content;
  check("resuming a pre-upgrade visit replaces the cached bedroom without replaying arrival",
    sent.includes("spacious private suite") && !sent.includes("a small bedroom") && !sent.includes("When the player comes in"));
  world.arcology.week += 5;
  changeRoom(world,a,{extra:"lock"});
  check("buying an accessory keeps the original suite date", roomLine(a).includes("since week " + stamp + "."));
  const count = world.memory[a.id].episodic.length;
  changeRoom(world,a,{axis:"space",level:4});
  check("reapplying the same level creates no gift", world.memory[a.id].episodic.length === count && a.room?.spaceSince?.week === stamp);
  delete a.room!.spaceSince;
  check("legacy suites don't invent a move-in date", roomLine(a).includes("suite") && !roomLine(a).includes("since week"));
  changeRoom(world,a,{axis:"space",level:0});
  check("a downgrade removes the suite from live settings", !placeOf(world).look.includes("suite") && placeOf(world).privacy === "household" && !conversationCard(world,a).includes("private suite"));
}

{
  const { activePlan, pursuitBrief, tickPursuit, signalPursuit, interactionBeat }=await import("../src/engine/pursuits.ts");
  const {generateWant,reasonsOf}=await import("../src/engine/wants.ts");
  const {resolveDynamic}=await import("../src/engine/dynamic.ts");
  const {recordContact}=await import("../src/engine/acquaintance.ts");
  const w=newGame({seed:"plans",starting_slaves:2} as never);
  w.models.narrator_model="test/model";
  const a=Object.values(w.people).find(p=>p.status==="owned"&&p.age>=18)!;
  a.psyche.state="intact";a.psyche.relaxation=2;a.bond.fear=0;a.body.voice=2;
  a.health.energy=95;a.health.illness=0;a.health.recovery_weeks=0;
  a.rules={speech:"free"};a.agreements=[];
  a.persona.fetishes=["mommydom","dom","disciplinarian","sph","cuckoldress"].map((name,i)=>({name,strength:100-i*10,known:true}));
  const visit=structuredClone(w);
  const first=openMoment(visit,{person:a.id,title:"First visit",source:"encounter",happened:"You meet.",ready:true});
  bodies.length=0;
  reply='"I can take the rota."';
  await playMoment(visit,first,"Would you like an office job?");
  const input=(bodies[0] as {messages:{content:string}[]}).messages[1].content;
  const tail=input.slice(input.lastIndexOf("Would you like an office job?"));
  check("first reply gets a concrete goal and a second influence after player input",tail.includes("nurturing dominance") && tail.includes("set the pace"));
  check("all five tastes can influence decisions",["willing submission","set the pace","concrete standard","attraction to someone else","size comparison"].every(word=>
    [0,1,2,3].some(n=>interactionBeat(w,a,"Hi",n).includes(word))));
  const {FETISHES}=await import("../src/data/intimacy.ts");
  check("each individual preference has a decision cue",FETISHES.filter(f=>f.id!=="none").every(f=>{
    const person=structuredClone(a);
    person.persona.fetishes=[{name:f.id,strength:80,known:true}];
    const beat=interactionBeat(w,person,"Hi");
    return beat.includes(f.name+" (80): ") && !beat.includes("undefined");
  }));
  {
    const {whereabouts,liveWhere}=await import("../src/engine/whereabouts.ts");
    const {passingBy}=await import("../src/engine/passing.ts");
    const {currentCast}=await import("../src/engine/prompts.ts");
    const {occupants}=await import("../src/engine/places.ts");
    const {PLACE_BY_ID}=await import("../src/data/places.ts");
    const publicWorld=structuredClone(w);
    const worker=publicWorld.people[a.id];
    publicWorld.people={[a.id]:worker};
    worker.assignment="public servant";worker.facility=undefined;worker.persona.interests=[];
    worker.origin.career="dancer";
    check("passing and workplace agree on public service",Array.from({length:50},(_,i)=>i).every(i=>
      passingBy(publicWorld,i)?.doing.includes("concourse") && whereabouts(publicWorld,worker,i).place==="concourse"));
    check("public service is on the concourse map",occupants(publicWorld,PLACE_BY_ID.concourse).includes(worker) && !occupants(publicWorld,PLACE_BY_ID.promenade).includes(worker));
    const facts=currentCast(publicWorld,[worker]);
    check("current facts distinguish career, assignment and security",["formerly dancer","free of charge","automated"].every(x=>facts.includes(x)));
    worker.assignment="house servant";
    check("household jobs still clean",/scrubbing|laundry|polishing/.test(passingBy(publicWorld,1)!.doing));
    const office=structuredClone(w);
    const mia=office.people[a.id];
    mia.name="Mia"; mia.assignment="work in an office"; mia.facility=undefined;
    mia.persona.interests=[];
    mia.persona.fetishes=["mommydom","dom","sph","cuckoldress","disciplinarian"].map((name,i)=>({name,strength:[90,300,200,200,90][i],known:true}));
    mia.psyche.arousal=90;
    const where=whereabouts(office,mia,0);
    check("office arrivals contain no scripted incident",where.place==="office" && Array.from({length:40},(_,i)=>whereabouts(office,mia,i)).every(x=>["reading at her desk","typing at her desk","getting coffee"].includes(x.doing)));
    check("old arrival snapshots cannot create another incident",liveWhere(mia,{...where,doing:"kept late in her boss's office, her blouse buttoned wrong"}).doing==="at her desk");
    recordContact(office,mia);
    tickPursuit(office,mia);
    check("strength above 100 survives the weekly choice",mia.pursuit?.focus==="dom");
    const mid=openMoment(office,{person:mia.id,where,source:"encounter",title:"Visit",happened:"You find Mia at work.",ready:true});
    const send=async(line:string,result:string)=>{
      bodies.length=0;reply=result;
      const response=await playMoment(office,mid,line);
      const user=(bodies[0] as {messages:{content:string}[]}).messages[1].content;
      return {user,response};
    };
    const {user,response}=await send("Hey there. Work still ok?",'<plan>WANTS: to see if he will follow her lead | OPEN: yes</plan>"Fine. Got a minute?"');
    const cue=user.slice(user.lastIndexOf("Hey there. Work still ok?"));
    const current=momentsOf(office).find(m=>m.id===mid)!;
    check("a completed reply advances the scene",current.preferenceTurn===1 && !cue.includes("Strongest pull:"));
    check("arousal affects the move independently of intensity",cue.includes("High arousal") && !user.includes("a responsibility she would relish") && !user.includes("300/100"));
    check("the plan stays offscreen",response.prose.includes("Got a minute") && !response.prose.includes("follow her lead"));
    const second=await send("How do I do that for you? Exactly...?",'<plan>WANTS: ten minutes together | OPEN: yes</plan>"Come with me."');
    check("the next reply remembers a wish as a wish",second.user.includes("private wish") && second.user.includes("follow her lead"));
    const {personalFloor}=await import("../src/engine/pursuits.ts");
    const {floorFor}=await import("../src/engine/speaking.ts");
    const goal=(line:string,i:number)=>personalFloor(office,mia,line,floorFor(mia,line),i).direction;
    const {preferenceList}=await import("../src/engine/preferenceList.ts");
    const full=mia.persona.fetishes.map(f=>f.name);
    const objective=goal("Did you need me for anything?",0);
    check("all five goals reach the same decision",["attraction to someone else","size comparisons","specific forfeit","nurturing dominance","set the pace"].every(x=>objective.includes(x)));
    check("no seed, turn or list order can roll out a goal",Array.from({length:30},(_,i)=>i).every(i=>{
      const model=structuredClone(office);
      if(model.story) model.story.seed="trial:"+i;
      const who=model.people[a.id];
      if(i%2)who.persona.fetishes.reverse();
      const f=personalFloor(model,who,"Did you need me for anything?",floorFor(who,"Did you need me for anything?"),i);
      return f.direction===objective && full.every(id=>f.activePreferences?.includes(id));
    }));
    const expanded=structuredClone(mia);
    expanded.persona.fetishes=FETISHES.map((f,i)=>({name:f.id,strength:i+1,known:false}));
    expanded.persona.fetishes.push({name:"praise",strength:300,known:true});
    const all=preferenceList(office,expanded);
    check("all positive entries including low and undiscovered, no duplicates or none",all.length===FETISHES.length-1 && all[0].strength===300 && !all.some(f=>f.name==="none"));
    const {proposalBlend:fullBlend,proposalProfile}=await import("../src/engine/pursuits.ts");
    const eligible=fullBlend(office,expanded,"praise");
    const allGoals=proposalProfile(expanded,eligible);
    check("weekly decisions cover the full catalogue without undefined motivations",all.every(f=>eligible.includes(f.name) && allGoals.includes(f.name+" (")) && !allGoals.includes("undefined"));
    const {motives}=await import("../src/engine/preferenceMotives.ts");
    const {inBed,desireLines}=await import("../src/engine/sexlife.ts");
    const {privateProfile}=await import("../src/engine/prompts.ts");
    const description=privateProfile(expanded,0,"",false,office) || "";
    const dialogue=interactionBeat(office,expanded,"Hi");
    const cardLines=desireLines(expanded,office).join("\n");
    const growth=inBed(expanded);
    check("all real tags share one role-specific meaning across prompts",FETISHES.every(def=>def.id==="none" ||
      def.note===motives[def.id] && [description,dialogue,cardLines,growth,allGoals].every(text=>text.includes(def.note))));
    check("each preference has a distinct meaning",new Set(Object.values(motives)).size===FETISHES.length-1);
    check("nurturing authority requires an adult power dynamic",motives.mommydom.includes("adult partners") && motives.mommydom.includes("willing submission") && !description.includes("small decision about comfort"));
    check("body-fluid and waste tags have explicit, distinct meanings",motives.scat.includes("feces") && motives.scat.includes("player as recipient") && motives.watersports.includes("urine"));
    const focus=structuredClone(mia);
    focus.persona.fetishes=["dom","mommydom","scat","watersports","footworship","wax"].map(name=>({name,strength:80,known:true}));
    const opportunity=(text:string)=>personalFloor(office,focus,text,floorFor(focus,text),0).direction.split("Immediate opportunity: ")[1]?.split(".")[0];
    check("aliases distinguish specific preferences from general dominance",opportunity("Mommy dom") === "mommy dom" && opportunity("Coprophilia")==="scat" && opportunity("Urophilia")==="watersports");
    check("ordinary activities alone trigger no intimate priority",["Are your feet cold?","Wax the table.","I need the bathroom.","I like watersports on the lake."].every(line=>!opportunity(line)));
    check("explicit foot worship still has priority",opportunity("I want to worship your feet")==="foot worship");
    expanded.persona.fetishes=[{name:"dom",strength:0,known:true},{name:"praise",strength:1,known:false}];
    check("zero drops out and an undiscovered low-strength preference stays",fullBlend(office,expanded,"praise").join()==="praise");
    const banned=structuredClone(office);
    banned.bans=[{id:"b",week:1,words:["praise"],faces:[],what:"praise"}];
    check("dropped subjects cannot leak through private profiles",!preferenceList(banned,expanded).length && !fullBlend(banned,expanded,"praise").length);
    check("follow-up advances the turn and keeps the open wish",current.preferenceTurn===2 &&
      second.user.includes("private wish") && !second.user.includes("Take the lead. Her interest"));
    check("corrections and refusals take priority",["Stop.","Just answer."].every(line=>!goal(line,0).includes("Current emphasis:")));
    const paused=structuredClone(mia);
    paused.pursuit!.stopped=true;
    check("paused goals cannot return from a greeting",!personalFloor(office,paused,"Hey you",floorFor(paused,"Hey you"),0).direction.includes("Current emphasis:"));
    const specific=structuredClone(office);
    const cam=specific.people[mia.id];
    cam.persona.fetishes=[{name:"sph",strength:90,known:true}];
    specific.player.body.dick=1;
    const ask=(text:string,i:number)=>personalFloor(specific,cam,text,floorFor(cam,text,{recent:"",step:i}),i);
    check("a direct size question always uses the current body",Array.from({length:16},(_,i)=>ask("You don't have a problem with my size right?",i)).every(f=>f.direction.includes("current size is tiny")));
    specific.player.body.dick=4;
    check("a body edit changes the response immediately",ask("My size?",0).direction.includes("current size is large"));
    check("clothing sizes do not trigger intimate facts",!ask("Is that shirt in my size?",0).direction.includes("current size"));
    check("continuation keeps narrator focus on every draw",Array.from({length:10},(_,i)=>ask("Continue.",i)).every(f=>f.direction.includes("Advance the ongoing action")));
    cam.persona.fetishes=["sph","cuckoldress","denial","gangbang"].map(name=>({name,strength:90,known:true}));
    const blend=ask("Hey there",0);
    check("the entire profile informs one goal",!!blend.profile && ["size humiliation","cuckoldress","orgasm denial","gangbang"].every(x=>blend.profile?.includes(x)));
    cam.persona.fetishes=[{name:"denial",strength:90,known:true}];
    check("standalone denial has the character directing the player",!!ask("Hey there",0).profile?.includes("she leads the player"));
    const cuePerson=structuredClone(cam);
    cuePerson.persona.fetishes=["denial","chastity","dom","pregnancy"].map(name=>({name,strength:90,known:true}));
    const respond=(text:string,i:number,prior="")=>personalFloor(specific,cuePerson,text,floorFor(cuePerson,text,{recent:prior,step:i}),i,false,prior);
    const warning="If I keep going I'll probably cum";
    check("an imminent cue prioritizes timing over unrelated goals without dropping them",Array.from({length:100},(_,i)=>respond(warning,i)).every(f=>
      ["denial","chastity","dom"].every(id=>f.activePreferences?.includes(id)) && f.activePreferences!.indexOf("denial")<f.activePreferences!.indexOf("pregnancy") && f.direction.includes("Address timing NOW")));
    check("continuation carries the unresolved cue",respond("Continue.",4,warning).direction.includes("Address timing NOW"));
    check("ambiguous timing depends on context",respond("I'm close.",1,"We discussed intimacy").direction.includes("Address timing NOW") &&
      ["I'm close.","Can I finish the report?","I finished work."].every(t=>!respond(t,2).direction.includes("Address timing NOW")));
    check("completed action is never rewound",respond("I just climaxed.",3,warning).direction.includes("Do not rewind") && !respond("I just climaxed.",3,warning).activePreferences?.length);
    check("boundaries override timing",!respond("Stop.",4,warning).direction.includes("Address timing NOW"));
    const {actionPreferences,eventPreferences}=await import("../src/engine/pursuits.ts");
    check("action narration handles the same timing cue",actionPreferences(specific,cuePerson,warning).includes("Address timing NOW"));
    const eventCue=eventPreferences(specific,cuePerson,["She wants to discuss orgasm denial"]);
    check("event context joins relevant preferences",eventCue.includes("denial") && eventCue.includes("chastity"));
    cuePerson.persona.fetishes=[];
    check("editing removes both contextual and event cues",!respond(warning,0).direction.includes("Address timing NOW") && !eventPreferences(specific,cuePerson,[warning]));
    const {preferenceRole}=await import("../src/data/intimacy.ts");
    const {dominantInBed}=await import("../src/engine/sexlife.ts");
    cam.persona.paraphilia=undefined;
    check("all real preferences use the same three reverse roles",FETISHES.every(({id})=>{
      if(id==="none")return preferenceRole(id)==="none";
      const reverse=["submissive","cumslut","masochist"].includes(id);
      cam.persona.fetishes=[{name:id,strength:90,known:true}];
      return dominantInBed(cam)===!reverse && preferenceRole(id)===(reverse?"player":"character") &&
        ask("Hey there",1).profile?.includes(reverse?"player leads her":"she leads the player");
    }));
    office.player.clothes="a charcoal coat";
    office.scene.location="the west study";
    const summon=openMoment(office,{person:mia.id,title:"A conversation",source:"encounter",where:{...where,summoned:true},happened:"She arrives.",ready:true});
    const privateWish="I want a quiet conversation together";
    reply=JSON.stringify({aim:privateWish,before:"She moves closer.",say:"Hello."});
    bodies.length=0;
    const opening=await playMoment(office,summon,"Hey you");
    check("summons locates the player and supplies their outfit",JSON.stringify(bodies[0]).includes("Location: the west study") && JSON.stringify(bodies[0]).includes("a charcoal coat"));
    check("private wish is excluded from narration and bookkeeping",!opening.prose.includes(privateWish) && !JSON.stringify(bodies.slice(1)).includes(privateWish));
    reply=JSON.stringify({say:"Go on."});
    bodies.length=0;
    await playMoment(office,summon,"What were you thinking?");
    check("the same underlying goal survives another exchange",JSON.stringify(bodies[0]).includes(privateWish));
    mia.persona.fetishes=[{name:"praise",strength:70,known:true}];
    bodies.length=0;
    await playMoment(office,summon,"Hey again");
    check("editing the profile invalidates the stored goal",!JSON.stringify(bodies[0]).includes(privateWish));
    mia.psyche.arousal=0;
    mia.persona.fetishes=[{name:"praise",strength:70,known:true}];
    const third=await send("Oh ok. Let's go together now...",'She opens the door.');
    check("live edits replace the previous objective",third.user.includes("praise 70") && !third.user.includes("size comparisons") && !third.user.includes("ten minutes together"));
  }
  const edited=structuredClone(a);
  edited.persona.fetishes=[{name:"submissive",strength:80,known:true}];
  check("edits change initiative immediately",interactionBeat(w,edited,"Hi").includes("precise direction"));
  edited.persona.fetishes[0].strength=15;
  check("weak preferences stay subtle",interactionBeat(w,edited,"Hi").includes("slight preference"));
  check("an immediate refusal suppresses direction",!interactionBeat(w,a,"Stop."));
  signalPursuit(visit,visit.people[a.id],"later");
  check("paused preferences stay quiet",!interactionBeat(visit,visit.people[a.id],"Hi"));
  tickPursuit(w,a);
  check("first contact does not fabricate a relationship",!activePlan(w,a));
  recordContact(w,a);
  const slow=structuredClone(a);
  slow.persona.fetishes=[{name:"mommydom",strength:25,known:true}];
  for(let n=0;n<4;n++){w.arcology.week++;tickPursuit(w,a);tickPursuit(w,slow)}
  check("strength changes pace without skipping stages",!!activePlan(w,a)?.ready && !activePlan(w,slow)?.ready && a.pursuit?.stage===0);
  const same=JSON.stringify(a.pursuit);
  tickPursuit(w,a);
  check("weekly decision is idempotent",same===JSON.stringify(a.pursuit));
  check("the plan is marked as a private aim",pursuitBrief(w,a).includes("Private aim"));
  const reason=reasonsOf(w,a).find(r=>r.tag==="pursuit")!;
  check("the goal can compete for a weekly event",!!reason);
  reply=JSON.stringify({motive:1,trigger:1,title:"The new rota",situation:"At the desk, she draws a line through two overlapping shifts. “Can I fix the rota for you?”",offer:"Show me your changes",intention:"Try arranging the next shift together",options:[]});
  check("a shift change is not evidence of an intimate approach",!await generateWant(w,a,[reason],""));
  const {proposalBlend}=await import("../src/engine/pursuits.ts");
  const ids=proposalBlend(w,a,a.pursuit!.focus!);
  const idea="agree on a private signal";
  check("all current preferences are considered for a weekly idea",ids.length===5);
  reply=JSON.stringify({title:"A kiss",situation:"At the window she offers her hand.",dialogue:"Let me take care of you. Can I decide when we kiss?",invitation:"offers her hand",offer:"Agree to a kiss",intention:idea,evidence:{[ids[0]]:"Let me take care of you",[ids[1]]:"Can I decide when we kiss?",[ids[2]]:"take care of you"}});
  {
    const {characterCandidates,requestCharacterEvent}=await import("../src/engine/living.ts");
    const {eventChoice}=await import("../src/engine/eventChoice.ts");
    const lean=structuredClone(w);
    lean.models.lean_mode=true;
    const speaker=lean.people[a.id];
    const calls=bodies.length;
    check("lean mode offers an eligible character without generating anything",characterCandidates(lean).some(p=>p.id===a.id) && bodies.length===calls);
    const {weeklyCheckIn,takeCheckIn}=await import("../src/engine/living.ts");
    const quietWeek=structuredClone(lean);
    quietWeek.people={[a.id]:quietWeek.people[a.id]};
    quietWeek.events=[];
    quietWeek.asks=[];
    quietWeek.reports.push({week:quietWeek.arcology.week-1} as never);
    const rotation=structuredClone(quietWeek);
    const lead=rotation.people[a.id];
    lead.persona.interests=Array.from({length:12},(_,i)=>"hobby "+i);
    const offers=Array.from({length:5},()=>{
      const setup=weeklyCheckIn(rotation)?.setup;
      rotation.arcology.week++;
      return setup;
    });
    check("weekly invitations leave room for private concerns regardless of hobby count",
      offers.some(x=>x?.includes("personal in private")) && offers.every(x=>!x?.includes("mommydom")),offers);
    const local=weeklyCheckIn(quietWeek);
    check("a quiet single-character week offers a conversation without a background call",local?.person===a.id && bodies.length===calls);
    if(local){
      const blocked=structuredClone(quietWeek);
      blocked.events.push({id:"already",person:a.id} as never);
      check("a pending event takes priority over a check-in",!weeklyCheckIn(blocked) && !takeCheckIn(blocked,local.id));
      blocked.events=[];
      signalPursuit(blocked,blocked.people[a.id],"stop");
      check("closed approaches stay closed",!weeklyCheckIn(blocked));
      check("taking or skipping a check-in lasts through a reload",!!takeCheckIn(quietWeek,local.id) && !weeklyCheckIn(JSON.parse(JSON.stringify(quietWeek))) && !takeCheckIn(quietWeek,local.id));
      check("local conversation does not spend the generated event opportunity",characterCandidates(quietWeek).some(p=>p.id===a.id));
      quietWeek.arcology.week++;
      check("next week can offer a fresh check-in",weeklyCheckIn(quietWeek)?.person===a.id);
    }
    const mixed=structuredClone(speaker);
    mixed.persona.interests=["plays piano"];
    mixed.persona.goals=["save for a studio"];
    mixed.persona.fetishes=[{name:"praise",strength:90,known:false},{name:"denial",strength:28,known:true}];
    mixed.pursuit=undefined;
    const ordinary=eventChoice(lean,mixed,["There is time to play piano."]);
    const privateId=Number(ordinary.brief.match(/(\d+)\. Private preference: praise \(90\)/)?.[1]);
    check("a private motive can drive a hobby event without becoming a factual trigger",privateId>0 &&
      ordinary.accepts({motive:privateId,trigger:1},"She asks to play for you alone.") &&
      !ordinary.brief.split("Trigger choices from her circumstances")[1].split("Consider motive")[0].includes("Private preference:"));
    const opportunity=eventChoice(lean,mixed,["She asks about orgasm denial."]);
    check("a directly relevant quieter preference can take priority",opportunity.brief.includes("Consider motive "+(privateId+1)+" first"));
    const banned=structuredClone(lean);
    banned.bans=[{id:"test",week:banned.arcology.week,words:["praise"],faces:[],what:""}];
    check("a banned preference stays out of the event choices",!eventChoice(banned,mixed,[]).brief.includes("Private preference: praise"));
    signalPursuit(lean,mixed,"stop");
    check("a closed pursuit stays out of the entire decision",!eventChoice(lean,mixed,[]).brief.includes("Private preference:"));
    const selector=eventChoice(lean,speaker,["A chance to talk."]);
    check("numeric strings are accepted but out-of-range choices still fail",
      selector.accepts({motive:"1",trigger:"1"},"She holds out a hand.") && !selector.accepts({motive:"999",trigger:"1"},"She holds out a hand."));
    const before=JSON.stringify([lean.event_log,lean.goings_seen]);
    let validated=false;
    const veto=await generateWant(lean,speaker,[reason],"",()=>{validated=true;return false;});
    check("rejected drafts do not spend the character's cooldown",validated && !veto && before===JSON.stringify([lean.event_log,lean.goings_seen]));
    const invitation=await requestCharacterEvent(lean,a.id);
    check("a requested event uses the character's ready initiative in lean mode",invitation?.person===a.id && !!invitation.proposal);
    if(invitation) {
      lean.events.push(invitation);
      const count=bodies.length;
      check("an unanswered event blocks duplicate requests",!await requestCharacterEvent(lean,a.id) && count===bodies.length);
    }
  }
  const e=await generateWant(w,a,[reason],"");
  check("the model supplies a real offer and an unexecuted intention",!!e?.proposal && e.options.length===3);
  if(e){
    w.events.push(e);
    const {replyToProposal}=await import("../src/engine/moments.ts");
    const counter=structuredClone(w);
    const beforeReply=JSON.stringify(counter.people[a.id].pursuit);
    const question="Could we talk about that after dinner instead?";
    const mid=replyToProposal(counter,e.id,question);
    const conversation=momentsOf(counter).find(m=>m.id===mid);
    check("a custom next step carries the actual invitation and exact reply into chat",!!conversation && conversation.queuedReply===question && conversation.log[0].text===e.seed.trim() && conversation.person===a.id);
    check("a counteroffer does not accept, defer or double-submit",JSON.stringify(counter.people[a.id].pursuit)===beforeReply && !counter.events.some(x=>x.id===e.id) && !replyToProposal(counter,e.id,"Yes"));
    const yes=structuredClone(w);
    check("an explicit typed yes accepts only one step",!!replyToProposal(yes,e.id,"Yes, please.") && yes.people[a.id].pursuit?.stage===1);
    const stop=structuredClone(w);
    check("a typed boundary still stops the invitation",!!replyToProposal(stop,e.id,"Stop.") && !!stop.people[a.id].pursuit?.stopped);
    const later=structuredClone(w);
    check("a typed pause still defers the invitation",!!replyToProposal(later,e.id,"Not now") && later.people[a.id].pursuit?.last?.result==="later");
    resolveDynamic(w,e,"plan:yes");
    const {initiativeStatus,onHold}=await import("../src/engine/pursuits.ts");
    check("a welcomed idea remains active during the scheduling cooldown",!onHold(w,a) && initiativeStatus(w,a).startsWith("Next check"));
    const tired=structuredClone(a);
    tired.health.energy=5;
    check("the status explains a blocked initiative",initiativeStatus(w,tired)==="Low energy");
    check("one response advances once and persists after reload",JSON.parse(JSON.stringify(a)).pursuit.stage===1 && !resolveDynamic(w,e,"plan:yes"));
    w.arcology.week++;tickPursuit(w,a);
    check("the next idea persists privately during the wait",!!a.pursuit?.intention?.includes(idea) && !pursuitBrief(w,a).includes(idea));
    for(let i=0;i<3;i++){w.arcology.week++;tickPursuit(w,a)}
    check("the plan returns when ready, without inventing completion",pursuitBrief(w,a).includes(idea));
    const {personalFloor}=await import("../src/engine/pursuits.ts");
    const {floorFor}=await import("../src/engine/speaking.ts");
    const resumed=personalFloor(w,a,"Hi",floorFor(a,"Hi"),"resumed");
    check("welcomed preferences and next intention reach direct dialogue",ids.every(id=>resumed.activePreferences?.includes(id)) && resumed.direction?.includes(idea));
    const next=structuredClone(w);
    const nextPerson=next.people[a.id];
    nextPerson.persona.fetishes.push({name:"praise",strength:9,known:false});
    const {pickWants}=await import("../src/engine/wants.ts");
    next.people={[a.id]:nextPerson};
    const picked=pickWants(next)[0];
    bodies.length=0;
    reply=JSON.stringify({title:"A signal",situation:"In the study she holds out two fingers.",dialogue:"How about two taps for a kiss? I'll choose the moment. I want to look after you.",invitation:"How about two taps for a kiss?",offer:"Agree on two taps",intention:"Ask about a second signal",evidence:{[ids[0]]:"I want to look after you",[ids[1]]:"I'll choose the moment",[ids[2]]:"look after you"}});
    const follow=picked && await generateWant(next,nextPerson,picked.reasons,"");
    check("a weekly follow-up uses her private intention and live profile without a player message",JSON.stringify(bodies[0]??"").includes(idea) && follow?.proposal?.stage===1 && follow.proposal.blend?.join()===ids.slice(0,3).join() && JSON.stringify(bodies[0]).includes("strength 9"));
    check("the previous intention is a goal rather than a mandatory line",!!follow && !follow.seed.includes(idea));
    check("a new week carries an answer and a wish, never a completed action",JSON.stringify(bodies[0]).includes("confirmedPerformance") && JSON.stringify(bodies[0]).includes("NEW MEETING"));
    const quieter=structuredClone(next);
    const q=quieter.people[a.id];
    const opportunity=reasonsOf(quieter,q);
    reply=JSON.stringify({title:"A compliment",situation:"She reaches out a hand.",dialogue:"I liked how you listened. Can I pick the next song?",invitation:"Let her pick the music",offer:"Let her choose",intention:"Share a favourite song",evidence:{praise:"I liked how you listened"}});
    const grounded=reply;
    reply=JSON.stringify({...JSON.parse(grounded),assumedPlayerAction:"The player has already chosen a song"});
    check("an event needing an unobserved action cannot be committed",!await generateWant(quieter,q,opportunity,""));
    reply=grounded;
    const specific=await generateWant(quieter,q,opportunity,"");
    check("a quieter situational motive can replace the scheduling focus",specific?.proposal?.blend?.join()==="praise");
    if(specific){
      quieter.events.push(specific);
      resolveDynamic(quieter,specific,"plan:yes");
      check("acceptance stores the motive actually used",q.pursuit?.focus==="praise" && q.pursuit?.blend?.join()==="praise");
    }
    const alternate=structuredClone(a);
    signalPursuit(w,alternate,"later");
    signalPursuit(w,alternate,"later");
    check("two deferrals close the subject",!!alternate.pursuit?.stopped);
    const recovering=structuredClone(a);
    recovering.health.recovery_weeks=2;
    check("recovery suspends a ready proposal",!activePlan(w,recovering));
    const edited=structuredClone(a);
    edited.persona.fetishes=[];
    check("an editor change suppresses an obsolete plan immediately",!activePlan(w,edited));
    signalPursuit(w,a,"later");
    check("deferral puts the plan on hold",!activePlan(w,a));
    w.arcology.week+=4;
    tickPursuit(w,a);
    check("a deferral does not erase progress",activePlan(w,a)?.stage===1);
    signalPursuit(w,a,"stop");
    w.arcology.week+=50;tickPursuit(w,a);
    check("time cannot undo a refusal",!activePlan(w,a)&&!reasonsOf(w,a).some(r=>r.tag==="pursuit"));
    signalPursuit(w,a,"resume");
    w.arcology.week++;tickPursuit(w,a);
    check("reopening starts from scratch",activePlan(w,a)?.stage===0);
    signalPursuit(w,a,"fulfilled");
    check("satisfaction retires the intention",!a.pursuit?.focus&&!a.pursuit?.intention&&!activePlan(w,a));
    w.arcology.week+=6;a.persona.fetishes=[];tickPursuit(w,a);
    check("removed interests stay gone",!activePlan(w,a));
  }
}

g.fetch = oldFetch;
if (hadLS) g.localStorage = oldLS; else delete g.localStorage;
if (!hadLoc) delete g.location; else g.location = oldLoc;

// The voice: no screenwriter lines, outsiders fold when the owner is angry, and the player's word
// on how she talks beats the voice the game wrote for her.
{
  const { PLAIN_RULES } = await import("../src/engine/style.ts");
  const { HOUSE_STYLE } = await import("../src/engine/prompts.ts");
  const { propsAgain } = await import("../src/engine/moments.ts");
  const { setSpeech } = await import("../src/engine/voice.ts");
  check("the writer is told nobody talks like a screenwriter", /NOBODY TALKS LIKE A SCREENWRITER/.test(PLAIN_RULES) && /built to a closing line/.test(PLAIN_RULES));
  check("and that a threatened outsider is frightened, not brave", /they are frightened/.test(HOUSE_STYLE) && /belongs in a film/.test(HOUSE_STYLE));
  const { soundsLikeAnalysis, RECORD_RULES } = await import("../src/engine/style.ts");
  check("a record written as a relationship contract is caught", soundsLikeAnalysis("When she names a price he pays it or he says no plainly, and neither of them pretends the money was a favour") && soundsLikeAnalysis("Chloé has told you plainly that paying her is the one thing she named and you agreed to, and that being paid for her cock is not the same as being kept."));
  check("and a concrete one isn't", ["he talks to her soles, never her face, and she answers through them", "She tells him exactly what she wants and names the price, and he pays it without blinking", "she pretends to be asleep when he comes in", "he pays her in cash, left on the dresser, before she touches him"].every((x) => !soundsLikeAnalysis(x)));
  check("jokes land on the first read, and nobody reacts to what wasn't shown", /has to land on the first read/.test(PLAIN_RULES) && /Show what happened before anyone reacts to it/.test(PLAIN_RULES));
  check("and the write-up is told to keep what happened, not what it meant", /HOW TO WRITE WHAT'S KEPT/.test(RECORD_RULES));
  check("nobody announces their own kink or recites the arrangement", /NOBODY ANNOUNCES WHO THEY ARE/.test(PLAIN_RULES) && /reading the card aloud through her mouth/.test(PLAIN_RULES) && /live in how she acts/.test(PLAIN_RULES));
  const replies = [
    `Chloé turns the gold band on her wrist. "I know what I am," she says.`,
    `Her fingers stop on the gold band. "I know what I am, Madame."`,
  ];
  const again = propsAgain(replies, ["Chloé"]);
  check("a prop the narration keeps going back to is named", again.includes("gold band"), again);
  check("but what people say isn't, since that's the plot", !again.some((k) => /know what/.test(k)), again);
  const girl = Object.values(s.people).find((p) => p.status === "owned")!;
  girl.persona.voice = { ...(girl.persona.voice ?? {}), diction: "Plain, careful English.", never_says: ["Uses slang like 'like'."], example_lines: ["Yes, Master."] } as never;
  setSpeech(girl, "Valley girl, talks like a typical eighteen-year-old");
  const said = personCard(s, girl, "");
  check("the player's word on how she talks wins on her card", /SPEECH STYLE: Valley girl[^\n]*The player set this/.test(said) && !/Plain, careful English/.test(said) && !/Uses slang like/.test(said), said.match(/SPEECH STYLE[^\n]*/)?.[0]);
}
{
  const { HOUSE_STYLE, CONVERSATION } = await import("../src/engine/prompts.ts");
  check("the narrator knows the arcology's soldiers carry rifles and drones, not swords", /THE OWNER.S FORCES lists further down/.test(HOUSE_STYLE) && /no faces, names, moods or opinions/.test(HOUSE_STYLE));
  check("and never writes the owner's orders for him", /rather than inventing the owner's line/.test(CONVERSATION) && /rather than putting a speech in the owner's mouth/.test(CONVERSATION));
}

// Compare the same person before and after direct edits, without regenerating
// her voice, simulating a week or relying on a model to produce a lucky answer.
{
  const { characterFacts } = await import("../src/engine/characterFacts.ts");
  const world = newGame({ seed: "edited-facts", starting_slaves: 4 } as never);
  const [a,b] = Object.values(world.people).filter(x => x.age >= 18 && x.status === "owned");
  const facts = (query = "") => characterFacts(world,a,query);
  a.origin.acquired_how = "conjured";
  a.origin.acquired_week = world.arcology.week;
  a.ways = [{ week: world.arcology.week, text: "regular Friday lunches" }];
  a.origin.background = "moved here at the market";
  a.skills.combat = 0;
  const first = facts();
  check("a conjured woman has no inherited arrival story or invented routine", first.includes("conjured") && !first.includes("regular Friday lunches") && !first.includes("at the market"));
  a.counters.firstContactWeek = world.arcology.week;
  a.skills.combat = 89;
  a.skills.management = { clinic: 80 };
  check("combat, management and established habits are live", !first.includes("expert in combat") && facts().includes("expert in combat") && facts().includes("expert at clinic management") && facts().includes("regular Friday lunches"));
  a.parents = { mother: b.id };
  world.edges.push({ from: a.id, to: b.id, roles: ["mentor"], warmth: 0, trust: -80, attraction: 0, power: 0, weeks_known: 1 });
  check("relationships stay directional and references resolve to names", facts().includes("mother " + b.name) && facts().includes("mentor, distrusts"));
  a.health.injuries = [{what: "bruised elbow", severity:"grave", week:world.arcology.week}];
  a.body.marks = [{kind:"tattoo", what:"blue heron", where:"right arm", week:world.arcology.week}];
  a.legwear = "long stockings";
  a.look = { glasses: true };
  check("visible changes and severity are supplied", ["bruised elbow", "blue heron", "long stockings", "glasses"].every(x => facts().includes(x)));
  const { conversationCard } = await import("../src/engine/prompts.ts");
  check("both live narrator paths carry the new facts", conversationCard(world,a).includes("blue heron") && personCard(world,a).includes("expert at clinic management"));
  a.health.injuries[0].healed_week = world.arcology.week;
  check("healed injury drops out immediately", !facts().includes("bruised elbow"));
  a.economics.income_last_week = 8175;
  a.body.weight_kg = 62;
  check("specific questions retrieve the matching data only", facts("What did you earn?").includes("8175") && !facts("How much do you weigh?").includes("8175") && facts("How much do you weigh?").includes("62 kg") && !facts("Hi").includes("62 kg"));
  a.status = "free";
  a.free_life = { how: "papers", district: "verge", job:"cook", fortune:-70, stance:"grateful" };
  check("free citizens carry their current circumstances instead of the old ledger", facts("money").includes("struggling") && facts().includes("grateful") && !facts("money").includes("8175"));
}
