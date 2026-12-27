/** Character identity, live conversation and provider compatibility. */
import { check } from "./harness.ts";

const store: Record<string, string> = {};
const g = globalThis as unknown as Record<string, unknown>;
const hadLS = "localStorage" in g, oldLS = g.localStorage, oldFetch = g.fetch, hadLoc = "location" in g, oldLoc = g.location;
g.localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } };
if (!hadLoc) g.location = { origin: "http://test" };
const { setApiKey } = await import("../src/config.ts");
const { newGame } = await import("../src/engine/state.ts");
const { varyAttachment, UNDER_THREAT } = await import("../src/engine/character.ts");
const { takePlan, planFilter, agendaBrief, MIND } = await import("../src/engine/agenda.ts");
const { voiceMiss, dialsOf, languageLine } = await import("../src/engine/speech.ts");
const { writePortrait, dueForPortrait, portraitLines, proseSentence } = await import("../src/engine/likeness.ts");
const { personCard, HOUSE_STYLE, CONVERSATION } = await import("../src/engine/prompts.ts");
const { openMoment, playMoment, momentsOf } = await import("../src/engine/moments.ts");
const { say, registerOf } = await import("../src/engine/voice.ts");
const { rng } = await import("../src/engine/rng.ts");
setApiKey("sk-test");

const s = newGame({ seed: "voices", starting_slaves: 12 } as never);
s.models.narrator_model = "test/model";
const women = Object.values(s.people).filter((p) => p.status === "owned" && p.age >= 18);

/* ── the same sentence for every anxious woman ─────────────────────────────────────────────── */
const anxious = Object.values(newGame({ seed: "anxious-house", starting_slaves: 30 } as never).people).filter((p) => p.persona.attachment.style === "anxious");
check("anxious women don't all get one sentence for how they take a threat", new Set(anxious.map((p) => p.persona.attachment.under_threat)).size >= Math.min(3, anxious.length), anxious.map((p) => p.persona.attachment.under_threat));
const old = women[0];
old.persona.attachment = { style: "anxious", under_threat: "gets clingy and keeps asking if she's done something wrong", soothed_by: "company and reassurance" };
varyAttachment(old);
check("an older save's stock line is given one of the variants", UNDER_THREAT.anxious.includes(old.persona.attachment.under_threat));
const keep = { ...old.persona.attachment };
varyAttachment(old);
check("and the same one every time", old.persona.attachment.under_threat === keep.under_threat && old.persona.attachment.soothed_by === keep.soothed_by);
old.persona.attachment.under_threat = "sings to herself, loudly";
varyAttachment(old);
check("a line somebody wrote for her is left alone", old.persona.attachment.under_threat === "sings to herself, loudly");

/* ── the plan, off the front of a reply ────────────────────────────────────────────────────── */
const her = women[1], two = women[2];
const first = (p: typeof her) => p.name.split(" ")[0];
const ann = { ...her, name: "Ann" }, anna = { ...two, name: "Anna" };
const separate = takePlan("<plan>Anna | WANTS: Ann to leave | LIE: busy => free</plan>", [ann, anna]);
check("similar names and mentions in goals don't steal a speaker's plan", separate.wants[two.id] === "Ann to leave" && !separate.wants[her.id] && separate.lies[two.id]?.truth === "free");
const twins = [ann, { ...two, name: "Ann" }];
const shared = takePlan(`<plan>ANN [${two.id}] | WANTS: lunch\nAnn | WANTS: dinner</plan>`, twins);
check("duplicate first names require a label and never guess", shared.wants[two.id] === "lunch" && !shared.wants[her.id]);
const { conversationalVoice } = await import("../src/engine/speech.ts");
const ordinary = { ...her, body: { ...her.body, voice: 2 as const }, persona: { ...her.persona, speech_own: false } };
const cue = conversationalVoice(ordinary);
check("voice survives reloading", !!cue && cue === conversationalVoice(JSON.parse(JSON.stringify(ordinary))));
check("similar women get different ways to make a point", new Set(Array.from({ length: 32 }, (_, i) => conversationalVoice({ ...ordinary, id: "similar" + i }))).size >= 4);
check("custom speech wins", !conversationalVoice({ ...ordinary, persona: { ...ordinary.persona, speech_own: true } }));
check("mute women get no spoken cue", !conversationalVoice({ ...ordinary, body: { ...ordinary.body, voice: 0 } }));

const planned = takePlan(`<plan>\n${first(her)} | WANTS: a day off to see the market | KEEPING BACK: she broke the vase | NOTICED: he hasn't slept\n</plan>\n\n"Master," she says.`, [her, two]);
check("the plan comes off the prose", planned.prose === `"Master," she says.`, planned.prose);
check("and what she's after is kept, by her id", planned.wants[her.id] === "a day off to see the market", planned.wants);
const cut = takePlan(`<plan>\n${first(her)} | WANTS: more food\n\nShe eats.`, [her]);
check("a plan cut off before it closed still never reaches the player", cut.prose === "She eats." && cut.wants[her.id] === "more food", cut);
check("a reply with no plan is left as it is", takePlan("She eats.", [her]).prose === "She eats.");

let streamed = "";
const f = planFilter((c) => { streamed += c; });
for (const c of ["<pl", "an>\nX | WANTS: y", "\n</pla", "n>\n\nShe ", "nods."]) f.push(c);
check("streaming holds the plan back and lets the scene through", streamed === "She nods.", streamed);
streamed = ""; f.reset();
for (const c of ["She ", "nods."]) f.push(c);
check("and lets a reply with no plan straight through", streamed === "She nods.", streamed);

/* ── her material, and how far her head reaches ────────────────────────────────────────────── */
her.persona.intelligence = "brilliant";
her.persona.goals = ["to run the kitchen one day"];
her.persona.fetishes = [{ name: "footworship", strength: 80, known: false }];
const mo = { id: "mo-x", log: [{ role: "you" }], agenda: { [her.id]: "a day off" } };
const brief = agendaBrief(s, mo, [her]);
check("the plan is asked for first", /Start your reply with a block between <plan> and <\/plan>/.test(brief));
check("a brilliant woman is told she sees two steps on", brief.includes(MIND.brilliant));
check("what she was after last time carries on", /Last time she was after this: a day off/.test(brief));
her.persona.fetishes = [{ name: "footworship", strength: 80, known: true }];
check("a fetish he already knows about isn't something she's keeping back", !agendaBrief(s, mo, [her]).includes("worshipped"));

/* ── her voice, checked in code ────────────────────────────────────────────────────────────── */
her.persona.speech = { ...dialsOf(her), sentence: 20, words: 70, fumble: 0.1, swearing: 0 };
two.persona.speech = { ...dialsOf(two), sentence: 4, words: 12, fumble: 0.1, swearing: 0 };
const clipped = ["No.", "Fine.", "The kitchen.", "Not now.", "Later, maybe."];
check("a clipped reply from a woman who runs on is caught", /sentences came out at/.test(voiceMiss(her, clipped)), voiceMiss(her, clipped));
const long = ["I went down to the kitchen first thing because the bread wasn't going to make itself and nobody else was up, and then the oven wouldn't light, so I was on my knees with the matches for half an hour.", "And that's why I'm late, I'm sorry, I know you hate it when I'm late but the oven really is a nightmare and I've told them about it twice now."];
check("a reply in her own rhythm isn't", voiceMiss(her, long, [two]) === "", voiceMiss(her, long, [two]));
const terse = ["Kitchen. Oven broke. Matches.", "Half an hour. Sorry. Told them.", "Twice. Nobody listens. Never.", "Bread's late. My fault. Fine.", "Done now. Back to work. Yes.", "Flour everywhere. Cleaned it. Mostly.", "Oven's fine now. Probably. Ask Ana."];
check("speech nearer a housemate's numbers than her own is named as hers", new RegExp(`sounding like ${first(two)}`).test(voiceMiss(her, terse, [two])), voiceMiss(her, terse, [two]));

/* ── the portrait ──────────────────────────────────────────────────────────────────────────── */
const bodies: { model: string; messages: { content: string }[] }[] = [];
let portraitReply = "";
let sceneReplies: string[] = [];
g.fetch = async (_u: string, init: { body: string }) => {
  const body = JSON.parse(init.body);
  bodies.push(body);
  const sys = body.messages[0].content as string;
  const content = sys.includes("You write a portrait of one woman") ? portraitReply
    : sys.includes("You are the Bookkeeper") ? "{}"
    : sceneReplies.shift() ?? "She waits.\n\nOPTIONS:\n- a\n- b\n- c\n- d";
  return new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 });
};
her.persona.voice = { diction: "Terse.", tics: ["counts on her fingers"] };
her.persona.core_traits = ["holds grudges and keeps score", "terse"];
her.persona.texture = ["can't stand a dirty pan"];
const longPara = "She is the kind of woman who will tell you about the bread before you ask, and then about the oven, and then about the girl who left the oven on the week before last, because to her it's all one story and the story is about how nobody listens. ".repeat(3).trim();
portraitReply = JSON.stringify({
  portrait: `${longPara}\n\nShe says "Master" like a word she found in a drawer, and she means it.`,
  anecdotes: ["Back in Lyon she once kept a bakery open through a strike by baking in her own flat and carrying the loaves down four flights, and told the union man he could eat or leave.", "Here she reorganised the pantry in a night without being asked and then sulked for a week because nobody noticed.", "The first time he had her, she told him afterwards that she'd expected worse and that it was fine, and asked for a towel.", "She taught the new girl to knead and then took the credit for the bread at dinner."],
  lines: { open: ["You wanted me, Master?", "Here, Master, flour and all."], tender: ["That's kind, Master."], praise: ["About time somebody said, Master."], dismiss: ["Back to the ovens, then, Master."], mock: ["If you say so, Master."] },
});
check("a woman with a voice and no portrait is due one", dueForPortrait(s).includes(her));
const ok = await writePortrait(s, her);
check("her portrait is written", ok && !!her.persona.portrait && her.persona.portrait.length > 300, her.persona.portrait);
check("with no quotation marks in it", !/["“”]/.test(her.persona.portrait ?? ""));
check("and four anecdotes", her.persona.anecdotes?.length === 4);
check("and her own lines, with her title as a slot", her.persona.own_lines?.lines.open?.[0] === "You wanted me, {you}?", her.persona.own_lines);
check("written for the register she's in", her.persona.own_lines?.reg === registerOf(her));
check("and she's not due another until she's read again", !dueForPortrait(s).includes(her));
her.persona.grown_week = s.arcology.week + 1;
check("then she is", dueForPortrait(s).includes(her));
her.persona.portrait_week = her.persona.grown_week;
const writerSaw = bodies.at(-1)!.messages[1].content;
check("the portrait writer is told her pace", /HER RHYTHM[\s\S]*about 20 words/.test(writerSaw), writerSaw.match(/HER RHYTHM[^\n]*\n[^\n]*/)?.[0]);
check("prose is measured for its pace", proseSentence("One two three four. One two three four five six.") === 5);

// A portrait far off her pace is asked for again.
const before = bodies.length;
const short = { ...JSON.parse(portraitReply), portrait: "She bakes. She sulks. She keeps score. She is late. She is sorry. She is not sorry. ".repeat(6) };
const right = JSON.parse(portraitReply);
let n = 0;
g.fetch = async (_u: string, init: { body: string }) => {
  bodies.push(JSON.parse(init.body));
  const content = JSON.stringify(n++ === 0 ? short : right);
  return new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 });
};
await writePortrait(s, her);
check("a portrait in clipped sentences for a woman who runs on is written again", bodies.length - before === 2 && /came out in sentences of about/.test(bodies.at(-1)!.messages[1].content));
check("and the one nearer her pace is kept", !!her.persona.portrait?.startsWith("She is the kind of woman"));

/* ── her card ──────────────────────────────────────────────────────────────────────────────── */
her.persona.exchanges = [{ you: "How are you?", her: "Tired. The rain kept me up." }];
her.persona.voice = { ...her.persona.voice, example_lines: ["I am the bread, Master."] };
check("a first encounter has no recycled anecdotes", !personCard(s, her).includes("THINGS SHE HAS DONE"));
her.counters.talks = 1;
const card = personCard(s, her, "");
check("her card leads with who she is, in prose", /WHO SHE IS \(this is her/.test(card) && card.includes("She is the kind of woman"));
check("with two of her anecdotes", /THINGS SHE HAS DONE[^\n]*Another time,/.test(card));
check("the portrait cannot displace live traits", card.includes("LIVE PERSONALITY") && card.includes(her.persona.core_traits[0]));
check("no dialogue quotas under a portrait", !card.includes("HOW SHE TALKS, IN NUMBERS"));
check("and no sample lines", !card.includes("Tired. The rain kept me up.") && !card.includes("I am the bread"));
her.origin.nationality = "French";
delete (her.persona as { speech?: unknown }).speech;
check("her English is still said", !languageLine(her) || /English fluency/.test(personCard(s, her, "")));
const a = portraitLines(s, her).join(), b = portraitLines(s, her).join();
check("the anecdotes hold still within a scene", a === b);
const shown = new Set<string>();
for (let k = 0; k < 6; k++) { (s.moments ??= []).push({ id: `x${k}` } as never); shown.add(portraitLines(s, her)[1]); }
check("and turn over from one scene to the next", shown.size >= 2, shown.size);
s.moments = [];
delete her.counters.talks;
her.persona.speech_own = true; her.persona.speech_pattern = "valley girl, like, totally";
check("what the player wrote about how she talks still goes on as written", personCard(s, her, "").includes("SPEECH STYLE: valley girl, like, totally"));
her.persona.speech_own = undefined;
const plain = personCard(s, two, "");
check("a woman with no portrait yet gets live behavior without samples or quotas", /PERSONALITY:/.test(plain) && plain.includes("LIVE PERSONALITY") && !/HOW SHE TALKS, IN NUMBERS/.test(plain) && !/SAMPLE EXCHANGE|VOICE SAMPLES/.test(plain));

/* ── the canned lines are hers ─────────────────────────────────────────────────────────────── */
// Returning speakers can use their generated openers. A stranger gets an introduction.
her.counters.talks = 1;
const said = new Set(Array.from({ length: 12 }, (_, i) => say(s, her, "open", rng(`o${i}`))));
check("her stock opener is her own", [...said].every((x) => x.startsWith("You wanted me,") || x.startsWith("Here,")), [...said]);
her.persona.own_lines = { ...her.persona.own_lines!, reg: registerOf(her) === "timid" ? "warm" : "timid" };
check("and only while she's in the register it was written for", ![...new Set(Array.from({ length: 12 }, (_, i) => say(s, her, "open", rng(`o${i}`))))].some((x) => x.startsWith("You wanted me,")));

delete her.counters.talks;

/* ── a scene: the plan, kept; her voice, checked ───────────────────────────────────────────── */
g.fetch = async (_u: string, init: { body: string }) => {
  const body = JSON.parse(init.body);
  bodies.push(body);
  const sys = body.messages[0].content as string;
  const content = sys.includes("You are the Bookkeeper") ? "{}" : sceneReplies.shift() ?? "She waits.\n\nOPTIONS:\n- a\n- b\n- c\n- d";
  if (body.stream) {
    const frames = content.split(/(?=OPTIONS:)/).map((chunk) => "data: " + JSON.stringify({ choices: [{ delta: { content: chunk } }] }) + "\n\n");
    return new Response(frames.join("") + "data: [DONE]\n\n");
  }
  return new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 });
};
her.persona.speech = { ...dialsOf(her), sentence: 20, words: 60, fumble: 0.1, swearing: 0 };
her.psyche.relaxation = 0; her.psyche.arousal = 0; her.health.energy = 80;
const opts = "\n\nOPTIONS:\n- a\n- b\n- c\n- d";
sceneReplies = [`<plan>\n${first(her)} | WANTS: the key to the pantry | KEEPING BACK: nothing | NOTICED: his shirt is torn\n</plan>\n"I was in the kitchen all morning because the oven went out again and I had to relight it on my knees with the long matches, and I thought you'd want the bread on time so I stayed until it was done," she says.${opts}`];
const id = openMoment(s, { person: her.id, title: "With her", source: "encounter", happened: "", ready: true });
const r1 = await playMoment(s, id, "Where were you?");
const m = momentsOf(s).find((x) => x.id === id)!;
const asked = bodies.filter((x) => x.messages[0].content.includes("You continue a scene")).at(-1)!.messages[1].content;
check("the latest message appears only once", asked.split("Where were you?").length === 2);
check("the pending first line is not a previous conversation", asked.includes("FIRST CONTACT"));
check("the scene has her live priorities without a mandatory agenda", asked.includes("LIVE PERSONALITY") && !asked.includes("WHAT SHE'S AFTER (decide this first)"));
check("the plan never reaches the player", !r1.prose.includes("<plan>") && !r1.prose.includes("WANTS:") && r1.prose.startsWith('"I was in the kitchen'), r1.prose);
check("what she was after is kept on the scene", m.agenda?.[her.id] === "the key to the pantry", m.agenda);
sceneReplies = ['"No."'];
const n0 = bodies.length;
const r2 = await playMoment(s, id, "And now?");
const next = bodies.slice(n0).filter((x) => x.messages[0].content.includes("You continue a scene"));
check("the next reply remembers the first exchange", !next[0].messages[1].content.includes("FIRST CONTACT"));
check("a private plan does not force her to pursue the same subject", !next[0].messages[1].content.includes("the key to the pantry"));
check("a complete one-word reply is kept without a style retry or forced choices", next.length === 1 && r2.prose === '"No."' && !m.options.length, r2.prose);

sceneReplies = ["<plan>nothing</plan>", '"Kitchen."'];
let preview = "", resets = 0;
const kept = await playMoment(s, id, "Where?", { onDelta: chunk => { preview += chunk; }, onReset: () => { resets++; } });
check("a genuinely empty reply still retries without leaking a plan", resets === 1 && preview.includes("Kitchen") && !preview.includes("<plan>") && kept.prose === '"Kitchen."', { resets, preview });

{
  const w=structuredClone(s);
  const before=bodies.length;
  const bad='<plan>WANTS: the entire ledger</plan>"Say it plain." She rehearses the filing order again.\n\nOPTIONS:\n- Take the ledger';
  sceneReplies=[bad,'"Come with me."'];
  const result=await playMoment(w,id,"Work still ok?");
  const calls=bodies.slice(before);
  check("a stock phrase triggers a whole new reply",result.prose==='"Come with me."' && calls.filter(c=>c.messages[0].content.includes("You continue a scene")).length===2);
  check("discarded details never reach memory, options or the rewrite",!JSON.stringify([momentsOf(w),calls]).includes("the entire ledger") && !JSON.stringify([momentsOf(w),calls]).includes("filing order"));
  sceneReplies=[bad,'She says it plainly. "Fine."'];
  const start=bodies.length;
  const failed=await playMoment(w,id,"Ready?");
  check("a second failure stops before bookkeeping",!failed.ok && !failed.prose && bodies.length===start+2 && !JSON.stringify(momentsOf(w)).includes("filing order"));
  sceneReplies=['"Fine."'];
  const count=bodies.length;
  await playMoment(w,id,"Say it plain.");
  check("player words are unaffected",bodies[count].messages[1].content.includes("Say it plain.") && bodies.slice(count).filter(c=>c.messages[0].content.includes("You continue a scene")).length===1);
  const {runTurn}=await import("../src/engine/turn.ts");
  w.scene.present=[her.id];
  sceneReplies=['"Say it plain."','"Coffee?"'];
  const room=await runTurn(w,"Morning.","say");
  check("room dialogue replaces the entire draft too",room.prose==='"Coffee?"' && w.history.at(-1)?.prose===room.prose);
  const {historyForDialogue}=await import("../src/engine/slop.ts");
  check("past narration keeps the event without repeating the delivery cue",historyForDialogue("She says it plain. The window closes.")==="She says it. The window closes.");
}

{
  const {floorFor,readExchange}=await import("../src/engine/speaking.ts");
  const w=structuredClone(s), actor=w.people[her.id];
  actor.body.voice=1;
  actor.persona.interests=["restores radios"];
  actor.persona.speech={...dialsOf(actor),words:95};
  actor.psyche.state="intact"; actor.health.energy=99; actor.health.illness=0;
  actor.psyche.relaxation=2; actor.bond.fear=0; actor.agreements=[];
  const talker=structuredClone(actor);
  Object.assign(talker.persona,{gregariousness:1,texture:[],values:[],goals:[],talents:[],fetishes:[]});
  Object.assign(talker.health,{health:95,recovery_weeks:0,injuries:[]});
  const chat={recent:"",step:0,alone:true};
  const hello=floorFor(talker,"Hey Mia",chat);
  check("an outgoing speaker brings a real interest to a greeting",!!hello.contributing && hello.direction.includes("restores radios"));
  check("a recently discussed interest is not pitched again",!floorFor(talker,"What's new?",{...chat,recent:"We talked about radios."}).direction.includes("restores radios"));
  check("an unanswered choice comes first",!floorFor(talker,"Hey Mia",{...chat,pending:true}).contributing);
  check("acknowledgements can still end",!floorFor(talker,"Ok",chat).contributing);
  talker.persona.gregariousness=0;
  check("changing only gregariousness changes who leads",!floorFor(talker,"Hey Mia",chat).contributing);
  talker.persona.gregariousness=1;
  talker.health.energy=10;
  check("exhaustion can override sociability",!floorFor(talker,"Hey Mia",chat).contributing);
  talker.health.energy=99;
  talker.persona.interests=["teaching the other girls"];
  check("no new housemates from topic selection",!floorFor(talker,"Hey Mia",chat).direction.includes("other girls"));
  talker.persona.interests=["restores radios"];
  const world=structuredClone(w);
  world.people[talker.id]=talker;
  const visit=openMoment(world,{person:talker.id,title:"Coffee",source:"encounter",happened:"You arrive.",ready:true});
  const prompts:string[]=[];
  for(const [input,answer] of [
    ["Hey Mia",{say:"I'd love to fix a radio."}],
    ["I was worried about the manager. How's the new guy?",{say:"Which one?"}],
    ["Even the new guy?",{say:"I'd like to meet him.",pending:"meet the new guy"}]
  ] as const) {
    const firstCall=bodies.length;
    sceneReplies=[JSON.stringify(answer)];
    await playMoment(world,visit,input);
    prompts.push(bodies[firstCall].messages[1].content);
  }
  const coffee=momentsOf(world).find(m=>m.id===visit)!;
  check("the live greeting supplies a personal subject",prompts[0].includes("Take the lead. Her interest: restores radios"));
  check("follow-up invites a personal take without conflating people",prompts[2]?.includes("Keep different people distinct") && !prompts[2].includes("Take the lead."));
  check("flat statistics do not end an active exchange",!coffee.winding && coffee.flat===3 && coffee.agenda?.[talker.id]==="meet the new guy",[coffee.winding,coffee.flat,coffee.agenda,coffee.log,prompts.length]);
  const story="I like figuring out why a radio went quiet.\n\nThe best part is hearing music come through again.";
  sceneReplies=[JSON.stringify({say:story})];
  world.models.narrator_model="deepseek/deepseek-v4.1-flash";
  const requestIndex=bodies.length;
  const storyReply=await playMoment(world,visit,"Tell me more about radios.");
  const [system,request]=bodies[requestIndex].messages;
  check("live dialogue requests the narrator selected in this save", bodies[requestIndex].model===world.models.narrator_model);
  check("open questions invite multiple paragraphs inside a single speech",system.content.includes("two short paragraphs") && system.content.includes("\\n\\n") && request.content.includes("two or three short paragraphs"));
  check("spoken paragraphs survive in the scene and its log",storyReply.prose==='"'+story+'"' && coffee.log.at(-1)?.text===storyReply.prose,storyReply.prose);
  const correction="I didn't ask why you're telling me. Anything else you want to post hoc explain?";
  const terse=floorFor(actor,correction);
  check("criticism gives the player back the floor",terse.correction);
  const next=floorFor(actor,"Continue.",chat);
  const movement="She braces one knee against the side of the bench and leans across the radio to reach the tuning dial.";
  const speech=Array.from({length:8},(_,i)=>"I spent "+i+" days trying to get that old receiver to pick up the local station.").join(" ");
  const after="The dial settles.\n\nA clear note comes through the speaker.";
  const complete=readExchange(JSON.stringify({before:movement,say:speech,act:after}),next);
  check("short input allows developed narration around a long reply",complete.prose===[movement,'"'+speech+'"',after].join("\n") && next.tokens>=1200);
  check("a dialogue-only continuation gets a narrative retry",!!readExchange(JSON.stringify({say:"Right."}),next).invalid);
  check("silent physical continuation is not quiet",next.continuation===true && readExchange(JSON.stringify({before:movement}),next).prose===movement);
  check("narration never supplies a player turn",!!readExchange(JSON.stringify({before:"Player: yes"}),next).invalid);
  check("long action survives without speech",readExchange(JSON.stringify({act:movement}),next).prose===movement);
  check("malformed dialogue is never rendered",!!readExchange('{"say":"cut off',terse).invalid);
  const formatted=readExchange(JSON.stringify({before:'*She points to "FM".*',say:'**“Ready?”**',act:17,aim:"private"}),terse);
  check("a stray number or emphasis cannot erase a readable reply",formatted.prose==='She points to "FM".\n"Ready?"');
  check("local models can send paragraphs and dialogue aliases",readExchange('{"narration":["One.","Two."],"dialogue":"Three."}',terse).prose==='One.\nTwo.\n"Three."');
  check("literal newlines and a missing final brace recover",readExchange('{"before":"One.\nTwo.", "say":"Three."',terse).prose==='One.\nTwo.\n"Three."');
  check("plain fenced replies survive",readExchange('```text\n"Ready?"\n```',terse).prose==='"Ready?"');
  check("malformed prefixed JSON stays private",!!readExchange('Here: {"aim":"secret","say":"cut',terse).invalid);
  check("formatted player turns stay out",!!readExchange('{"act":"**Player:** yes"}',terse).invalid);
  check("mute speakers cannot talk through narration",!!readExchange('{"act":"She says “yes.”"}',{...terse,mute:true}).invalid);
  check("metadata alone is not silence",!!readExchange('{"aim":"secret","act":17}',terse).invalid);
  const grounded=readExchange(JSON.stringify({basis:"Coffee is ready.",say:"It's ready.",act:""}),terse);
  check("supporting facts stay out of the rendered line",grounded.prose==='"It\'s ready."' && !grounded.pending);
  check("quiet is a valid choice",!!readExchange('{"say":"","act":""}',terse).quiet);
  check("a change in the room can stand alone",readExchange('{"act":"She opens the window."}',terse).prose==="She opens the window.");
  const mid=openMoment(w,{person:actor.id,title:"Visit",source:"encounter",happened:"You arrive.",ready:true});
  const start=bodies.length;
  let shown="";
  sceneReplies=[JSON.stringify({aim:"I am standing here with a cup in my hand because I wanted to explain this all to you again.",act:17,pending:"lost message"}),JSON.stringify({say:"Still gorgeous, though.",act:"",pending:"another date"})];
  const answer=await playMoment(w,mid,correction,{onDelta:c=>{shown+=c;}});
  const sent=bodies.slice(start);
  check("a malformed answer is replaced before display",answer.prose==='"Still gorgeous, though."' && shown===answer.prose && sent.length===3,answer);
  check("draft and private aim never leak to the bookkeeper",!JSON.stringify(sent).includes("lost message") && !JSON.stringify(sent).includes("another date") && !JSON.stringify(sent).includes("cup in my hand"));
  check("the latest correction takes priority over pursuing an opening",!sent[0].messages[1].content.includes("PRIVATE MOTIVE for"));
  check("roleplay asks for one turn in structured fields",sent[0].messages[0].content.includes("one JSON object") && !sent[0].messages[1].content.includes("spoken words") && sent[0].messages[0].content.includes("before"));
  const recoveredStart=bodies.length;
  shown="";
  sceneReplies=[JSON.stringify({before:"*She nods.*",say:"“Ready?”",act:17})];
  const recovered=await playMoment(w,mid,"Are you ready?",{onDelta:c=>{shown+=c;}});
  check("format recovery displays the first draft once without a second generation",
    recovered.prose==='She nods.\n"Ready?"' && shown===recovered.prose && bodies.length===recoveredStart+2,recovered);
  sceneReplies=[JSON.stringify({say:"",act:""})];
  const quiet=await playMoment(w,mid,"Ok.");
  check("structured silence creates no new spoken line",quiet.ok && !quiet.prose);
}

{
  const { disposition, approachWeight, subjects, characterVoice } = await import("../src/engine/dialogue.ts");
  const { conversationCard } = await import("../src/engine/prompts.ts");
  const { markSet } = await import("../src/engine/locks.ts");
  const q = structuredClone(her);
  q.persona.gregariousness = 0;
  q.persona.interests = ["rewires old radios", "grows orchids"];
  q.persona.talents = ["translates poetry"];
  q.persona.goals = ["repair a clock"];
  q.persona.speech = { ...dialsOf(q), words: 8 };
  q.persona.speech_own = false;
  q.body.voice = 1;
  q.bond.fear = 0;
  const quiet = disposition(q), weight = approachWeight(q), before = conversationCard(s,q);
  const saved = JSON.stringify(q.persona.speech);
  q.persona.gregariousness = 1;
  markSet(q, "gregariousness");
  const after = conversationCard(s,q);
  check("one social edit changes initiative and event weight without rerolling speech", disposition(q).initiative > quiet.initiative && approachWeight(q) > weight && JSON.stringify(q.persona.speech) === saved);
  check("the conversation and narrator see the same social edit", before.includes("Prefers her own company") && after.includes("Seeks company") && personCard(s,q).includes("Seeks company") && after.includes("translates poetry"));
  check("outgoing can be terse", !disposition(q).expansive && characterVoice(q).includes("economical"));
  q.persona.gregariousness = 0;
  q.persona.speech.words = 85;
  check("reserved can enjoy a particular subject", disposition(q).expansive && subjects(q,"How are the orchids?", "old radios")[0].text === "grows orchids");
  const relaxed = disposition(q);
  q.bond.fear = 100;
  check("fear changes disclosure without rewriting temperament", disposition(q).disclosure < relaxed.disclosure);
  q.persona.speech_own = true;
  q.persona.speech_pattern = "quietly sardonic";
  check("player speech keeps priority", characterVoice(q).includes("quietly sardonic") && !characterVoice(q).includes("English fluency"));
}
{
  const { disposition, subjects, characterVoice } = await import("../src/engine/dialogue.ts");
  const { goingsCandidates } = await import("../src/engine/goings.ts");
  const { reasonsOf } = await import("../src/engine/wants.ts");
  const { eventChoice } = await import("../src/engine/eventChoice.ts");
  const { temperamentOf } = await import("../src/engine/speech.ts");
  const { dealingOf } = await import("../src/engine/tack.ts");
  const w = newGame({ seed: "live-choices", starting_slaves: 2 });
  const [q, other] = Object.values(w.people).filter(p => p.status === "owned");
  const a = q.persona, t = temperamentOf(q), speech = dialsOf(q);
  Object.assign(q.health, { energy: 100, illness: 0, recovery_weeks: 0, health: 90, injuries: [] });
  Object.assign(q.psyche, { state: "intact", active_states: [], relaxation: 0 });
  Object.assign(q.bond, { hope: 100, fear: 0, resentment: 0 });
  Object.assign(a, { gregariousness: .5, values: [], interests: ["composes sonatas"],
    goals: ["build a kiln"], talents: [], texture: [], conscience: 0 });
  Object.assign(t, { openness: 0, conscientiousness: 1, agreeableness: 0 });
  Object.assign(speech, { asks: 0, tangents: 0, directness: 1 });
  dealingOf(q).sureness = 1;
  const pursuit = () => goingsCandidates(w).find(g => g.kind === "pursuit" && g.main.id === q.id)!.weight;
  const focused = disposition(q), longTerm = pursuit();
  check("persistence favors an actual goal", subjects(q, "")[0].text === "build a kiln");
  t.conscientiousness = 0;
  check("conscientiousness changes which events get selected", pursuit() < longTerm);
  t.openness = 1; speech.asks = 1; speech.tangents = 1;
  check("a curious improviser volunteers her interest instead", subjects(q, "")[0].text === "composes sonatas" && disposition(q).curiosity > focused.curiosity);
  check("a direct question still outranks recent chatter", subjects(q,"What kind of kiln?", "she composes sonatas")[0].kind === "goal");
  w.chronicle = [];
  check("the closest real event motive reaches the model", eventChoice(w,q,["Her sonatas are on the program."]).brief.includes("Consider motive 2 first"));
  w.edges = [{ from: q.id, to: other.id, warmth: 80, trust: 0, attraction: 0, power: 0, roles: [], weeks_known: 2 }];
  other.health.health = -50;
  const friendWeight = () => reasonsOf(w,q).find(r => r.tag === "friend")!.weight;
  const distant = friendWeight();
  a.conscience = 1; t.agreeableness = 1;
  check("concern for a sick friend changes both behavior and event priority", disposition(q).tact > focused.tact && friendWeight() > distant);
  q.health.illness = 5;
  check("illness reduces capacity for conversation", disposition(q).bandwidth < focused.bandwidth && characterVoice(q).includes("Conserves effort"));
  q.health.illness = 0;
  a.intelligence = "brilliant"; a.education = 5;
  const practical = characterVoice(q);
  a.education = 95;
  check("schooling and reasoning are separate", practical.includes("concrete details") && characterVoice(q).includes("flawed premise"));
  q.body.voice = 0;
  check("a mute character keeps her priorities without a spoken style", characterVoice(q).includes("without speaking") && !characterVoice(q).includes("English fluency") && subjects(q, "")[0].kind === "interest");
}
sceneReplies = ['"Good. I’ll put the lock back together."', "OPTIONS: QUIET"];
await playMoment(s,id,"Only you have a key. I'll knock.");
const countBefore = bodies.length;
let pausePreview = "";
const pause = await playMoment(s,id,"Ok",{onDelta: c => { pausePreview += c; }});
check("a settled exchange can go quiet without new prose, stats or a forced topic", pause.ok && !pause.prose && !pausePreview && m.open && !m.options.length && !!m.winding && bodies.length === countBefore + 1);
sceneReplies = ['"Can I take it apart?"', "She removes the plate."];
await playMoment(s,id,"What do you need?");
const granted = await playMoment(s,id,"Ok");
check("the same acknowledgement can authorize a pending action", granted.prose === "She removes the plate.");

/* ── the prompt quotes no bad examples ─────────────────────────────────────────────────────── */
check("the house style quotes no clipped-dialogue examples", !/Lagos|tailor's|Stripped, Master/.test(HOUSE_STYLE + CONVERSATION));
check("or the riddle-talk it warns about", !/I am the bread|nobody asks the water/.test(HOUSE_STYLE + CONVERSATION));
check("or the euphemisms it bans", !/"womanhood"|"waves of pleasure"|"folds,"/.test(HOUSE_STYLE));

// The main room and a private conversation can have entirely different witnesses.
const { closeMoment, resumeMoment } = await import("../src/engine/moments.ts");
const { applyDiff, runActTurn } = await import("../src/engine/turn.ts");
const { digest } = await import("../src/engine/prompts.ts");
s.scene.present = [two.id];
closeMoment(s, id);
const previousWeek = s.arcology.week;
s.arcology.week += 3;
resumeMoment(s, id);
her.clothes = "green raincoat";
her.psyche.mood = "impatient";
sceneReplies = [`She nods.${opts}`];
await playMoment(s, id, "Still there?");
const latest = bodies.filter((x) => x.messages[0].content.includes("You continue a scene")).at(-1)!.messages[1].content;
const book = bodies.filter((x) => x.messages[0].content.includes("You are the Bookkeeper")).at(-1)!.messages[1].content;
check("resuming keeps the old week distinct from now", latest.includes(`prior exchange was in week ${previousWeek}`));
const live = latest.split("## CURRENT FACTS").at(-1)!;
check("the last facts before the reply reflect current dress and mood", live.includes("green raincoat") && live.includes("impatient") && live.includes("THE PLAYER'S REPLY"));
check("only actual participants reach the private bookkeeper", book.includes(`Present: ${her.id}.`) && !book.includes(`· ${two.id} =`));
check("the main room still has its own cast", s.scene.present.join() === two.id && digest(s).split("## CURRENT FACTS").at(-1)!.includes(`[${two.id}]`));
applyDiff(s, { body: [{ id: her.id, field: "clothes", value: "pink coat" }] }, "She nods.");
check("an absent woman's clothing stays put", her.clothes === "green raincoat");
const falseAge = `I am ${two.age + 4} years old.`;
applyDiff(s, { memories: [{ id: two.id, content: falseAge }], canon_add: [falseAge] }, `"${falseAge}"`);
check("a contradicted age stays out of memory and canon", !s.memory[two.id].episodic.some((e) => e.content === falseAge) && !s.canon.includes(falseAge));
her.status = "dead";
const callsBefore = bodies.length;
check("a past conversation can't revive a dead speaker", !(await playMoment(s, id, "Hello")).ok && bodies.length === callsBefore);

// The greeting is generated locally before the model sees the first prompt.
{
  const { spawn } = await import("../src/engine/cheats.ts");
  const { recordContact } = await import("../src/engine/acquaintance.ts");
  const { learn } = await import("../src/engine/memory.ts");
  const { reasonsOf } = await import("../src/engine/wants.ts");
  const w = newGame({ seed: "audit-introduction", starting_slaves: 1 } as never);
  w.arcology.week = 42;
  const [newcomer, absent] = spawn(w, { count: 2, age: 27, devoted: true });
  newcomer.persona.own_lines = { reg: registerOf(newcomer), lines: { open: ["You again."] } };
  check("a legacy greeting cannot invent a prior visit", say(w, newcomer, "open", rng("arrival")) !== "You again.");
  recordContact(w, newcomer);
  check("the same woman's own greeting returns after an exchange", say(w, newcomer, "open", rng("arrival")) === "You again.");
  newcomer.origin.career = "accountant";
  newcomer.skills.oral = newcomer.skills.anal = 90;
  check("experience cannot rewrite a past career", !reasonsOf(w, newcomer).some((r) => r.why.includes("living as a accountant")));
  w.scene.present = [newcomer.id];
  absent.purse = 300;
  applyDiff(w, {
    spent: [{ id: absent.id, amount: 250, what: "lunch" }],
    agreements: [{ id: absent.id, calls: "Captain", rule: "calls you Captain" }],
    facts_learned: [{ id: newcomer.id, fact: "The owner prefers oolong tea." }, { id: absent.id, fact: "The owner prefers oolong tea." }],
  }, "She listens.", "Call me Captain.");
  check("private scenes cannot spend a bystander's money or give her orders", absent.purse === 300 && !absent.agreements?.some((a) => a.calls === "Captain"));
  for (let i = 0; i < 6; i++) learn(w.memory[newcomer.id], "Another fact " + i, 42);
  const q = "What do you remember about oolong?";
  check("a relevant fact outranks unrelated recent ones", personCard(w, newcomer, q).includes("prefers oolong tea"));
  check("a private fact stays with the witness", !personCard(w, absent, q).includes("prefers oolong tea"));
  newcomer.body.voice = 0; newcomer.body.eyes = "blind";
  check("the offline greeting respects lost sight and speech", say(w, newcomer, "open", rng("mute")) === "She waits in silence.");
  const stranger = spawn(w, { age: 28 })[0];
  const freshId = openMoment(w, { person: stranger.id, title: "Arrival", source: "encounter", happened: "", ready: true });
  w.models.lean_mode = true;
  const claim = '"You always ask me that."';
  sceneReplies = [claim, claim];
  await playMoment(w, freshId, "Hello.");
  const freshScene = momentsOf(w).find((x) => x.id === freshId)!;
  check("a repeated false callback is flagged in the visible log", !!freshScene.log.at(-1)?.disputed);
  sceneReplies = ["She nods."];
  await playMoment(w, freshId, "Go on.");
  const follow = bodies.filter((x) => x.messages[0].content.includes("You continue a scene")).at(-1)!.messages[1].content;
  check("a rejected callback does not become history", !follow.includes("You always ask me that"));
}

{
  const w = newGame({ seed: "reverse", starting_slaves: 1, kit: "cock" });
  const p = Object.values(w.people)[0];
  p.age = 25; p.body.dick = 4; p.chastity.penis = false; p.health.drugs = [];
  w.models.lean_mode = true;
  p.body.balls = 3; p.health.recovery_weeks = 0;
  sceneReplies = ["You enter her."];
  const button = await runActTurn(w, p.id, "penetrative");
  check("a reversed button scene uses the written version", !!button.written && button.prose.includes(button.written.paragraphs[0]) && !w.history.at(-1)?.prose.includes("You enter her.") && button.notes.some(x => x.includes("reversed")));
  const id = openMoment(w, { person: p.id, title: "Private", source: "encounter", happened: "", ready: true });
  sceneReplies = ["You enter her.", "She nods."];
  const res = await playMoment(w, id, "I want you to penetrate me.");
  check("a reversal is rewritten", res.prose.includes("She nods") && !res.prose.includes("You enter her"));
  const count = bodies.length;
  sceneReplies = ["You enter her.", "You enter her."];
  const bad = await playMoment(w, id, "Keep going.");
  check("continuation preserves the roles", bodies[count].messages[1].content.includes("PLAYER receives"));
  check("persistent reversal never reaches the bookkeeper or transcript", !bad.ok && !bad.prose && !momentsOf(w)[0].log.some(l => l.text.includes("You enter her.")) && bodies.length === count + 2);
}
{
  const {conversationCheck,skillsBrief}=await import("../src/engine/player.ts");
  const w=newGame({seed:"skill-reaction",starting_slaves:1,kit:"cock"});
  const actor=Object.values(w.people)[0];
  actor.age=28;
  actor.body.voice=1;
  w.models.lean_mode=true;
  const ask="Hear me out. What do you really think?";
  w.player.skills.charisma=15;
  w.player.skills.engineering=32;
  const low=conversationCheck(w,actor,ask);
  check("middle and developing skills reach the narrator",skillsBrief(w).includes("Charisma 15") && skillsBrief(w).includes("Engineering 32"));
  w.player.skills.charisma=95;
  const high=conversationCheck(w,actor,ask);
  check("the same appeal changes with ability",low?.tier===2 && high?.tier===0 && high.effect!==low.effect);
  check("retry keeps the same outcome",conversationCheck(w,actor,ask)?.cue===high?.cue);
  check("an ordinary greeting, a refusal and a mention aren't skill attempts",!conversationCheck(w,actor,"Hello.") && !conversationCheck(w,actor,"Don't try to persuade me.") && !conversationCheck(w,actor,"How good is your engineering?"));
  check("repair uses engineering",conversationCheck(w,actor,"I repair the radio.")?.id==="engineering");
  w.player.custom_skills=[{id:"custom:reading",name:"Speed reading",does:"Read quickly"}];
  w.player.skills["custom:reading"]=80;
  check("explicit custom ability wins over a general cue",conversationCheck(w,actor,"I use my speed reading to find a repair manual.")?.id==="custom:reading");
  const visit=openMoment(w,{person:actor.id,title:"Conversation",source:"encounter",happened:"You arrive.",ready:true});
  let start=bodies.length;
  sceneReplies=['{"say":"I like the idea."}'];
  await playMoment(w,visit,ask);
  check("the visit narrator receives the resolved reaction",!!high && !!bodies[start]?.messages[1].content.includes(high.effect));
  w.scene.present=[actor.id];
  w.player.skills.charisma=15;
  const {runTurn}=await import("../src/engine/turn.ts");
  start=bodies.length;
  sceneReplies=['{"say":"Maybe."}'];
  await runTurn(w,ask,"say");
  check("the room narrator receives the weaker result",!!low && !!bodies[start]?.messages[1].content.includes(low.effect));
}
{
  const {dialogueIssue,floorFor,repetitionFeedback}=await import("../src/engine/speaking.ts");
  const w=newGame({seed:"echo-repair",starting_slaves:1,kit:"cock"});
  w.models.lean_mode=true;
  const actor=Object.values(w.people)[0];
  actor.age=28;
  actor.body.voice=1;
  const complaint="You're just like a parrot right now";
  check("repetition feedback takes precedence over initiative", [complaint,"Parrot","Stop repeating me.","You're echoing my words."].every(x=>floorFor(actor,x,{step:1,recent:""}).correction));
  check("ordinary bird talk is not a correction",!repetitionFeedback("Did you see the parrot?"));
  check("a borrowed fragment and a stock transition trigger repair",!!dialogueIssue("I could offer you a job.",'She looks up. "A job. So now you want my help?"',[]));
  check("pronoun inversion does not disguise a copied opening",!!dialogueIssue("How was your week?",'"My week? So. Quiet."',[]));
  check("an actual clarification stays intact",!dialogueIssue("I could offer you a job.",'"A job? Which department?"',[]));
  check("requested repetition is allowed",!dialogueIssue("Repeat after me. Hello.",'"Hello." she echoes.',[]));
  check("movement is assessed against narration only",!!dialogueIssue("Go on.","She shifts her weight again.",["She shifts her weight.","Mia shifts her weight."]) && !dialogueIssue("Go on.","She shifts her weight.",['"She shifts her weight."',"Mia shifts her weight."]));
  const visit=openMoment(w,{person:actor.id,title:"Passing by",source:"encounter",happened:"You arrive.",ready:true});
  const start=bodies.length;
  let shown="";
  sceneReplies=[JSON.stringify({say:"A parrot. So I repeat you?",pending:"stale aim"}),JSON.stringify({say:"Fair enough."})];
  const answer=await playMoment(w,visit,complaint,{onDelta:c=>{shown+=c;}});
  const saved=momentsOf(w).find(m=>m.id===visit)!;
  check("only the replacement reaches display and memory",answer.prose==='"Fair enough."' && shown===answer.prose && !saved.agenda && !JSON.stringify([saved,bodies.slice(start+1)]).includes("So I repeat you?"));
  const {runTurn}=await import("../src/engine/turn.ts");
  w.scene.present=[actor.id];
  sceneReplies=['{"say":"Parrot. So I repeat."}','{"say":"Sorry."}'];
  const room=await runTurn(w,"Parrot","say");
  check("room dialogue repairs echoes too",room.prose==='"Sorry."' && w.history.at(-1)?.prose===room.prose);
  sceneReplies=['{"say":"A job. So what are the hours?"}','{"say":"cut off'];
  const backup=await runTurn(w,"I could offer you a job.","say");
  check("a broken style rewrite preserves the usable original",backup.prose==='"A job. So what are the hours?"');
}
g.fetch = oldFetch;
if (hadLS) g.localStorage = oldLS; else delete g.localStorage;
if (!hadLoc) delete g.location; else g.location = oldLoc;
