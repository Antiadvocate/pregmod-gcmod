# Warp character connections

Run `npm run state-map` in Warp. The audit uses [the same field walker and edit operation as Cheats](../src/engine/editorFields.ts). It compares two independent writes to each field, then reads a fresh copy for each consumer. No model or player save is used.

291 paths · 23 consumers · 902 required routes · 0 failed checks.

The fixture is an adult household member with optional records, a room, a job, a pregnancy and established contact. Arrays use a representative element. Other saves may expose additional paths. The multi-topic query deliberately activates contextual details. A changed result alone cannot verify wording, thresholds or every combination of states.

```mermaid
flowchart LR
  Cheats --> Record
  Record --> Voice
  Record --> Mood
  Record --> Cast
  Record --> Simulation
  Simulation --> Housing
  Simulation --> Economy
  Simulation --> Family
  Voice --> Chat
  Mood --> Chat
  Chat --> Conversation
  Cast --> Conversation
  Cast --> Narration
  Scene --> Narration
  Record --> Scene
  Record --> Event
  Event --> Events
  Choice --> Events
  Record --> Choice
  Record --> Visit
  Visit --> Conversation
```

## Review separately

These fields need separate checks. Generation flags, rendering seeds and report history do not belong in character speech. The audit does not establish their effects in other systems.

`persona.grain`, `persona.own_v`, `persona.own_lines.reg`, `womb.exposures`, `rules_applied`, `central`, `body.features.*.seed`

## Measured changes

A dot marks a change. A dash means no difference in this fixture. Conversation uses Chat plus Cast. Narration uses Scene plus Cast. Event is the dynamic dossier. Family simulates a safe delivery and maturation on a disposable copy. Required routes are enforced independently of the dots.

| Field | [Voice](../src/engine/dialogue.ts) | [Mood](../src/engine/alive.ts) | [Visit](../src/engine/whereabouts.ts) | [Town](../src/engine/goings.ts) | [Choice](../src/engine/eventChoice.ts) | [Wants](../src/engine/wants.ts) | [Chat](../src/engine/prompts.ts) | [Scene](../src/engine/prompts.ts) | [Cast](../src/engine/prompts.ts) | [Event](../src/engine/dynamic.ts) | Required here |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|---|
| `name` | – | – | – | – | ● | – | ● | ● | ● | ● | Cast, Conversation, Narration, Event |
| `surname` | – | – | – | – | – | – | – | ● | ● | ● | Cast, Conversation, Narration, Event |
| `pronouns` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `age` | – | – | – | – | – | – | ● | ● | ● | ● | Cast, Conversation, Narration, Event |
| `birth_week` | – | – | – | – | – | – | – | – | – | – |  |
| `physical_age` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `origin.nationality` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `origin.race` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `origin.career` | – | – | – | – | – | – | – | ● | ● | ● | Cast, Conversation, Narration, Event |
| `origin.background` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `origin.acquired_week` | – | – | – | – | – | – | ● | ● | ● | ● | Conversation, Narration, Event |
| `origin.acquired_how` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `origin.from` | – | – | – | – | – | – | – | ● | ● | ● | Cast, Conversation, Narration, Event |
| `origin.how` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.height_cm` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.weight_kg` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.weight` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.muscle` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.face` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.face_shape` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.boobs` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.boob_implant` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.nipples` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.areolae` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.butt` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.butt_implant` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.hips` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.waist` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.shoulders` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.vagina` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.vagina_lube` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.clit` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.labia` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.hymen` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.dick` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.foreskin` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.balls` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.prostate` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.anus` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.lactation` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.lactation_weeks` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.belly` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.belly_implant` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.belly_sag` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.skin` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.hair_color` | – | – | – | – | – | – | ● | ● | ● | ● | Conversation, Narration, Event |
| `body.hair_length` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.hair_style` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.pubic_hair` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.eye_color` | – | – | – | – | – | – | ● | ● | ● | ● | Conversation, Narration, Event |
| `body.eyes` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.ears` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.voice` | ● | – | – | – | ● | – | ● | ● | ● | ● | Conversation, Narration, Event |
| `body.teeth` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.marks.*.kind` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.marks.*.where` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.marks.*.what` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.marks.*.week` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.appearance_facts` | – | – | – | – | – | – | – | – | – | – |  |
| `body.appearance_now` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.scrotum` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.feet.size` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.feet.arch` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.feet.soles` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.feet.ticklish` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.feet.toenails` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.feet.heels_clipped` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.feet.jewelry` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.feet.shape` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.feet.width` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `psyche.relaxation` | ● | – | – | – | ● | – | ● | ● | ● | ● | Conversation, Narration, Event |
| `psyche.capacity` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `psyche.capacity_born` | – | – | – | – | – | – | – | – | – | – |  |
| `psyche.recovery` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `psyche.braced_run` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `psyche.settled_run` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `psyche.consecutive_clenched` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `psyche.open_run` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `psyche.prev_relaxation` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `psyche.discharge_lift` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `psyche.state` | – | – | – | – | – | ● | ● | ● | ● | ● | Conversation, Narration, Event |
| `psyche.mood` | – | – | – | – | – | – | – | ● | ● | ● | Cast, Conversation, Narration, Event |
| `psyche.active_states` | ● | – | – | – | ● | – | ● | ● | – | ● | Conversation, Narration, Event |
| `psyche.arousal` | – | ● | – | – | – | ● | ● | ● | – | ● | Mood, Wants, Conversation, Narration, Event |
| `psyche.libido` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `psyche.break_mode` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.background` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.life_history` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.core_traits` | – | – | – | – | ● | – | ● | ● | – | ● | Choice, Conversation, Narration, Event |
| `persona.values` | ● | – | – | – | ● | – | ● | ● | – | ● | Choice, Conversation, Narration, Event |
| `persona.speech_pattern` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.attachment.style` | ● | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.attachment.under_threat` | ● | – | – | – | ● | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.attachment.soothed_by` | ● | – | – | – | ● | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.conscience` | ● | – | – | – | ● | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.intelligence` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.education` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.texture` | ● | – | – | – | ● | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.attracted_to` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.taste` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.fetishes.*.name` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.fetishes.*.strength` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.fetishes.*.known` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.quirk.id` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.quirk.known` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.flaw.id` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.flaw.known` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.flaw.worn` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.preferred_hole.hole` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.preferred_hole.known` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.gregariousness` | ● | – | – | – | ● | – | ● | ● | – | ● | Choice, Voice, Conversation, Narration, Event |
| `persona.behavior.quirk` | – | – | – | – | ● | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.behavior.flaw` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.behavior.worn` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.talents` | ● | – | – | – | ● | – | ● | ● | – | ● | Choice, Conversation, Narration, Event |
| `persona.grain` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.interests` | ● | – | – | – | ● | – | ● | ● | – | ● | Choice, Conversation, Narration, Event |
| `persona.goals` | ● | – | – | – | ● | – | ● | ● | – | ● | Choice, Conversation, Narration, Event |
| `persona.own_v` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.temperament.openness` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.temperament.conscientiousness` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.temperament.extraversion` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.temperament.agreeableness` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.temperament.neuroticism` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.words` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.sentence` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.spread` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.fumble` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.stress` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.formality` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.swearing` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.directness` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.tangents` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.humour` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.asks` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.feeling` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.vocabulary` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.fillers` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.opener` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.second.language` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.speech.second.fluency` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.dealing.guile` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.dealing.sureness` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.dealing.bent` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.dealing.ploys` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.portrait` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.own_lines.reg` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.own_lines.lines.open` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.own_lines.lines.talk_open` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.own_lines.lines.tender` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.own_lines.lines.praise` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.own_lines.lines.hold` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.own_lines.lines.mock` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.own_lines.lines.dismiss` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.own_lines.lines.thank` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.own_lines.lines.pain` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.own_lines.lines.wanted` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.own_lines.lines.endured` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.own_lines.lines.hated` | – | – | – | – | – | – | – | – | – | – |  |
| `persona.voice.diction` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.voice.syntax` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.voice.rhythm` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.voice.agenda` | – | – | – | – | ● | – | ● | ● | – | ● | Choice, Conversation, Narration, Event |
| `persona.voice.tics` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.voice.never_says` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.voice.example_lines` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.anecdotes` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.signature` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `persona.exchanges.*.you` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.exchanges.*.her` | ● | – | – | – | ● | – | ● | ● | – | ● | Voice, Conversation, Narration, Event |
| `persona.paraphilia` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `skills.oral` | – | – | – | – | – | ● | ● | ● | – | ● | Conversation, Narration, Event |
| `skills.vaginal` | – | – | – | – | – | ● | ● | ● | – | ● | Conversation, Narration, Event |
| `skills.anal` | – | – | – | – | – | ● | ● | ● | – | ● | Conversation, Narration, Event |
| `skills.penetrative` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `skills.whoring` | – | – | – | – | – | ● | ● | ● | – | ● | Conversation, Narration, Event |
| `skills.entertainment` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `skills.combat` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `skills.management.general` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `health.health` | ● | – | – | – | ● | ● | ● | ● | – | ● | Conversation, Narration, Event |
| `health.energy` | ● | ● | – | – | ● | ● | ● | ● | – | ● | Mood, Wants, Conversation, Narration, Event |
| `health.attrition` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `health.illness` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `health.drugs` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `health.curatives` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `health.aphrodisiacs` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `health.addiction` | – | – | – | – | – | ● | ● | ● | – | ● | Wants, Conversation, Narration, Event |
| `health.injuries.*.what` | – | ● | – | – | – | – | ● | ● | – | ● | Mood, Conversation, Narration, Event |
| `health.injuries.*.severity` | ● | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `health.injuries.*.week` | – | ● | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `health.recovery_weeks` | – | – | ● | ● | – | – | ● | ● | – | ● | Visit, Town, Conversation, Narration, Event |
| `health.diet` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `womb.fertility` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `womb.cycle_day` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `womb.fertile_known` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `womb.weeks` | – | – | – | – | – | – | ● | ● | ● | ● | Conversation, Narration, Event |
| `womb.contraceptives` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `womb.sterile` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `womb.uterus` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `womb.births` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `womb.miscarriages` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `womb.abortions` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `womb.exposures` | – | – | – | – | – | – | – | – | – | – |  |
| `bond.bond` | ● | – | – | – | – | – | ● | ● | ● | ● | Conversation, Narration, Event |
| `bond.fear` | ● | ● | – | – | ● | ● | ● | ● | ● | ● | Mood, Wants, Conversation, Narration, Event |
| `bond.resentment` | ● | – | – | – | – | ● | ● | ● | – | ● | Wants, Conversation, Narration, Event |
| `bond.hope` | ● | – | – | – | ● | – | ● | ● | – | ● | Conversation, Narration, Event |
| `bond.weeks_since_kindness` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `bond.weeks_since_cruelty` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `assignment` | – | – | ● | ● | ● | – | ● | ● | ● | ● | Visit, Town, Choice, Cast, Conversation, Narration, Event |
| `rules_exempt` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `rules_applied` | – | – | – | – | – | – | – | – | – | – |  |
| `status` | – | – | – | – | – | – | – | ● | ● | ● | Cast, Conversation, Narration, Event |
| `clothes` | – | – | – | – | – | – | ● | ● | ● | ● | Cast, Conversation, Narration, Event |
| `collar` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `shoes` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `chastity.vagina` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `chastity.anus` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `chastity.penis` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `economics.price_paid` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `economics.weeks_owned` | ● | – | – | – | – | – | ● | ● | ● | ● | Conversation, Narration, Event |
| `economics.income_last_week` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `economics.income_lifetime` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `economics.upkeep_last_week` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `economics.upkeep_lifetime` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `economics.customers_last_week` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `fame.prestige` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `fame.why` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `fame.porn_fame` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `fame.porn_focus` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `central` | – | – | – | – | – | – | – | – | – | – |  |
| `romance.standing` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `romance.since_week` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `romance.dominion` | ● | – | – | – | – | ● | ● | ● | – | ● | Conversation, Narration, Event |
| `romance.rites` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `romance.granted` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `romance.refused` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `romance.vow` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `romance.exclusive` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `allowance` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `purse` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `room.levels.space` | – | – | ● | ● | – | – | ● | ● | ● | ● | Visit, Town, Cast, Conversation, Narration, Event |
| `room.levels.bed` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `room.levels.bath` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `room.levels.view` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `room.levels.climate` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `room.extras` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `room.used_to` | – | – | – | – | – | – | – | – | – | – |  |
| `latitude` | ● | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `legwear` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `origin.slave_years` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.features.*.id` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.features.*.seed` | – | – | – | – | – | – | – | – | – | – |  |
| `body.features.*.detail` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `body.features.*.where` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `health.sore.arm` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `womb.fetuses.*.week` | – | – | – | – | – | – | ● | ● | ● | ● | Conversation, Narration, Event |
| `womb.fetuses.*.genes.height_cm` | – | – | – | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.face` | – | – | – | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.boobs` | – | – | – | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.butt` | – | – | – | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.hips` | – | – | – | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.waist` | – | – | – | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.skin` | – | – | – | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.hair_color` | – | – | – | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.eye_color` | – | – | – | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.intelligence` | – | – | – | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.fertility` | – | – | – | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.conditions` | – | – | – | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.sex` | – | – | – | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.viable` | – | – | – | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.by_owner` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `counters.talks` | – | – | – | – | – | – | – | – | – | – |  |
| `counters.firstContactWeek` | – | – | – | – | – | – | – | ● | ● | ● |  |
| `counters.lastContactWeek` | – | – | – | – | – | – | – | ● | ● | ● |  |
| `room.touches.*.week` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `room.touches.*.text` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `rules.between` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `rules.release` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `rules.consent` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `rules.relationships` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `rules.outsiders` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `rules.speech` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `rules.mobility` | – | – | – | ● | – | – | ● | ● | – | ● | Town, Conversation, Narration, Event |
| `facility` | – | – | ● | ● | – | – | – | ● | ● | ● | Visit, Town, Cast, Conversation, Narration, Event |
| `agreements.*.by` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `agreements.*.rule` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `agreements.*.week` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `ways.*.text` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `ways.*.week` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |
| `look.glasses` | – | – | – | – | – | – | ● | ● | – | ● | Conversation, Narration, Event |

| Field | [Income](../src/engine/economy.ts) | [Value](../src/engine/economy.ts) | [Bond](../src/engine/obedience.ts) | [Standing](../src/engine/romance.ts) | [Housing](../src/engine/rooms.ts) | [Stress](../src/engine/psyche.ts) | Required here |
|---|:---:|:---:|:---:|:---:|:---:|:---:|---|
| `name` | – | – | – | – | – | – |  |
| `surname` | – | – | – | – | – | – |  |
| `pronouns` | – | – | – | – | – | – |  |
| `age` | – | – | – | – | – | – |  |
| `birth_week` | – | – | – | – | – | – |  |
| `physical_age` | – | ● | – | – | – | – | Value |
| `origin.nationality` | – | – | – | – | – | – |  |
| `origin.race` | – | – | – | – | – | – |  |
| `origin.career` | – | – | – | – | – | – |  |
| `origin.background` | – | – | – | – | – | – |  |
| `origin.acquired_week` | – | – | – | – | – | – |  |
| `origin.acquired_how` | – | – | – | – | – | – |  |
| `origin.from` | – | – | – | – | – | – |  |
| `origin.how` | – | – | – | – | – | – |  |
| `body.height_cm` | – | – | – | – | – | – |  |
| `body.weight_kg` | – | – | – | – | – | – |  |
| `body.weight` | – | – | – | – | – | – |  |
| `body.muscle` | – | – | – | – | – | – |  |
| `body.face` | – | ● | – | – | – | – | Value |
| `body.face_shape` | – | – | – | – | – | – |  |
| `body.boobs` | – | – | – | – | – | – |  |
| `body.boob_implant` | – | – | – | – | – | – |  |
| `body.nipples` | – | – | – | – | – | – |  |
| `body.areolae` | – | – | – | – | – | – |  |
| `body.butt` | – | – | – | – | – | – |  |
| `body.butt_implant` | – | – | – | – | – | – |  |
| `body.hips` | – | – | – | – | – | – |  |
| `body.waist` | – | – | – | – | – | – |  |
| `body.shoulders` | – | – | – | – | – | – |  |
| `body.vagina` | – | – | – | – | – | – |  |
| `body.vagina_lube` | – | – | – | – | – | – |  |
| `body.clit` | – | – | – | – | – | – |  |
| `body.labia` | – | – | – | – | – | – |  |
| `body.hymen` | – | – | – | – | – | – |  |
| `body.dick` | – | – | – | – | – | – |  |
| `body.foreskin` | – | – | – | – | – | – |  |
| `body.balls` | – | – | – | – | – | – |  |
| `body.prostate` | – | – | – | – | – | – |  |
| `body.anus` | – | – | – | – | – | – |  |
| `body.lactation` | – | – | – | – | – | – |  |
| `body.lactation_weeks` | – | – | – | – | – | – |  |
| `body.belly` | – | – | – | – | – | – |  |
| `body.belly_implant` | – | – | – | – | – | – |  |
| `body.belly_sag` | – | – | – | – | – | – |  |
| `body.skin` | – | – | – | – | – | – |  |
| `body.hair_color` | – | – | – | – | – | – |  |
| `body.hair_length` | – | – | – | – | – | – |  |
| `body.hair_style` | – | – | – | – | – | – |  |
| `body.pubic_hair` | – | – | – | – | – | – |  |
| `body.eye_color` | – | – | – | – | – | – |  |
| `body.eyes` | – | – | – | – | – | – |  |
| `body.ears` | – | – | – | – | – | – |  |
| `body.voice` | – | – | – | – | – | – |  |
| `body.teeth` | – | – | – | – | – | – |  |
| `body.marks.*.kind` | – | – | – | – | – | – |  |
| `body.marks.*.where` | – | – | – | – | – | – |  |
| `body.marks.*.what` | – | – | – | – | – | – |  |
| `body.marks.*.week` | – | – | – | – | – | – |  |
| `body.appearance_facts` | – | – | – | – | – | – |  |
| `body.appearance_now` | – | – | – | – | – | – |  |
| `body.scrotum` | – | – | – | – | – | – |  |
| `body.feet.size` | – | – | – | – | – | – |  |
| `body.feet.arch` | – | – | – | – | – | – |  |
| `body.feet.soles` | – | – | – | – | – | – |  |
| `body.feet.ticklish` | – | – | – | – | – | – |  |
| `body.feet.toenails` | – | – | – | – | – | – |  |
| `body.feet.heels_clipped` | – | – | – | – | – | – |  |
| `body.feet.jewelry` | – | – | – | – | – | – |  |
| `body.feet.shape` | – | – | – | – | – | – |  |
| `body.feet.width` | – | – | – | – | – | – |  |
| `psyche.relaxation` | – | ● | ● | ● | ● | ● | Stress |
| `psyche.capacity` | – | – | – | – | – | ● | Stress |
| `psyche.capacity_born` | – | – | ● | – | ● | – |  |
| `psyche.recovery` | – | – | – | – | – | ● | Stress |
| `psyche.braced_run` | – | – | – | – | – | – |  |
| `psyche.settled_run` | – | – | – | – | – | – |  |
| `psyche.consecutive_clenched` | – | – | – | – | – | – |  |
| `psyche.open_run` | – | – | – | – | – | – |  |
| `psyche.prev_relaxation` | – | – | – | – | – | – |  |
| `psyche.discharge_lift` | – | – | – | – | – | ● | Stress |
| `psyche.state` | – | ● | ● | ● | – | ● |  |
| `psyche.mood` | – | – | – | – | – | ● |  |
| `psyche.active_states` | – | – | – | – | – | – |  |
| `psyche.arousal` | – | – | – | – | – | – |  |
| `psyche.libido` | – | – | – | – | – | – |  |
| `psyche.break_mode` | – | – | – | – | – | – |  |
| `persona.background` | – | – | – | – | – | – |  |
| `persona.life_history` | – | – | – | – | – | – |  |
| `persona.core_traits` | – | – | – | – | – | – |  |
| `persona.values` | – | – | – | – | – | – |  |
| `persona.speech_pattern` | – | – | – | – | – | – |  |
| `persona.attachment.style` | – | ● | ● | ● | – | – |  |
| `persona.attachment.under_threat` | – | – | – | – | – | – |  |
| `persona.attachment.soothed_by` | – | – | – | – | – | – |  |
| `persona.conscience` | – | – | – | – | – | – |  |
| `persona.intelligence` | – | – | – | – | – | – |  |
| `persona.education` | – | ● | – | – | – | – | Value |
| `persona.texture` | – | – | – | – | – | – |  |
| `persona.attracted_to` | – | – | – | – | – | – |  |
| `persona.taste` | – | – | – | – | – | – |  |
| `persona.fetishes.*.name` | – | – | – | – | – | – |  |
| `persona.fetishes.*.strength` | – | – | – | – | – | – |  |
| `persona.fetishes.*.known` | – | – | – | – | – | – |  |
| `persona.quirk.id` | – | – | – | – | – | – |  |
| `persona.quirk.known` | – | – | – | – | – | – |  |
| `persona.flaw.id` | – | – | – | – | – | – |  |
| `persona.flaw.known` | – | – | – | – | – | – |  |
| `persona.flaw.worn` | – | – | – | – | – | – |  |
| `persona.preferred_hole.hole` | – | – | – | – | – | – |  |
| `persona.preferred_hole.known` | – | – | – | – | – | – |  |
| `persona.gregariousness` | – | – | – | – | – | – |  |
| `persona.behavior.quirk` | – | – | – | – | – | – |  |
| `persona.behavior.flaw` | – | – | – | – | – | – |  |
| `persona.behavior.worn` | – | – | – | – | – | – |  |
| `persona.talents` | – | – | – | – | – | – |  |
| `persona.grain` | – | – | – | – | – | – |  |
| `persona.interests` | – | – | – | – | – | – |  |
| `persona.goals` | – | – | – | – | – | – |  |
| `persona.own_v` | – | – | – | – | – | – |  |
| `persona.temperament.openness` | – | – | – | – | – | – |  |
| `persona.temperament.conscientiousness` | – | – | – | – | – | – |  |
| `persona.temperament.extraversion` | – | – | – | – | – | – |  |
| `persona.temperament.agreeableness` | – | – | – | – | – | – |  |
| `persona.temperament.neuroticism` | – | – | – | – | – | – |  |
| `persona.speech.words` | – | – | – | – | – | – |  |
| `persona.speech.sentence` | – | – | – | – | – | – |  |
| `persona.speech.spread` | – | – | – | – | – | – |  |
| `persona.speech.fumble` | – | – | – | – | – | – |  |
| `persona.speech.stress` | – | – | – | – | – | – |  |
| `persona.speech.formality` | – | – | – | – | – | – |  |
| `persona.speech.swearing` | – | – | – | – | – | – |  |
| `persona.speech.directness` | – | – | – | – | – | – |  |
| `persona.speech.tangents` | – | – | – | – | – | – |  |
| `persona.speech.humour` | – | – | – | – | – | – |  |
| `persona.speech.asks` | – | – | – | – | – | – |  |
| `persona.speech.feeling` | – | – | – | – | – | – |  |
| `persona.speech.vocabulary` | – | – | – | – | – | – |  |
| `persona.speech.fillers` | – | – | – | – | – | – |  |
| `persona.speech.opener` | – | – | – | – | – | – |  |
| `persona.speech.second.language` | – | – | – | – | – | – |  |
| `persona.speech.second.fluency` | – | – | – | – | – | – |  |
| `persona.dealing.guile` | – | – | – | – | – | – |  |
| `persona.dealing.sureness` | – | – | – | – | – | – |  |
| `persona.dealing.bent` | – | – | – | – | – | – |  |
| `persona.dealing.ploys` | – | – | – | – | – | – |  |
| `persona.portrait` | – | – | – | – | – | – |  |
| `persona.own_lines.reg` | – | – | – | – | – | – |  |
| `persona.own_lines.lines.open` | – | – | – | – | – | – |  |
| `persona.own_lines.lines.talk_open` | – | – | – | – | – | – |  |
| `persona.own_lines.lines.tender` | – | – | – | – | – | – |  |
| `persona.own_lines.lines.praise` | – | – | – | – | – | – |  |
| `persona.own_lines.lines.hold` | – | – | – | – | – | – |  |
| `persona.own_lines.lines.mock` | – | – | – | – | – | – |  |
| `persona.own_lines.lines.dismiss` | – | – | – | – | – | – |  |
| `persona.own_lines.lines.thank` | – | – | – | – | – | – |  |
| `persona.own_lines.lines.pain` | – | – | – | – | – | – |  |
| `persona.own_lines.lines.wanted` | – | – | – | – | – | – |  |
| `persona.own_lines.lines.endured` | – | – | – | – | – | – |  |
| `persona.own_lines.lines.hated` | – | – | – | – | – | – |  |
| `persona.voice.diction` | – | – | – | – | – | – |  |
| `persona.voice.syntax` | – | – | – | – | – | – |  |
| `persona.voice.rhythm` | – | – | – | – | – | – |  |
| `persona.voice.agenda` | – | – | – | – | – | – |  |
| `persona.voice.tics` | – | – | – | – | – | – |  |
| `persona.voice.never_says` | – | – | – | – | – | – |  |
| `persona.voice.example_lines` | – | – | – | – | – | – |  |
| `persona.anecdotes` | – | – | – | – | – | – |  |
| `persona.signature` | – | – | – | – | – | – |  |
| `persona.exchanges.*.you` | – | – | – | – | – | – |  |
| `persona.exchanges.*.her` | – | – | – | – | – | – |  |
| `persona.paraphilia` | – | – | – | – | – | – |  |
| `skills.oral` | – | ● | – | – | – | – |  |
| `skills.vaginal` | – | ● | – | – | – | – |  |
| `skills.anal` | – | ● | – | – | – | – |  |
| `skills.penetrative` | – | – | – | – | – | – |  |
| `skills.whoring` | – | ● | – | – | – | – |  |
| `skills.entertainment` | – | ● | – | – | – | – |  |
| `skills.combat` | – | – | – | – | – | – |  |
| `skills.management.general` | – | – | – | – | – | – |  |
| `health.health` | – | ● | ● | – | – | – | Value |
| `health.energy` | – | – | – | – | – | – |  |
| `health.attrition` | – | – | – | – | – | – |  |
| `health.illness` | – | – | – | – | – | – |  |
| `health.drugs` | ● | – | – | – | – | – | Income |
| `health.curatives` | ● | – | – | – | – | – | Income |
| `health.aphrodisiacs` | ● | – | – | – | – | – | Income |
| `health.addiction` | – | – | – | – | – | – |  |
| `health.injuries.*.what` | – | – | – | – | – | – |  |
| `health.injuries.*.severity` | – | – | – | – | – | – |  |
| `health.injuries.*.week` | – | – | – | – | – | – |  |
| `health.recovery_weeks` | ● | – | – | – | – | – | Income |
| `health.diet` | ● | – | – | – | – | – | Income |
| `womb.fertility` | – | – | – | – | – | – |  |
| `womb.cycle_day` | – | – | – | – | – | – |  |
| `womb.fertile_known` | – | – | – | – | – | – |  |
| `womb.weeks` | – | – | – | – | – | – |  |
| `womb.contraceptives` | – | – | – | – | – | – |  |
| `womb.sterile` | – | – | – | – | – | – |  |
| `womb.uterus` | – | – | – | – | – | – |  |
| `womb.births` | – | – | – | – | – | – |  |
| `womb.miscarriages` | – | – | – | – | – | – |  |
| `womb.abortions` | – | – | – | – | – | – |  |
| `womb.exposures` | – | – | – | – | – | – |  |
| `bond.bond` | – | ● | ● | ● | – | – | Bond |
| `bond.fear` | – | ● | ● | ● | – | – | Bond, Standing, Value |
| `bond.resentment` | – | ● | ● | ● | – | – | Bond, Standing |
| `bond.hope` | – | ● | ● | ● | – | – | Bond |
| `bond.weeks_since_kindness` | – | – | – | – | – | – |  |
| `bond.weeks_since_cruelty` | – | – | – | – | – | – |  |
| `assignment` | ● | – | – | – | – | – | Income |
| `rules_exempt` | – | – | – | – | – | – |  |
| `rules_applied` | – | – | – | – | – | – |  |
| `status` | – | – | – | – | – | – |  |
| `clothes` | – | – | – | – | – | – |  |
| `collar` | – | – | – | – | – | – |  |
| `shoes` | – | – | – | – | – | – |  |
| `chastity.vagina` | – | – | – | – | – | – |  |
| `chastity.anus` | – | – | – | – | – | – |  |
| `chastity.penis` | – | – | – | – | – | – |  |
| `economics.price_paid` | – | – | – | – | – | – |  |
| `economics.weeks_owned` | – | – | ● | – | – | – | Bond |
| `economics.income_last_week` | – | – | – | – | – | – |  |
| `economics.income_lifetime` | – | – | – | – | – | – |  |
| `economics.upkeep_last_week` | – | – | – | – | – | – |  |
| `economics.upkeep_lifetime` | – | – | – | – | – | – |  |
| `economics.customers_last_week` | – | – | – | – | – | – |  |
| `fame.prestige` | – | ● | – | – | – | – |  |
| `fame.why` | – | – | – | – | – | – |  |
| `fame.porn_fame` | – | – | – | – | – | – |  |
| `fame.porn_focus` | – | – | – | – | – | – |  |
| `central` | – | – | – | – | – | – |  |
| `romance.standing` | – | – | – | ● | – | – | Standing |
| `romance.since_week` | – | – | – | ● | – | – | Standing |
| `romance.dominion` | – | – | – | – | – | – |  |
| `romance.rites` | – | – | – | – | – | – |  |
| `romance.granted` | – | – | – | – | – | – |  |
| `romance.refused` | – | – | – | – | – | – |  |
| `romance.vow` | – | – | – | – | – | – |  |
| `romance.exclusive` | – | – | – | – | – | – |  |
| `allowance` | – | – | – | – | – | – |  |
| `purse` | – | – | – | – | – | – |  |
| `room.levels.space` | – | – | – | – | ● | – | Housing |
| `room.levels.bed` | – | – | – | – | ● | – | Housing |
| `room.levels.bath` | – | – | – | – | ● | – | Housing |
| `room.levels.view` | – | – | – | – | ● | – | Housing |
| `room.levels.climate` | – | – | – | – | ● | – | Housing |
| `room.extras` | – | – | – | – | ● | – | Housing |
| `room.used_to` | – | – | – | – | ● | – | Housing |
| `latitude` | – | – | – | – | – | – |  |
| `legwear` | – | – | – | – | – | – |  |
| `origin.slave_years` | – | – | – | – | – | – |  |
| `body.features.*.id` | – | ● | – | – | – | – |  |
| `body.features.*.seed` | – | – | – | – | – | – |  |
| `body.features.*.detail` | – | – | – | – | – | – |  |
| `body.features.*.where` | – | – | – | – | – | – |  |
| `health.sore.arm` | – | – | – | – | – | – |  |
| `womb.fetuses.*.week` | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.height_cm` | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.face` | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.boobs` | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.butt` | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.hips` | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.waist` | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.skin` | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.hair_color` | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.eye_color` | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.intelligence` | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.fertility` | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.conditions` | – | – | – | – | – | – |  |
| `womb.fetuses.*.sex` | – | – | – | – | – | – |  |
| `womb.fetuses.*.viable` | – | – | – | – | – | – |  |
| `womb.fetuses.*.by_owner` | – | – | – | – | – | – |  |
| `counters.talks` | – | – | – | – | – | – |  |
| `counters.firstContactWeek` | – | – | – | – | – | – |  |
| `counters.lastContactWeek` | – | – | – | – | – | – |  |
| `room.touches.*.week` | – | – | – | – | – | – |  |
| `room.touches.*.text` | – | – | – | – | – | – |  |
| `rules.between` | – | – | – | – | – | – |  |
| `rules.release` | – | – | – | – | – | – |  |
| `rules.consent` | – | – | – | – | – | – |  |
| `rules.relationships` | – | – | – | – | – | – |  |
| `rules.outsiders` | – | – | – | – | – | – |  |
| `rules.speech` | – | – | – | – | – | – |  |
| `rules.mobility` | – | – | – | – | – | – |  |
| `facility` | ● | – | – | – | – | – | Income |
| `agreements.*.by` | – | – | – | – | – | – |  |
| `agreements.*.rule` | – | – | – | – | – | – |  |
| `agreements.*.week` | – | – | – | – | – | – |  |
| `ways.*.text` | – | – | – | – | – | – |  |
| `ways.*.week` | – | – | – | – | – | – |  |
| `look.glasses` | – | – | – | – | – | – |  |

| Field | [Contact](../src/engine/acquaintance.ts) | [Attraction](../src/engine/social.ts) | [Offline](../src/engine/voice.ts) | [Portrait](../src/engine/portrait.ts) | [Genes](../src/engine/pregnancy.ts) | [Birthday](../src/engine/pregnancy.ts) | [Family](../src/engine/pregnancy.ts) | Required here |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|---|
| `name` | – | – | – | – | – | – | – |  |
| `surname` | – | – | – | – | – | – | ● |  |
| `pronouns` | – | – | – | – | – | – | – |  |
| `age` | – | – | – | – | – | ● | – |  |
| `birth_week` | – | – | – | – | – | ● | – | Birthday |
| `physical_age` | – | – | – | ● | – | – | – | Portrait |
| `origin.nationality` | – | – | – | ● | – | – | – |  |
| `origin.race` | – | – | – | – | – | – | – |  |
| `origin.career` | – | – | – | – | – | – | – |  |
| `origin.background` | – | – | – | – | – | – | – |  |
| `origin.acquired_week` | ● | – | ● | – | – | – | – |  |
| `origin.acquired_how` | – | – | – | – | – | – | – |  |
| `origin.from` | – | – | – | – | – | – | – |  |
| `origin.how` | – | – | – | – | – | – | – |  |
| `body.height_cm` | – | – | – | – | ● | – | – | Genes |
| `body.weight_kg` | – | – | – | – | – | – | – |  |
| `body.weight` | – | – | – | ● | – | – | – |  |
| `body.muscle` | – | – | – | ● | – | – | – |  |
| `body.face` | – | ● | – | – | ● | – | – | Genes |
| `body.face_shape` | – | – | – | – | – | – | – |  |
| `body.boobs` | – | – | – | ● | ● | – | – |  |
| `body.boob_implant` | – | – | – | – | ● | – | – |  |
| `body.nipples` | – | – | – | – | – | – | – |  |
| `body.areolae` | – | – | – | – | – | – | – |  |
| `body.butt` | – | – | – | – | ● | – | – |  |
| `body.butt_implant` | – | – | – | – | ● | – | – |  |
| `body.hips` | – | – | – | – | ● | – | – |  |
| `body.waist` | – | – | – | – | ● | – | – |  |
| `body.shoulders` | – | – | – | – | – | – | – |  |
| `body.vagina` | – | – | – | – | – | – | – |  |
| `body.vagina_lube` | – | – | – | – | – | – | – |  |
| `body.clit` | – | – | – | – | – | – | – |  |
| `body.labia` | – | – | – | – | – | – | – |  |
| `body.hymen` | – | – | – | – | – | – | – |  |
| `body.dick` | – | – | – | – | – | – | – |  |
| `body.foreskin` | – | – | – | – | – | – | – |  |
| `body.balls` | – | – | – | – | – | – | – |  |
| `body.prostate` | – | – | – | – | – | – | – |  |
| `body.anus` | – | – | – | – | – | – | – |  |
| `body.lactation` | – | – | – | – | – | – | – |  |
| `body.lactation_weeks` | – | – | – | – | – | – | – |  |
| `body.belly` | – | – | – | – | – | – | – |  |
| `body.belly_implant` | – | – | – | – | – | – | – |  |
| `body.belly_sag` | – | – | – | – | – | – | – |  |
| `body.skin` | – | – | – | ● | ● | – | – | Portrait, Genes |
| `body.hair_color` | – | – | – | ● | ● | – | – | Portrait, Genes |
| `body.hair_length` | – | – | – | ● | – | – | – | Portrait |
| `body.hair_style` | – | – | – | – | – | – | – |  |
| `body.pubic_hair` | – | – | – | – | – | – | – |  |
| `body.eye_color` | – | – | – | ● | ● | – | – | Portrait, Genes |
| `body.eyes` | – | – | – | – | – | – | – |  |
| `body.ears` | – | – | – | – | – | – | – |  |
| `body.voice` | – | – | ● | – | – | – | – |  |
| `body.teeth` | – | – | – | – | – | – | – |  |
| `body.marks.*.kind` | – | – | – | – | – | – | – |  |
| `body.marks.*.where` | – | – | – | – | – | – | – |  |
| `body.marks.*.what` | – | – | – | – | – | – | – |  |
| `body.marks.*.week` | – | – | – | – | – | – | – |  |
| `body.appearance_facts` | – | ● | – | – | – | – | – | Attraction |
| `body.appearance_now` | – | – | – | – | – | – | – |  |
| `body.scrotum` | – | – | – | – | – | – | – |  |
| `body.feet.size` | – | – | – | – | – | – | – |  |
| `body.feet.arch` | – | – | – | – | – | – | – |  |
| `body.feet.soles` | – | – | – | – | – | – | – |  |
| `body.feet.ticklish` | – | – | – | – | – | – | – |  |
| `body.feet.toenails` | – | – | – | – | – | – | – |  |
| `body.feet.heels_clipped` | – | – | – | – | – | – | – |  |
| `body.feet.jewelry` | – | – | – | – | – | – | – |  |
| `body.feet.shape` | – | – | – | – | – | – | – |  |
| `body.feet.width` | – | – | – | – | – | – | – |  |
| `psyche.relaxation` | – | – | ● | – | – | – | – |  |
| `psyche.capacity` | – | – | – | – | – | – | – |  |
| `psyche.capacity_born` | – | – | – | – | – | – | – |  |
| `psyche.recovery` | – | – | – | – | – | – | – |  |
| `psyche.braced_run` | – | – | – | – | – | – | – |  |
| `psyche.settled_run` | – | – | – | – | – | – | – |  |
| `psyche.consecutive_clenched` | – | – | – | – | – | – | – |  |
| `psyche.open_run` | – | – | – | – | – | – | – |  |
| `psyche.prev_relaxation` | – | – | – | – | – | – | – |  |
| `psyche.discharge_lift` | – | – | – | – | – | – | – |  |
| `psyche.state` | – | – | – | – | – | – | – |  |
| `psyche.mood` | – | – | – | – | – | – | – |  |
| `psyche.active_states` | – | – | – | – | – | – | – |  |
| `psyche.arousal` | – | – | – | – | – | – | – |  |
| `psyche.libido` | – | – | – | – | – | – | – |  |
| `psyche.break_mode` | – | – | – | – | – | – | – |  |
| `persona.background` | – | – | – | – | – | – | – |  |
| `persona.life_history` | – | – | – | – | – | – | – |  |
| `persona.core_traits` | – | – | – | – | – | – | – |  |
| `persona.values` | – | – | – | – | – | – | – |  |
| `persona.speech_pattern` | – | – | – | – | – | – | – |  |
| `persona.attachment.style` | – | – | – | – | – | – | – |  |
| `persona.attachment.under_threat` | – | – | – | – | – | – | – |  |
| `persona.attachment.soothed_by` | – | – | – | – | – | – | – |  |
| `persona.conscience` | – | – | – | – | – | – | – |  |
| `persona.intelligence` | – | – | – | – | ● | – | – | Genes |
| `persona.education` | – | – | – | – | – | – | – |  |
| `persona.texture` | – | – | – | – | – | – | – |  |
| `persona.attracted_to` | – | – | – | – | – | – | – |  |
| `persona.taste` | – | – | – | – | – | – | – |  |
| `persona.fetishes.*.name` | – | – | – | – | – | – | – |  |
| `persona.fetishes.*.strength` | – | – | – | – | – | – | – |  |
| `persona.fetishes.*.known` | – | – | – | – | – | – | – |  |
| `persona.quirk.id` | – | – | – | – | – | – | – |  |
| `persona.quirk.known` | – | – | – | – | – | – | – |  |
| `persona.flaw.id` | – | – | – | – | – | – | – |  |
| `persona.flaw.known` | – | – | – | – | – | – | – |  |
| `persona.flaw.worn` | – | – | – | – | – | – | – |  |
| `persona.preferred_hole.hole` | – | – | – | – | – | – | – |  |
| `persona.preferred_hole.known` | – | – | – | – | – | – | – |  |
| `persona.gregariousness` | – | – | – | – | – | – | – |  |
| `persona.behavior.quirk` | – | – | – | – | – | – | – |  |
| `persona.behavior.flaw` | – | – | – | – | – | – | – |  |
| `persona.behavior.worn` | – | – | – | – | – | – | – |  |
| `persona.talents` | – | – | – | – | – | – | – |  |
| `persona.grain` | – | – | – | – | – | – | – |  |
| `persona.interests` | – | – | – | – | – | – | – |  |
| `persona.goals` | – | – | – | – | – | – | – |  |
| `persona.own_v` | – | – | – | – | – | – | – |  |
| `persona.temperament.openness` | – | – | – | – | – | – | – |  |
| `persona.temperament.conscientiousness` | – | – | – | – | – | – | – |  |
| `persona.temperament.extraversion` | – | – | – | – | – | – | – |  |
| `persona.temperament.agreeableness` | – | – | – | – | – | – | – |  |
| `persona.temperament.neuroticism` | – | – | – | – | – | – | – |  |
| `persona.speech.words` | – | – | – | – | – | – | – |  |
| `persona.speech.sentence` | – | – | – | – | – | – | – |  |
| `persona.speech.spread` | – | – | – | – | – | – | – |  |
| `persona.speech.fumble` | – | – | – | – | – | – | – |  |
| `persona.speech.stress` | – | – | – | – | – | – | – |  |
| `persona.speech.formality` | – | – | – | – | – | – | – |  |
| `persona.speech.swearing` | – | – | – | – | – | – | – |  |
| `persona.speech.directness` | – | – | – | – | – | – | – |  |
| `persona.speech.tangents` | – | – | – | – | – | – | – |  |
| `persona.speech.humour` | – | – | – | – | – | – | – |  |
| `persona.speech.asks` | – | – | – | – | – | – | – |  |
| `persona.speech.feeling` | – | – | – | – | – | – | – |  |
| `persona.speech.vocabulary` | – | – | – | – | – | – | – |  |
| `persona.speech.fillers` | – | – | – | – | – | – | – |  |
| `persona.speech.opener` | – | – | – | – | – | – | – |  |
| `persona.speech.second.language` | – | – | – | – | – | – | – |  |
| `persona.speech.second.fluency` | – | – | – | – | – | – | – |  |
| `persona.dealing.guile` | – | – | – | – | – | – | – |  |
| `persona.dealing.sureness` | – | – | – | – | – | – | – |  |
| `persona.dealing.bent` | – | – | – | – | – | – | – |  |
| `persona.dealing.ploys` | – | – | – | – | – | – | – |  |
| `persona.portrait` | – | – | – | – | – | – | – |  |
| `persona.own_lines.reg` | – | – | – | – | – | – | – |  |
| `persona.own_lines.lines.open` | – | – | ● | – | – | – | – | Offline |
| `persona.own_lines.lines.talk_open` | – | – | ● | – | – | – | – | Offline |
| `persona.own_lines.lines.tender` | – | – | ● | – | – | – | – | Offline |
| `persona.own_lines.lines.praise` | – | – | ● | – | – | – | – | Offline |
| `persona.own_lines.lines.hold` | – | – | ● | – | – | – | – | Offline |
| `persona.own_lines.lines.mock` | – | – | ● | – | – | – | – | Offline |
| `persona.own_lines.lines.dismiss` | – | – | ● | – | – | – | – | Offline |
| `persona.own_lines.lines.thank` | – | – | ● | – | – | – | – | Offline |
| `persona.own_lines.lines.pain` | – | – | ● | – | – | – | – | Offline |
| `persona.own_lines.lines.wanted` | – | – | ● | – | – | – | – | Offline |
| `persona.own_lines.lines.endured` | – | – | ● | – | – | – | – | Offline |
| `persona.own_lines.lines.hated` | – | – | ● | – | – | – | – | Offline |
| `persona.voice.diction` | – | – | – | – | – | – | – |  |
| `persona.voice.syntax` | – | – | – | – | – | – | – |  |
| `persona.voice.rhythm` | – | – | – | – | – | – | – |  |
| `persona.voice.agenda` | – | – | – | – | – | – | – |  |
| `persona.voice.tics` | – | – | – | – | – | – | – |  |
| `persona.voice.never_says` | – | – | – | – | – | – | – |  |
| `persona.voice.example_lines` | – | – | – | – | – | – | – |  |
| `persona.anecdotes` | – | – | – | – | – | – | – |  |
| `persona.signature` | – | – | – | – | – | – | – |  |
| `persona.exchanges.*.you` | – | – | – | – | – | – | – |  |
| `persona.exchanges.*.her` | – | – | – | – | – | – | – |  |
| `persona.paraphilia` | – | – | – | – | – | – | – |  |
| `skills.oral` | – | – | – | – | – | – | – |  |
| `skills.vaginal` | – | – | – | – | – | – | – |  |
| `skills.anal` | – | – | – | – | – | – | – |  |
| `skills.penetrative` | – | – | – | – | – | – | – |  |
| `skills.whoring` | – | – | – | – | – | – | – |  |
| `skills.entertainment` | – | – | – | – | – | – | – |  |
| `skills.combat` | – | – | – | – | – | – | – |  |
| `skills.management.general` | – | – | – | – | – | – | – |  |
| `health.health` | – | – | – | – | – | – | – |  |
| `health.energy` | – | – | – | – | – | – | – |  |
| `health.attrition` | – | – | – | – | – | – | – |  |
| `health.illness` | – | – | – | – | – | – | – |  |
| `health.drugs` | – | – | – | – | – | – | – |  |
| `health.curatives` | – | – | – | – | – | – | – |  |
| `health.aphrodisiacs` | – | – | – | – | – | – | – |  |
| `health.addiction` | – | – | – | – | – | – | – |  |
| `health.injuries.*.what` | – | – | – | – | – | – | – |  |
| `health.injuries.*.severity` | – | – | – | – | – | – | – |  |
| `health.injuries.*.week` | – | – | – | – | – | – | – |  |
| `health.recovery_weeks` | – | – | – | – | – | – | – |  |
| `health.diet` | – | – | – | – | – | – | – |  |
| `womb.fertility` | – | – | – | – | ● | – | – | Genes |
| `womb.cycle_day` | – | – | – | – | – | – | – |  |
| `womb.fertile_known` | – | – | – | – | – | – | – |  |
| `womb.weeks` | – | – | – | – | – | – | – |  |
| `womb.contraceptives` | – | – | – | – | – | – | – |  |
| `womb.sterile` | – | – | – | – | – | – | – |  |
| `womb.uterus` | – | – | – | – | – | – | – |  |
| `womb.births` | – | – | – | – | – | – | – |  |
| `womb.miscarriages` | – | – | – | – | – | – | – |  |
| `womb.abortions` | – | – | – | – | – | – | – |  |
| `womb.exposures` | – | – | – | – | – | – | – |  |
| `bond.bond` | – | – | – | – | – | – | – |  |
| `bond.fear` | – | – | – | – | – | – | – |  |
| `bond.resentment` | – | – | – | – | – | – | – |  |
| `bond.hope` | – | – | – | – | – | – | – |  |
| `bond.weeks_since_kindness` | – | – | – | – | – | – | – |  |
| `bond.weeks_since_cruelty` | – | – | – | – | – | – | – |  |
| `assignment` | – | – | – | – | – | – | – |  |
| `rules_exempt` | – | – | – | – | – | – | – |  |
| `rules_applied` | – | – | – | – | – | – | – |  |
| `status` | – | – | – | – | – | – | – |  |
| `clothes` | – | – | – | – | – | – | – |  |
| `collar` | – | – | – | – | – | – | – |  |
| `shoes` | – | – | – | – | – | – | – |  |
| `chastity.vagina` | – | – | – | – | – | – | – |  |
| `chastity.anus` | – | – | – | – | – | – | – |  |
| `chastity.penis` | – | – | – | – | – | – | – |  |
| `economics.price_paid` | – | – | – | – | – | – | – |  |
| `economics.weeks_owned` | – | – | – | – | – | – | – |  |
| `economics.income_last_week` | – | – | – | – | – | – | – |  |
| `economics.income_lifetime` | – | – | – | – | – | – | – |  |
| `economics.upkeep_last_week` | – | – | – | – | – | – | – |  |
| `economics.upkeep_lifetime` | – | – | – | – | – | – | – |  |
| `economics.customers_last_week` | – | – | – | – | – | – | – |  |
| `fame.prestige` | – | – | – | – | – | – | – |  |
| `fame.why` | – | – | – | – | – | – | – |  |
| `fame.porn_fame` | – | – | – | – | – | – | – |  |
| `fame.porn_focus` | – | – | – | – | – | – | – |  |
| `central` | – | – | – | – | – | – | – |  |
| `romance.standing` | – | – | – | – | – | – | – |  |
| `romance.since_week` | – | – | – | – | – | – | – |  |
| `romance.dominion` | – | – | ● | – | – | – | – |  |
| `romance.rites` | – | – | – | – | – | – | – |  |
| `romance.granted` | – | – | – | – | – | – | – |  |
| `romance.refused` | – | – | – | – | – | – | – |  |
| `romance.vow` | – | – | – | – | – | – | – |  |
| `romance.exclusive` | – | – | – | – | – | – | – |  |
| `allowance` | – | – | – | – | – | – | – |  |
| `purse` | – | – | – | – | – | – | – |  |
| `room.levels.space` | – | – | – | – | – | – | – |  |
| `room.levels.bed` | – | – | – | – | – | – | – |  |
| `room.levels.bath` | – | – | – | – | – | – | – |  |
| `room.levels.view` | – | – | – | – | – | – | – |  |
| `room.levels.climate` | – | – | – | – | – | – | – |  |
| `room.extras` | – | – | – | – | – | – | – |  |
| `room.used_to` | – | – | – | – | – | – | – |  |
| `latitude` | – | – | – | – | – | – | – |  |
| `legwear` | – | – | – | – | – | – | – |  |
| `origin.slave_years` | – | – | – | – | – | – | – |  |
| `body.features.*.id` | – | – | – | – | – | – | – |  |
| `body.features.*.seed` | – | – | – | – | – | – | – |  |
| `body.features.*.detail` | – | – | – | – | – | – | – |  |
| `body.features.*.where` | – | – | – | – | – | – | – |  |
| `health.sore.arm` | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.week` | – | – | – | – | – | – | – |  |
| `womb.fetuses.*.genes.height_cm` | – | – | – | – | – | – | ● | Family |
| `womb.fetuses.*.genes.face` | – | – | – | – | – | – | ● | Family |
| `womb.fetuses.*.genes.boobs` | – | – | – | – | – | – | ● | Family |
| `womb.fetuses.*.genes.butt` | – | – | – | – | – | – | ● | Family |
| `womb.fetuses.*.genes.hips` | – | – | – | – | – | – | ● | Family |
| `womb.fetuses.*.genes.waist` | – | – | – | – | – | – | ● | Family |
| `womb.fetuses.*.genes.skin` | – | – | – | – | – | – | ● | Family |
| `womb.fetuses.*.genes.hair_color` | – | – | – | – | – | – | ● | Family |
| `womb.fetuses.*.genes.eye_color` | – | – | – | – | – | – | ● | Family |
| `womb.fetuses.*.genes.intelligence` | – | – | – | – | – | – | ● | Family |
| `womb.fetuses.*.genes.fertility` | – | – | – | – | – | – | ● | Family |
| `womb.fetuses.*.genes.conditions` | – | – | – | – | – | – | ● | Family |
| `womb.fetuses.*.sex` | – | – | – | – | – | – | ● | Family |
| `womb.fetuses.*.viable` | – | – | – | – | – | – | ● | Family |
| `womb.fetuses.*.by_owner` | – | – | – | – | – | – | ● | Family |
| `counters.talks` | ● | – | – | – | – | – | – | Contact |
| `counters.firstContactWeek` | ● | – | – | – | – | – | – | Contact |
| `counters.lastContactWeek` | ● | – | – | – | – | – | – | Contact |
| `room.touches.*.week` | – | – | – | – | – | – | – |  |
| `room.touches.*.text` | – | – | – | – | – | – | – |  |
| `rules.between` | – | – | – | – | – | – | – |  |
| `rules.release` | – | – | – | – | – | – | – |  |
| `rules.consent` | – | – | – | – | – | – | – |  |
| `rules.relationships` | – | – | – | – | – | – | – |  |
| `rules.outsiders` | – | – | – | – | – | – | – |  |
| `rules.speech` | – | – | – | – | – | – | – |  |
| `rules.mobility` | – | – | – | – | – | – | – |  |
| `facility` | – | – | – | – | – | – | – |  |
| `agreements.*.by` | – | – | – | – | – | – | – |  |
| `agreements.*.rule` | – | – | – | – | – | – | – |  |
| `agreements.*.week` | – | – | – | – | – | – | – |  |
| `ways.*.text` | – | – | – | – | – | – | – |  |
| `ways.*.week` | – | – | – | – | – | – | – |  |
| `look.glasses` | – | – | – | – | – | – | – |  |
