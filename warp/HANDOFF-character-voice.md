# Handoff: characters who all sound and act the same

Status: diagnosis and recommended approach. Nothing in the engine has been changed.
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

### 1. Make the people different first (no model cost)

In `generate.ts`, sample against the household instead of independently: a new arrival may not share attachment style, career, speech pattern, first name or flaw with anyone already owned, and her speech dials are pushed away from the nearest existing character's on at least three axes. Widen the pools; the attachment mapping in particular seems to collapse to one string per style. When the forge model writes a persona, give it one line per existing housemate and ask for someone those women would find strange.

### 2. Voice by example

Replace most of the described voice with shown voice.

- Generate once per character, at forge time, eight to ten lines **in different situations and to different listeners** (to another slave, to herself, to a shopkeeper, to the owner when calm, to the owner when frightened). Lines to peers are where a slave's real voice is allowed to exist; the owner-facing ones show how that voice sounds held inside the forms. This is one call per character, ever, so a stronger model is affordable here even if scenes stay on Flash.
- Write the set against the housemates' sets, so the difference is deliberate.
- In the scene card, show three or four of them chosen for the situation, labelled simply as how she talks. Drop "not a length to copy": length is one of the things to copy.
- Keep `speechLine()` for the checker, not the prompt. One sentence of it at most.
- **Harvest.** When a line in play measures close to her dials and far from her housemates', keep it as a sample and retire a generated one. Her voice then grows out of what she has actually said, and week 30 sounds different from week 3 without another model call.

### 3. Decide what she wants before writing how she says it

This is the step that makes values, hidden traits and intelligence visible.

Before the prose, for each character who will speak, get three short fields: what she wants from this exchange, what she is not saying, what she has noticed. They are derived from her `values`, `goals`, hidden fetish and flaw, recent memory, and intelligence. Intelligence belongs here and nowhere else: a brilliant character notices the thing two steps on and connects it to last week; a slow one takes the words at face value and answers the wrong question. Then the narrator writes the scene with those fields in hand.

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
