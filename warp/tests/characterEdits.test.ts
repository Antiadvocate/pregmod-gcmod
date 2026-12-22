import { check } from "./harness.ts";
import { newGame, sanitize } from "../src/engine/state.ts";
import type { Persona } from "../src/engine/types.ts";
import { LOCKABLE, markSet, setByYou } from "../src/engine/locks.ts";
import { editablePerson, previewEdit, changedLines } from "../src/engine/editorPreview.ts";
import { registerOf, say } from "../src/engine/voice.ts";
import { rng } from "../src/engine/rng.ts";
import { dueForPortrait } from "../src/engine/likeness.ts";
import { tickAwakening } from "../src/engine/kinks.ts";

const s = newGame({seed:"editor-probe", starting_slaves:3});
const p = editablePerson(Object.values(s.people).find(x => x.age >= 18 && x.status === "owned")!);
s.people[p.id] = p;
p.body.voice = 2;
p.persona.speech_own = false;
p.persona.set_by_you = [];
p.persona.portrait = undefined;
p.persona.quirk = undefined;
p.persona.flaw = undefined;
p.persona.preferred_hole = undefined;
p.persona.paraphilia = undefined;
p.persona.fetishes = [];
p.counters.talks = 2;
const a = p.persona;
const edits: Partial<Persona> = {
  core_traits:["quick to forgive"], values:["self-reliance"], texture:["dislikes wool"],
  interests:["restores gramophones"], goals:["learn to read music"], talents:["can repair a reed"],
  background:"Grew up behind a bookshop", signature:"writes in tiny capitals",
  life_history:"Took up painting", attachment:{ ...a.attachment, soothed_by:"comparing maps" },
  voice:{ diction:"wry understatement" }, speech_pattern:"talks in a soft drawl",
  exchanges:[{you:"Done?",her:"Still a few screws loose."}],
  portrait:"Repairs clocks in total silence", anecdotes:["Repaired a damaged watch"],
  behavior:{ quirk:"collects scraps of velvet" }, quirk:{id:"romantic",known:true},
  flaw:{id:"hates anal",known:false,worn:0}, preferred_hole:{hole:"mouth",known:false},
  fetishes:[{name:"submissive",strength:71,known:true}], paraphilia:"attention whore",
  attracted_to:a.attracted_to === "anyone" ? "no one" : "anyone", taste:"people who can sing",
  education:a.education === 91 ? 22 : 91, intelligence:a.intelligence === "sharp" ? "slow" : "sharp",
  gregariousness:a.gregariousness > .5 ? 0 : 1, conscience:a.conscience > .5 ? 0 : 1,
  speech:{...a.speech!,formality:a.speech!.formality > .5 ? 0 : 1},
  dealing:{...a.dealing!,sureness:a.dealing!.sureness > .5 ? 0 : 1},
  temperament:{...a.temperament!,openness:a.temperament!.openness > .5 ? 0 : 1},
  own_lines:{reg:registerOf(p),lines:{open:["I was tuning the radio."]}},
};
const preview = (q: typeof p) => previewEdit(s,q,s.memory[p.id],"How do you spend your time?");
const before = preview(p);
check("every lock in Cheats has an isolated edit fixture", Object.keys(LOCKABLE).every(k=>Object.hasOwn(edits,k)));
for (const key of Object.keys(edits) as (keyof Persona)[]) {
  const q = structuredClone(p);
  Object.assign(q.persona,{[key]:edits[key]});
  markSet(q,key);
  const after = preview(q);
  const changed = key === "own_lines"
    ? say(s,q,"open",rng("custom")).includes("radio")
    : after.conversation !== before.conversation;
  check("editing " + key + " reaches its dialogue channel", setByYou(q,key) && changed);
}
const both = structuredClone(p);
Object.assign(both.persona,edits);
for(const k of Object.keys(LOCKABLE)) markSet(both,k);
s.people[p.id] = both;
const frozen = JSON.stringify(both.persona);
const save = sanitize(JSON.parse(JSON.stringify(s)));
const reloaded = save.people[p.id];
check("authored portrait survives other edits and reload without queuing regeneration",
  reloaded.persona.portrait === edits.portrait && !dueForPortrait(save).includes(reloaded));
check("locked fields survive serialization and load", Object.keys(edits).every(k => {
  const key = k as keyof Persona;
  return JSON.stringify(reloaded.persona[key]) === JSON.stringify(edits[key]);
}));
preview(both);
check("preview cannot alter the original character", JSON.stringify(both.persona) === frozen);
check("reordering lines does not flag every unchanged fact", changedLines("a\nb\nc","b\na") === "c");
for(let week=1;week<180;week++) { save.arcology.week = week; tickAwakening(save); }
check("weekly rolls cannot append to hand-set tastes", reloaded.persona.fetishes.length === 1);
