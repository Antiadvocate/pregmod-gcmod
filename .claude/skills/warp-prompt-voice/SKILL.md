---
name: warp-prompt-voice
description: Use whenever a change in warp/ adds or rewrites text that a model will read, whether that's a system prompt, a brief or a line built for a prompt, a character card, a correction note, an event seed, a report line, a canon or chronicle line, or the prose around a JSON schema, and before committing any such change. It keeps every instruction to the narrator in the loose, joined-up, feeling register of the original Free Cities instead of the clipped, precise rule-sheet register the narrator copies back as quippy, meaningless prose. Trigger on any warp fix that touches prompts, prompt-building functions or text that ends up in a prompt, even when the request doesn't mention voice or tone.
---

# Writing to the narrator in Free Cities' own voice

The narrator in Warp writes in whatever register it's reading, and it reads our instructions far more than it reads anything else. The handoff in `warp/HANDOFF-character-voice.md` found this with the character cards: the women whose cards were written in three-word fragments talked in three-word fragments, and the one whose card ran on in long joined-up sentences was the only one who ran on when she talked. It holds just as much for every other piece of text we hand the model. When the instruction is written like a spec sheet, short, precise, colon, list of three, punchy last line, the prose comes back the same way: clipped, quippy, every beat a little reaction shot, nothing in it that feels like anything. The owner of this project has had to point that out more than once, and the whole point of this skill is that they should never have to again.

So everything a model reads gets written the way the original game is written.

## What that register actually is

Measured across 2,126 passages of the original game's event prose (`register.py --baseline`), Free Cities runs at about **20 words a sentence**, and only **6%** of its sentences are six words or fewer. But the numbers are only the outside of it. Read a few events in `src/events/` before you write anything, and you'll see how it moves:

- It tells you what's going on the way a person would tell you, in long sentences joined up with *and*, *but*, *so* and *because*, and it lets a sentence go on while there's still something to say.
- It has feelings in it, and says them plainly and a bit wryly: "you're not about to let him dominate you either", "every other rebellious slave is horrified by the example", "after you've gotten the taste of the slut out of your mouth, that is". The asides, the hedges, the little turns back on itself are where the life is, and they're the part a model picks up and carries into the scene.
- It's wry about ordinary business and stops being wry when something terrible happens.
- It flounders a little, in the good sense: it qualifies itself, goes round, comes back to the point, rather than landing every sentence like a gavel.

## How to write any text a model will read

1. **Write it as joined-up prose, the way you'd explain it to someone who's going to have to play it.** Say what's going on with these people and why, and what it feels like to be them, and let the instruction come out of that. "They go quiet and they make themselves small, and when they have to answer they get it out in as few words as they can manage and then shut their mouths again, because the very last thing anyone wants is to be the one still talking when you turn round" teaches the narrator a frightened room. "Frightened people go quiet. Few words. Let silences sit." teaches it to write like that.
2. **Keep the content precise and the cadence loose.** Numbers, ids, names, JSON keys, effect ids and output formats stay exact. It's the rhythm of the sentences that has to relax, never the facts.
3. **Run lists as sentences.** A colon followed by three crisp noun phrases is the shape the narrator copies most. If you need a list, put it inside a sentence that keeps going after it.
4. **Never end a block on a short punchy line.** "Not everything is about it." "Let silences sit." "Write her to her numbers this time." Those last lines are the aphorisms the narrator then puts in people's mouths.
5. **Say what happens rather than what mustn't.** A wall of *don't* and *never* reads as a rule sheet, and quoting the bad pattern puts it in context where it gets copied. Turn each one into what people actually do instead, and if a rule really is a hard line, move the check into code (see `turn.ts`'s detectors) instead of shouting it.
6. **Capitals are for section labels only** (`FEAR OF THE OWNER.`, `## WHERE THE WORLD IS GOING`). Nothing else gets shouted.
7. **It applies to everything that ends up in a prompt, not just system prompts.** Report lines go back into prompts through `aroundBrief`, chronicle and canon lines are read by every writer, correction notes like `driftLine` sit right next to the scene, bookkeeper prompts shape the memories and summaries that get read back later, and the player-facing result of a button often ends up in a log the narrator sees. If a model will ever read it, it's in scope.
8. **When you touch a block, fix the older clipped text in the same block too.** Leaving one fragment-written line in the middle of a rewritten brief is enough for the model to latch onto.

## Two things the sentence counter can't see

**Stance.** A paragraph can run long and joined-up and still be wrong, because the thing leaking into the game is often who's talking to whom rather than the rhythm. The way an assistant writes to the person it works for (it's done, here are the figures, one thing is flagged, here's what I'd recommend, your call between X and Y) gets picked up whole by the narrator and put in the mouths of slaves, Head Girls and the arcology's own AI, who then sound like a status update wearing a tail. So nothing a character reads should be framed as briefing or reporting to the owner, or as recommending things to him. Ledger figures go in rounded, the way somebody says them out loud ("nearly fifty grand", not "¤46,135"), or not at all. The person gets told who she is and how she feels about what happened, and the facts come out of her from there.

**How a character sounds on the page.** When text describes a character's voice, it shows the sound as well as naming it, with one line of her talking that's written the way she'd really say it, dragged-out words ("Ohhh, Ownnnerrr"), dots where she lingers, broken-off starts, an asterisked aside if she's the kind who performs, so the model can hear the tone instead of being told an adjective like "sultry". This is Free Cities, so the characters are tropes played big and sexy even when things are grim, and a description that only says "flirtatious and teasing" gets back something polite. Keep it to one sample line per character, varied between them, so no single line gets copied everywhere.

## Before and after, from this repo

> Before: `Fear changes people. Frightened people go quiet and small: they answer in as few words as they can, they don't joke, chatter, explain themselves or do their usual bits, they don't volunteer anything, they watch your hands, and they get out of your way. ... Write the fear as weight. Let silences sit.`
>
> After: `Being that scared of somebody does things to a person, and none of them are subtle. They go quiet and they make themselves small, and when they have to answer they get it out in as few words as they can manage and then shut their mouths again, because the very last thing anyone wants is to be the one still talking when you turn round. The jokes and the chatter and the little bits of themselves they usually like to show off have all gone somewhere they can't reach just now, and they're watching your hands rather than your face.`

> Before: `You keep finding the traces after the fact. Whatever you stamped on didn't die. It went where you aren't.` (6 words a sentence, and it ends on an aphorism)
>
> After: `You keep finding the traces of it after the fact, which tells you that whatever you stamped on didn't actually die; it just went and did its business wherever you happen not to be.`

> Before: `It's spreading. Anyone who looks can see it. Some of what happens happens because of it...`
>
> After: `It's spreading, and anyone who cares to look can see it. Some of what happens now happens because of it, and some of the people in the owner's life are part of it already or are being drawn in, and they behave strangely because of it, but it still moves through ordinary life rather than announcing itself...`

## Checking it, every time

`register.py` sits next to this file and measures every prose-sized string (80 characters or more) the way the model will read it, holes from `${...}` counted as a word and nested template text included.

```bash
# every string literal touched since main: run this before every commit that touches warp/
python3 .claude/skills/warp-prompt-voice/register.py --diff origin/main
# a draft, before it goes in the code
python3 .claude/skills/warp-prompt-voice/register.py --text "..."
# a whole file
python3 .claude/skills/warp-prompt-voice/register.py --file warp/src/engine/prompts.ts
# the original game, for comparison
python3 .claude/skills/warp-prompt-voice/register.py --baseline
```

It flags a string that averages under 15 words a sentence, has more than a quarter of its sentences at six words or fewer, piles up *don't*/*never* clauses, or ends on a short punchy line. The diff check must say **0 flagged** before you commit. The numbers are a floor, not the goal, though: a string can pass and still read like a form, so read what you wrote aloud in your head against a Free Cities event and ask whether it sounds like the same writer.

Short strings that are never read by a model (button labels, chip text, meter labels) are below the 80-character line and aren't measured, and they don't need to be long. Composed strings whose pieces are short but which reach the model as one long passage (like `fearLine`) should be checked by building the real output, from a test or a save, and passing it to `--text`.

## When you've changed wording

Tests in `warp/tests` sometimes match prompt wording with a regex. Update them to the new wording rather than keeping the old phrasing alive to satisfy a test. When you report the change to the owner, give the before and after numbers from the checker so they can see it moved.
