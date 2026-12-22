# Warp character connections

Run `npm run state-map` from Warp. Each row edits one value on a fresh copy of the same adult character after the first mood read. Each column runs independently, offline. A filled circle means the output changed. A dash can indicate a threshold, an irrelevant topic or a missing connection. Counts measure this fixture only.

```mermaid
flowchart LR
  save[Character record]
  save -->|39 changes| Voice[Voice]
  save -->|4 changes| Mood[Mood]
  save -->|5 changes| Visit[Visit]
  save -->|5 changes| Town[Town]
  save -->|40 changes| Choice[Choice]
  save -->|5 changes| Wants[Wants]
  save -->|93 changes| Chat[Chat]
  save -->|96 changes| Scene[Scene]
  save -->|16 changes| Cast[Cast]
  save -->|96 changes| Event[Event]
  Chat --> talk[Conversation]
  Cast --> talk
  Visit --> talk
  Scene --> sceneText[Scene narration]
  Cast --> sceneText
  Voice --> Chat
  Voice --> Scene
  Mood --> Chat
  Mood --> Scene
  Mood --> Event
  Voice --> Event
  Wants --> requests[Requests]
  Scene --> requests
  Choice --> requests
  Scene --> household[Household events]
  Town --> household
  Choice --> household
  Choice --> eventText[Event generation]
  Event --> eventText
```

Voice measures voice, disposition and topics. Town measures day and evening event locations. Choice measures motive and trigger selection without external hints. Mood measures the weekly summary. Visit combines workplace and current whereabouts. Wants measures reasons to approach. Chat and Scene are the individual cards. Cast supplies the final shared facts for both. Event measures the generated event dossier. Chat, Scene and Event use the same topic about work, money, family, fertility, height and health. In play, events use their hint and open threads. The script discovers numeric speech, temperament and dealing controls from the fixture. The downstream arrows describe composition in [moments](../src/engine/moments.ts), [turn](../src/engine/turn.ts) and [dynamic](../src/engine/dynamic.ts).

| Saved field | [Voice](../src/engine/dialogue.ts) | [Mood](../src/engine/alive.ts) | [Visit](../src/engine/whereabouts.ts) | [Town](../src/engine/goings.ts) | [Choice](../src/engine/eventChoice.ts) | [Wants](../src/engine/wants.ts) | [Chat](../src/engine/prompts.ts) | [Scene](../src/engine/prompts.ts) | [Cast](../src/engine/prompts.ts) | [Event](../src/engine/dynamic.ts) |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| `name` | – | – | – | – | ● | – | ● | ● | ● | ● |
| `age` | – | – | – | – | – | – | ● | ● | ● | ● |
| `origin.career` | – | – | – | – | – | – | – | ● | ● | ● |
| `origin.acquired_how` | – | – | – | – | – | – | ● | ● | – | ● |
| `counters.talks` | – | – | – | – | – | – | ● | ● | ● | ● |
| `assignment` | – | – | ● | ● | ● | – | ● | ● | ● | ● |
| `facility` | – | – | ● | ● | – | – | – | ● | ● | ● |
| `room.levels.space` | – | – | ● | ● | – | – | ● | ● | ● | ● |
| `room.levels.bed` | – | – | – | – | – | – | ● | ● | – | ● |
| `room.levels.view` | – | – | – | – | – | – | ● | ● | – | ● |
| `room.levels.bath` | – | – | – | – | – | – | ● | ● | – | ● |
| `room.levels.climate` | – | – | – | – | – | – | ● | ● | – | ● |
| `room.extras` | – | – | – | – | – | – | ● | ● | – | ● |
| `room.touches` | – | – | – | – | – | – | ● | ● | – | ● |
| `allowance` | – | – | – | – | – | – | ● | ● | – | ● |
| `purse` | – | – | – | – | – | – | ● | ● | – | ● |
| `clothes` | – | – | – | – | – | – | ● | ● | ● | ● |
| `shoes` | – | – | – | – | – | – | ● | ● | – | ● |
| `collar` | – | – | – | – | – | – | ● | ● | – | ● |
| `legwear` | – | – | – | – | – | – | ● | ● | – | ● |
| `body.eyes` | – | – | – | – | – | – | ● | ● | ● | ● |
| `body.ears` | – | – | – | – | – | – | ● | ● | ● | ● |
| `body.voice` | ● | – | – | – | ● | – | ● | ● | ● | ● |
| `body.hair_color` | – | – | – | – | – | – | ● | ● | ● | ● |
| `health.energy` | ● | ● | – | – | ● | ● | ● | ● | – | ● |
| `health.illness` | ● | – | – | – | – | – | ● | ● | – | ● |
| `health.recovery_weeks` | ● | – | ● | ● | – | – | ● | ● | – | ● |
| `health.diet` | – | – | – | – | – | – | ● | ● | – | ● |
| `health.injuries` | ● | ● | – | – | – | – | ● | ● | – | ● |
| `psyche.arousal` | ● | ● | – | – | ● | ● | ● | ● | – | ● |
| `psyche.mood` | – | – | – | – | – | – | – | ● | ● | ● |
| `bond.fear` | ● | ● | – | – | ● | – | ● | ● | ● | ● |
| `bond.resentment` | ● | – | – | – | ● | ● | ● | ● | – | ● |
| `persona.gregariousness` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.interests` | ● | – | ● | – | ● | – | ● | ● | – | ● |
| `persona.background` | – | – | – | – | – | – | ● | ● | – | ● |
| `persona.signature` | – | – | – | – | – | – | ● | ● | – | ● |
| `persona.life_history` | – | – | – | – | – | – | ● | ● | – | ● |
| `skills.combat` | – | – | – | – | – | – | ● | ● | – | ● |
| `romance.standing` | ● | – | – | – | – | ● | ● | ● | ● | ● |
| `rules.mobility` | – | – | – | ● | – | – | ● | ● | – | ● |
| `rules.outsiders` | – | – | – | – | – | – | ● | ● | – | ● |
| `rules.speech` | – | – | – | – | – | – | ● | ● | – | ● |
| `skills.management.school` | – | – | – | – | – | – | ● | ● | – | ● |
| `fame.prestige` | – | – | – | – | – | – | ● | ● | – | ● |
| `economics.income_last_week` | – | – | – | – | – | – | ● | ● | – | ● |
| `economics.upkeep_last_week` | – | – | – | – | – | – | ● | ● | – | ● |
| `economics.customers_last_week` | – | – | – | – | – | – | ● | ● | – | ● |
| `economics.price_paid` | – | – | – | – | – | – | ● | ● | – | ● |
| `persona.values` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.goals` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.talents` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.texture` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.core_traits` | – | – | – | – | ● | – | ● | ● | – | ● |
| `persona.voice.agenda` | – | – | – | – | ● | – | ● | ● | – | ● |
| `persona.voice.syntax` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.voice.diction` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.speech_pattern` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.attachment.under_threat` | – | – | – | – | – | – | ● | ● | – | ● |
| `persona.attachment.soothed_by` | – | – | – | – | – | – | ● | ● | – | ● |
| `persona.behavior.quirk` | – | – | – | – | ● | – | ● | ● | – | ● |
| `persona.education` | – | – | – | – | – | – | ● | ● | – | ● |
| `persona.intelligence` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `health.addiction` | – | – | – | – | – | ● | ● | ● | – | ● |
| `health.curatives` | – | – | – | – | – | – | ● | ● | – | ● |
| `health.attrition` | – | – | – | – | – | – | ● | ● | – | ● |
| `body.height_cm` | – | – | – | – | – | – | ● | ● | – | ● |
| `body.weight_kg` | – | – | – | – | – | – | ● | ● | – | ● |
| `body.hair_length` | – | – | – | – | – | – | ● | ● | – | ● |
| `body.muscle` | – | – | – | – | – | – | ● | ● | – | ● |
| `body.eye_color` | – | – | – | – | – | – | ● | ● | ● | ● |
| `body.hair_style` | – | – | – | – | – | – | ● | ● | – | ● |
| `womb.contraceptives` | – | – | – | – | – | – | ● | ● | – | ● |
| `womb.births` | – | – | – | – | – | – | ● | ● | – | ● |
| `womb.sterile` | – | – | – | – | – | – | ● | ● | – | ● |
| `agreements` | – | – | – | – | – | – | ● | ● | – | ● |
| `persona.temperament.openness` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.temperament.conscientiousness` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.temperament.extraversion` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.temperament.agreeableness` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.temperament.neuroticism` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.speech.words` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.speech.sentence` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.speech.spread` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.speech.fumble` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.speech.formality` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.speech.swearing` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.speech.directness` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.speech.tangents` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.speech.humour` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.speech.asks` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.speech.feeling` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.speech.vocabulary` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.dealing.guile` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.dealing.sureness` | ● | – | – | – | ● | – | ● | ● | – | ● |
| `persona.conscience` | ● | – | – | – | ● | – | ● | ● | – | ● |

## No change in this scenario

None.
