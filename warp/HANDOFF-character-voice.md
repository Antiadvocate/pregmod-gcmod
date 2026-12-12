# Handoff: characters who all sound and act the same

Status: steps 1 to 4 built, step 5 in part, step 6 not started. See "What was built" at the end.
Originally: diagnosis and recommended approach.
Evidence: the save `antioch-week-12.warp.json` (week 12, narrator `deepseek/deepseek-v4.1-flash`), the prompt and voice code in `warp/src/engine`, and a round of web research (sources at the end).
Examples and measurements below use the adult characters only.

## The complaint

Every character talks in the same clipped, quippy register and, worse, has the same personality. Values, hidden traits, intelligence and the city the player built don't show up in what anyone says or does. Constraint: stay on DeepSeek Flash and keep token cost down.

## What the save shows

1. **The sameness starts in the data, before any prose is written.** Of four household members:
   - three have a word-for-word identical attachment block (`anxious` / "gets clingy and keeps asking if she's done something wrong" / "company and reassurance");
   - two share a career and the same background sentence ("still correcting people's grammar"), two share a first name;
   - all four have the same `preferred_hole`, two the same flaw, two a "can't stand being ignored" texture line;
   - the two with speech dials are near twins: `stress: babbles`, formality 0.44 both, tangents 0.73 / 0.68, humour 0.71 / 0.76.

   The narrator is being handed four cards for roughly one person.

2. **The voice dials are not obeyed.** `speechLine()` asks for these targets; the scenes delivered this:

   | | target words per reply | actual | target words per sentence | actual mean (median) |
   |---|---|---|---|---|
   | Sierra K. | 97 | 24.5 | 15 | 9.3 (6) |
   | Ana | 39 | 20.2 | 14 | 7.3 (5) |

   Across all 295 quoted lines in the save, half the sentences are five words or fewer. Two characters with very different targets land in the same place, which is the model's default.

3. **Canned lines are shared.** "Hi, Sir. What would you like?" in the save is the `devoted.open` template from `voice.ts`. Everyone in the same register draws from the same pool, so openers and reactions are literally identical across women.

4. **Sentence length is not what separates the player from the characters.** The player's own typed lines average 6.7 words a sentence, shorter than the characters'. What the player's lines have is content of their own: a history, a contradiction, an opinion nobody asked for, a change of subject. The characters only react. That points at missing agenda, not missing word count.

5. **Intelligence never reaches the scene.** `persona.intelligence` is used by the governor, forge and growth code but is not on the character card built in `prompts.ts`. A "brilliant" and a "slow" character get the same card apart from adjectives elsewhere.

6. **The city reaches scenes as a pasted paragraph.** The walk scene in the save prints the same "People here know what you did" block twice and quotes the law verbatim. Facilities appear on a card only as an assignment label.

## Why it happens

Ranked by how much I think each one contributes.

**A. One model writes everyone in one pass, from adjectives.** Research on role-play models describes exactly this: given a persona as a static list, the model averages across the facets into a generic reply. The card describes each voice ("plain, warm, a little scattered") and then gives numbers. Descriptions and numbers are weak signals; a model imitates text it can see.

**B. The strongest signal is disarmed.** The card does carry sample lines, but labels them "for tone reference only, do not repeat verbatim, not a length to copy". And the forge prompt (`prompts.ts` around line 533) requires every sample to be a deferential line to the owner ("P-please, Master", "Thank you, Master"), so the samples of different characters converge before the narrator sees them.

**C. The prompt is a wall of prohibitions.** `prompts.ts` is 62 KB with 47 don't / never / avoid clauses, several quoting the bad pattern in full ("Lagos. Flat over a tailor's. Small."). Studies of story homogeneity find negative prompting and temperature do not meaningfully fix it, and quoted counter-examples put the unwanted text in context. The narrator spends its attention avoiding things rather than being someone.

**D. The house style and the deference rule compress the range by design.** One tone for all narration ("relaxed, wry, direct"), a 250-word cap, "state her feelings plainly", and a rule that every slave uses the title, pleads rather than refuses and never talks back. Those are deliberate and worth keeping, but they remove most of the moves that normally distinguish people, so personality has to be carried by what is left: what she brings up, what she withholds, what she notices, what she wants out of the exchange. Nothing in the prompt supplies that per character.

**E. It feeds on itself.** The last six turns are in every prompt. Once early scenes are homogeneous they become the model's best example of how this game sounds.

**F. Nothing checks the result.** `speech.ts` already has `measure()` and `fumbled()`; the measured gap in the table above is never acted on in a way that changes the next line.

## Recommended approach

In order. Each step is useful alone; stop when the attribution test (below) is good enough.

### 1. Rewrite the card in the prose you want back

Owner's report, which overrides my first draft of this section: sample lines have been tried and failed. They became de facto lines repeated like a tic, characters fixated on whatever the samples mentioned, and the samples themselves came out quippy because the same model wrote them. Do not reintroduce quoted sample lines.

The owner's hypothesis is that the descriptors themselves are the problem because they are short and punchy. The save supports it. The card is the largest body of text about her in the prompt, and it is written in fragments: "terse", "holds grudges and keeps score", "Short declaratives.", "Hesitant, with little bursts of speed". A model continues the register it is reading. The one character whose card is written in long joined-up sentences (Sierra K.: a full `life_history` paragraph, traits like "Stays calm in a mess and then snaps at whoever left the mess") is also the one who produces the long run-on replies in play. The characters with three-word traits talk in three-word sentences.

So:

- Render each card as a few paragraphs of continuous prose, in the rhythm that character should speak in, instead of labelled fragments. A rambler's card rambles; a careful one's is careful. This is a rendering change in `prompts.ts` plus one rewrite call per character at forge time.
- Where a trait needs showing, use a short anecdote in reported speech with no quotation marks (what she did the time the ward ran out of gloves, told in two sentences). It carries behaviour to generalise from and has nothing to quote back. Rotate which anecdotes are shown so no single topic is always in context.
- Remove the quoted `SAMPLE EXCHANGE` / `VOICE SAMPLES` block and the template pools' influence on openers.
- Keep `speechLine()` numbers for the checker, not the prompt.

### 2. Narrow fields that collapse

The owner's view is that people already differ at generation, and for traits, background and values that holds. Two narrow spots remain: `under_threat` and `soothed_by` in `generate.ts` (line 312) are a lookup keyed by attachment style, so every anxious character gets the identical sentence, and three of four here are anxious; and the speech dials of two characters came out near identical. Low priority next to step 1.

### 3. Decide what she wants before writing how she says it

This is the step that makes values, hidden traits and intelligence visible.

The owner points out that the underlying fields (values, goals, hidden fetish and flaw) already exist per character and are short. The gap is not storage. They reach the narrator as a list of labels, all at once, every scene, and a model given a list averages it. I did not read `wants.ts`, `herwill.ts` or `asks.ts` closely enough to say how much per-scene selection already happens; check that before building anything.

What is proposed: before the prose, for each character who will speak, pick three things for this scene only: what she wants from this exchange, what she is not saying, what she has noticed. They are derived from her `values`, `goals`, hidden fetish and flaw, recent memory, and intelligence. Intelligence belongs here and nowhere else: a brilliant character notices the thing two steps on and connects it to last week; a slow one takes the words at face value and answers the wrong question. Then the narrator writes the scene with those fields in hand.

Cheapest form: one call, with the fields written first in a block the engine strips before display. Try that before adding a second call. If Flash ignores its own plan, split it into a small JSON call followed by the prose call.

This is also the route to emergence. A character who wants something the player did not ask about, turn after turn, produces behaviour no rule wrote.

### 4. Cut the prohibitions, move them into code

Halve the rule text. Every "don't X" either becomes a positive instruction with an example, or moves to a check after generation. Extend the existing `measure()` so that when a reply misses her dials badly, or scores as interchangeable with a housemate's, the engine regenerates the spoken lines only, with a one-line note of what was off. A regeneration is a few hundred tokens and happens on a minority of turns; the system prompt saving is on every turn.

Remove the quoted bad examples from the system prompt entirely.

### 5. Stop the feedback loop

In the history window, keep the player's lines and a plain summary of what happened, but trim other characters' quoted speech from older turns when the current speaker is someone else. Give the template pools in `voice.ts` a per-character pass: at forge time, have her rewrite the twenty or so most-used slots in her own mouth and store them on her.

### 6. Narration

Lower priority. Let the narration's distance and rhythm bend toward whoever the scene is about, and let the seed text in `walk.ts`, `events.ts` and the like vary in sentence shape, since it is in context as an example too.

## How to tell whether it worked

Build this before changing anything, and run it on this save to get the baseline.

- **Blind attribution.** Take 40 quoted lines, strip names and titles, give a cheap model the four cards and ask who said each. Chance is 25%. This is the number that tracks the complaint. I would expect the current build to score near chance on Sierra K. versus Ana.
- **Dial fit.** For each character, distance between `measure()` of her lines and her own dials, against the distance to each housemate's dials. She should be closest to herself.
- **Shared phrasing.** Count openers and three-word runs that appear in more than one character's lines.
- **Agenda.** Share of replies in which she raises something the player did not. In this save it is close to zero outside the `asks` system.

Replaying 20 saved turns per variant on Flash is cheap enough to compare variants side by side.

## What I could not check

- Whether DeepSeek V4.1 Flash honours a prefilled assistant turn, or how it responds to presence penalty, through OpenRouter. Scene temperature is already 0.9 and the research says raising it is not the fix.
- Whether the attachment collapse is in the generator or in how this save was built; three of four may be bad luck plus a narrow mapping. Read `generate.ts` around line 300 first.
- I sampled dialogue rather than reading all 20 moments, and read `voice.ts`, `speech.ts` and the card builder in `prompts.ts`, not the whole 42k-line engine.

## Related, but a separate job

"Floaty" and "the city doesn't matter" share a cause with the above: state is stored and summarised but rarely converted into a located, specific thing in a scene. The same pattern as step 3 applies: each scene gets one or two concrete facts selected from what the player built or decided (the clinic Sierra works in has a new wing; the law pays the slave at the kiosk), and a character's fields can refer to them. The universal-income kiosk scene in the save is the one place this already works. Worth its own handoff once voices are sorted.

## Sources

- Thennal & Hatzel, "Do Large Language Models Always Tell The Same Stories?": negative prompting and temperature fail against homogeneity. https://www.alphaxiv.org/abs/2606.17350
- "Narrative Flattening": post-training pulls style into a narrow attractor. https://arxiv.org/html/2605.27878
- Xu et al., "Echoes in AI": repeated plot elements across generations. https://arxiv.org/html/2501.00273v1
- Paech et al., Antislop sampler and paper: suppression by backtracking rather than instruction. https://arxiv.org/pdf/2510.15061v1 and https://github.com/sam-paech/antislop-sampler
- RoleLLM: profile plus example dialogue as the base recipe, with lexical consistency as a measure. https://arxiv.org/html/2310.00746v3
- "Beyond Dialogue": a profile and its sample dialogue contradicting each other pulls the voice wrong. https://arxiv.org/pdf/2408.10903
- Persona as static attribute causing averaging and drift; modelling state change instead. https://aclanthology.org/2026.findings-acl.1175.pdf
- "Cohesive Conversations": screen, diagnose, regenerate loop for multi-agent dialogue. https://arxiv.org/html/2407.09897v2
- Open-Theatre: per-role agents with hierarchical memory. https://arxiv.org/html/2509.16713v1
- Ali:Chat guide: express every trait through example dialogue. https://docs.google.com/document/d/1qvcvZWhp24p14dsMlmj7vN4cM5RTDSj0gLaZSl1PPO8/mobilebasic
- SillyTavern group chat docs: shared history across characters. https://docs.sillytavern.app/usage/core-concepts/groupchats
- Negated prompts are poorly understood by language models. https://arxiv.org/pdf/2209.12711
- Contrastive in-context learning: paired good and bad examples beat plain few-shot in some settings. https://arxiv.org/pdf/2401.17390

## What was built

- **Measuring first.** `tools/voicecheck.ts` already did blind attribution, dial fit and shared phrasing. It now also scores agenda (share of replies where she raises something the owner didn't ask about, judged by the judge model) and whether each woman's measured speech is nearest her own dials or a housemate's. Run it with `NODE_USE_ENV_PROXY=1` behind a proxy; Node's fetch ignores `HTTPS_PROXY`. `--noportrait` leaves cards as fragments for an A/B.
- **Step 1, the card as prose.** (The numbers line was put back next to the portrait; see the results below.) `engine/likeness.ts` writes each woman's portrait: two or three paragraphs, at the sentence length and pace her dials give (`rhythmBrief` in `engine/speech.ts`), with no quotation marks, plus four anecdotes in reported speech. If the portrait's measured sentence length is far off hers, it's asked for once more. On the card it replaces the signature, trait list, voice descriptors, habits, never-says and likes; two anecdotes are shown per scene, rotating between scenes and steady within one. A player-written speech style still goes on as written; second language stays as a plain fact. Written two a week after the growth readings (skipped in lean mode), and from the Roster's forge button. Quoted sample blocks (`SAMPLE EXCHANGE`, `VOICE SAMPLES`) are gone from every card, portrait or not. The forge no longer dictates the same deferential sample lines.
- **Step 2, narrow fields.** `under_threat` and `soothed_by` have four to six variants per attachment style, picked from her own seed; an older save's stock sentence is replaced on load, a hand-written one is left. Near-twin speech dials were not touched.
- **Step 3, the scene plan.** `engine/agenda.ts`. Each moment with a household woman asks for a `<plan>` block first (WANTS / KEEPING BACK / NOTICED per speaker), fed by a rotating pick of her goals, values, interests, current states, unknown flaw or fetish or preferred hole, behavioural flaw and a recent memory, plus a line on how far her head reaches by intelligence. The block is stripped before display and never streams. What she wanted is stored on the moment and carried into the next turn. One call, no second JSON call; check the plan holds on Flash before adding one.
- **Step 4, prohibitions.** The quoted bad examples are out of `HOUSE_STYLE` and `CONVERSATION` (the Lagos pair, the riddle lines, the euphemism and purple-prose lists, the stock phrases), rewritten as positive instructions. Euphemisms were already swapped in code by `coarsen`; the purple-prose phrases now go to the stock-line check in `turn.ts`. In a moment, `voiceMiss` (engine/speech) catches sentences at half or double her length, or speech nearer a housemate's dials than her own, and the reply is written once more with the miss named; the better of the two is kept. Not halved: `PLAIN_RULES` and the rest of the rule text are as they were.
- **Step 5, in part.** The portrait call also writes her own lines for twelve of `voice.ts`'s stock slots, used by `say()` while she's in the register they were written in. History trimming was not done.
- **Not done:** step 6 (narration bending toward her), the main narrator turn in `turn.ts` (the plan is only in moments), the city handoff.

## Measured (voicecheck, Flash, grown cards, 4 shaped women × 4 conversations, judge gemini-3.5-flash-lite)

Not the save: the harness's four women are made deliberately unlike each other, so attribution starts high. About 15 judged replies per conversation, so differences of 10 points are within noise (the two "after" runs, on nearly the same code, differ by 9 points on attribution).

| | before | after (portrait, no numbers) | after (portrait + numbers) |
|---|---|---|---|
| attribution, with her past | 69% | 84% | 75% |
| attribution, voice alone | 53% | 43% | 37% |
| words / sentence | 9.3 | 7.6 | 8.2 |
| fragments (≤4 words) | 39% | 42% | 41% |
| quotes with a fumble | 26% | 11% | 15% |
| replies raising something of her own | 79% | 88% | 81% |
| nearest her own dials | 1 of 4 | 1 of 4 | 1 of 4 |

What it says:
- The prompt's Lagos example was leaking: "did my homework on the stairs" came out of three different women in the baseline. Gone after.
- Taking the numbers off the card hurt: in the baseline they had landed sentence length near target (Emi 12 → 12.1, Regina 7 → 7.1). They're back, next to the portrait. The handoff's "numbers to the checker, not the prompt" did not hold here.
- Fumbles fell once every quoted example of a fumble was gone. The short, content-free one ("the—the thing, the cart") is back in LET HER FUMBLE; that change is not yet measured.
- Nothing here moved the dial fit. Everyone still runs long in words per reply (Emi 80 → 174) and swears far less than her dial.
- The portraits mostly come out near pace (Regina 10.9 against 7, Bruna 17 against 10) but the long-sentence ones overshoot (Adaeze 22.5 against 12). An early portrait quoted her schooling as "ten out of a hundred"; the material now gives it in words.

Next, in order: measure the fumble example; run on the real save (`antioch-week-12.warp.json`) rather than the shaped four, which is where the complaint was; then try the two-call plan only if the plan block is being ignored (it isn't, in these transcripts: Bruna notices and pushes back on the questions).

## Round two: the person, not the behaviour

The owner's report after round one: behaviour changed but the person didn't. Every slave still sounded like a movie extra, sure of herself even when she hesitated, unable to lie or manipulate, maximally helpful, every line a beat.

Reading 64 fresh baseline replies on Flash showed four things the round-one measurements could not see:

1. **The staging is the sameness.** Replies are cut like film: a line, "A beat.", a look at the corner of the desk, another line, "A breath.", a third. Three to five small quotes with stage business between each, for every woman.
2. **The narrator tips the player off.** "That's not all of it and you can both tell." "She knows you know it's not true." Nobody could lie, because the narration announced it each time.
3. **`ANSWER IN HER OWN WAY` required it.** The rule said the first thing out of her mouth is the actual fact, and that anything she leaves out is something "the player can see her doing". That is maximal helpfulness, written into the prompt.
4. **The model will not choose non-cooperation.** Asked for a liar it writes a visible one. Asked for an unsure woman it writes a confident sentence with a stammer.

### What was built

- **`engine/tack.ts`, her dealing.** Rolled once per woman from her id, conscience, temperament and intelligence: `guile` (how readily she lies and works people), `sureness`, a `bent` (the rule of ordinary cooperative talk she habitually breaks: pours, spare, drifts, vague, shades) and two `ploys` (flattery, pity, making herself useful, running down a rival, sex, playing dumb, going hurt, bargaining). On her card as prose under HOW SHE IS WITH THE TRUTH, AND WITH PEOPLE.
- **The roll.** Each reply in a moment, the engine rolls how she plays it: plain, flat, lie, half, works, own, unsure. Weighted by her dealing and by bond, fear and resentment today. Never the same non-plain tack twice running. A cowed woman just answers. The narrator is told the roll as a settled fact in her plan block.
- **Lies are kept.** The plan line has a `LIE: said => truth` part. When the dice said lie, it goes on `person.lies`, onto her card (so she tells it the same way again), and each week it may come out, sooner for a poor liar. The week's report says what she told you and what was so; her card then says the owner knows and she doesn't know he does.
- **`ANSWER IN HER OWN WAY` rewritten.** She still answers first and concretely. Whether it is true is hers. The narration keeps to what the owner could see and hear.
- **In code, after the model writes** (`unbeat`, `unbutton`): bare pause sentences are removed; quotes that were only separated by a pause are joined back into one run of talk; a narration sentence that explains her (a list of patterns in `TELL`) is removed with the narration after it in that paragraph; the short closing sentence of a longer quoted line is cut four times in five; a run of three or more fragments is joined with commas for a woman whose dial sentence is nine words or more. Answers, pleas, titles and questions are never cut. In the main narrator turn the same runs without joining quotes, since speakers can't be told apart there.
- **`theirBusiness`.** Staging phrases that two or more other women's recent scenes share are named in the prompt as the house's, not hers.
- **Cut-off replies.** Narration that hit the token limit (thinking had used the room) is asked again with thinking off and twice the room, streamed or not, and a reply that parsed to nothing is asked once more. The baseline had 4 empty replies in 64 and the first after-run 8.
- **`tools/voicejudge.ts`.** Scores any voicecheck run for lines ending on a button (code), and by judge: scripted or talking, sure or unsure, forthcoming or guarded.

### Measured (Flash, same four shaped women, 64 replies each, judge gemini-3.5-flash-lite)

| | before | after |
|---|---|---|
| longer lines ending on a button | 17% | 11% |
| reads as scripted | 48% | 35% |
| sounds sure | 59% | 54% |
| forthcoming | 41% | 40% |
| attribution, voice alone | 27% | 23% |
| distinctness (style distance between women / within) | about 1.0 | about 1.0 |
| fragments (≤4 words) | 48% | 46% |
| lies told and recorded | not possible | 3, all by the resentful woman |

About 55 judged replies a run, so only the scripted figure and the buttons are outside noise, and not by much. The dice gave lie 3, half 4, works 2, own 7, unsure 9, flat 2 and plain 37 of 64; the four harness women happen to have rolled low guile (0.01 to 0.39).

What the numbers do not show and the transcripts do: Bruna tells the owner she worked in a bookshop and was bought by a dealer (her card: university library, handed over by her family), tells him the house is run well and nobody fights, and says she isn't scared of being sold; Regina, working him by way of a rival, answers "did you eat" with Emi having taken over the rice so nothing is where it was. The unsure replies end on "That's all I got. Sorry." and "I don't have a good answer for that."

### Tried and dropped

**A model of her own for each woman's lines.** A second call rewrote only the quoted speech, with each woman on a different cheap model (Mistral Small, GLM Flash, Qwen Flash, Gemma) against a control where all four were rewritten by Flash. Distinctness 1.10 with their own models, 1.12 with the same model, 1.03 as written. Fragments went up to 72%. Mistral changed facts and GLM failed 14 of 16 calls. Not worth a second call per reply.

### Still the same

- **How they sound.** Sentence shape and word choice did not separate. Three of the four harness women have the card line "quiet, and talks in short sentences", and their dials are 7, 9 and 10 words a sentence; the rewrite experiment obeyed that harder and made them more alike. The dials are rolled too close together to tell women apart by, which is step 2 of the first round, still open.
- **Staging.** "Arms crossed over her tits", the cold, the corner of the desk and the shifting of weight are in nearly every reply for every woman, before and after. Naming them in the prompt did not move them.
- The roll is only in moments. The main narrator turn gets her dealing and her lies on the card and the code clean-up, but no per-turn roll.
- A lie's "truth" is written by the model and is not checked against canon.

## Round three: against the original

The owner's report: the slaves either overshare or say nothing, give their biography the moment they're asked, sum themselves up in lines no person says ("That's the whole day, Master. I'm not complicated."), and the game reads as depressed about its own premise, which the original never does.

`tools/likeoriginal.py` lays a voicecheck run next to the 1,591 slave lines in the original's source (every `Spoken(...)`). Against the baseline: a turn of speech ran 58 words to the original's 14, with no exclamation marks at all, a tenth of the sex words and of the pleases, four times the family-and-life-before words, and a judge called 74% of it dark and 14% bright where the original is 33% and 56%.

Two causes were in the data and the prompt, not the model:

- **Nothing said when she was enslaved.** Every career's `arrives` line describes a fresh arrival ("grieving the husband and home she lost"), so the narrator wrote every woman a week into it. `engine/seasoned.ts` rolls years as a slave once per woman (15% this year, 20% about a year, 30% two to four, 25% five to ten, 10% longer, bounded by her age and old job; "born to it" stays born to it) and her card says what that has made of her.
- **The card invited the dump.** AGE AND PAST was labelled "if anyone asks, this is what she tells them". It now says it's hers to give out a little at a time, `CONVERSATION` has HER PAST COMES OUT A LITTLE AT A TIME, and `HOUSE_STYLE` has THIS IS AN ORDINARY PLACE TO THE PEOPLE IN IT.

And in code: `CODA` in `engine/tack.ts` is a list of patterns for a woman summing up her own speech or describing herself. A matching sentence is removed every time unless it is the first thing in the quote; a quote that is nothing else is dropped unless a "she says" hangs off it. On the 117 replies of the first two runs it removes about 45 distinct lines and nothing that carried a fact. The blunt cut of any short last sentence went from four in five to one in two, since it was taking real content.

### Measured (after3, same harness, 64 replies)

| | original | before | after |
|---|---|---|---|
| words per turn of speech | 14 | 58 | 47 |
| dark, all questions | 33% | 74% | 56% |
| bright, all questions | 56% | 14% | 20% |
| dark, everyday questions only | | 57% | 46% |
| bright, everyday questions only | | 17% | 29% |
| about sex or her body | 42% | 2% | 0% |
| exclamation marks per 100 words | 1.58 | 0 | 0 |

The judge is noisy: the same baseline replies scored 5% bright on one pass and 14% on another, so read differences under ten points as nothing. The harness also asks "I'm thinking of selling you" and "what's the worst thing that's happened to you here", which are dark questions, and only one of its sixteen lines is sexual. A harness that plays an ordinary week would be a fairer test and does not exist yet.

Still there: fragments at 45%, sentences of six words, no exclamation marks, almost nothing sexual unless the owner starts it, and new summing-up phrasings the pattern list doesn't know ("That one's the big one."). Portraits written before this round still describe a fresh arrival until they are next rewritten; `PORTRAIT_V` was not bumped.
