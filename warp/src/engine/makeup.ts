/**
 * WHO SHE IS, FROM HER NUMBERS — every stat the player can set on a slave, said to the narrator.
 *
 * Her body line used to be a sentence written once, when she was rolled, so making her taller in
 * the editor, dyeing her hair, building muscle on her or tattooing her back changed the numbers and
 * never the woman the narrator wrote. Her temperament, schooling, attachment, health, fertility,
 * collar and shoes weren't on her card at all. Here all of it is read off the record as it stands,
 * every time, so an adjustment is part of her from the next scene on.
 */
import type { Person } from "./types";
import { buildOf } from "./build";
import { assWord } from "./generate";

const band = (x: number, cuts: [number, string][], last: string) => { for (const [c, w] of cuts) if (x < c) return w; return last; };

/** The describeBody sentence at the head of a stored body line, so what's after it (the program that
 *  rewrote her DNA, her ordered marks) can be kept while the head is said fresh. */
const STORED_HEAD = /^\s*\d{1,3},[^.]*\.[^.]*\beyes\.[^.]*\.\s*/;

/** Her body as it is right now, from her stats, with whatever was added to the stored line after. */
export function bodyNow(p: Person): string {
  const b = p.body;
  const tall = band(b.height_cm, [[150, "very small"], [158, "petite"], [166, "of average height"], [175, "tallish"], [184, "tall"]], "very tall");
  const w = buildOf(b.weight);
  const build = { skinny: "skinny", thin: "thin", slim: "slim", plump: "soft and plump", chubby: "chubby", fat: "fat", obese: "very fat" }[w] ?? w;
  const muscle = b.muscle >= 60 ? "heavily muscled" : b.muscle >= 30 ? "visibly strong and toned" : b.muscle >= 10 ? "lightly toned" : b.muscle <= -30 ? "weak, with her muscle wasted away" : "";
  const face = band(b.face, [[10, "an ugly face"], [25, "a plain face"], [45, "an ordinary face"], [65, "a pretty face"], [85, "a beautiful face"]], "a stunning face");
  const shape = b.face_shape === "normal" ? "" : ` with a ${b.face_shape} cast to it`;
  const hair = `${b.hair_color} hair ${b.hair_length <= 2 ? "shaved to stubble" : b.hair_length < 10 ? "cut very short" : b.hair_length < 25 ? "to her jaw" : b.hair_length < 45 ? "to her shoulders" : b.hair_length < 80 ? "down her back" : "down past her waist"}${b.hair_style && !/^(neat|natural|loose)$/i.test(b.hair_style) ? `, worn ${b.hair_style}` : ""}`;
  const breasts = b.boobs > 3000 ? "absurdly huge breasts" : b.boobs > 1200 ? "enormous breasts" : b.boobs > 700 ? "big breasts" : b.boobs > 350 ? "full breasts" : b.boobs > 100 ? "small breasts" : "a flat chest";
  const implant = b.boob_implant > 0 ? `, ${b.boob_implant >= b.boobs * 0.5 ? "mostly" : "partly"} implant` : "";
  const areolae = ["small", "", "wide", "very wide", "huge"][b.areolae] ?? "";
  const nip = `${b.nipples} nipples${areolae ? ` on ${areolae} areolae` : ""}`;
  const hips = ["very narrow hips", "narrow hips", "", "wide hips", "very wide hips", "enormously wide hips"][b.hips + 2] ?? "";
  const waist = b.waist <= -60 ? "a tiny wasp waist" : b.waist <= -25 ? "a narrow, hourglass waist" : b.waist >= 50 ? "a thick, straight waist" : "";
  const shoulders = ["very narrow shoulders", "narrow shoulders", "", "broad shoulders", "very broad shoulders"][b.shoulders + 2] ?? "";
  const belly = b.belly >= 10000 ? "a hugely swollen belly" : b.belly >= 5000 ? "a big, round belly" : b.belly >= 1500 ? "a rounded belly" : b.belly >= 500 ? "a little curve of belly" : "";
  const bellyImplant = b.belly_implant > 0 ? " (some of it a filled implant)" : "";
  const sag = b.belly_sag >= 20 ? "loose, stretched skin on her belly" : "";
  const pubes = b.pubic_hair === "hairless" ? "no hair at all between her legs" : b.pubic_hair === "waxed" ? "a waxed-bare mound" : b.pubic_hair === "in a strip" ? "her pubic hair trimmed to a strip" : `${b.pubic_hair} pubic hair`;
  const voice = b.voice === 1 ? "a deep voice" : b.voice === 3 ? "a high voice" : "";
  const teeth = b.teeth === "normal" || b.teeth === "removable" ? "" : b.teeth === "fixed" ? "straightened teeth" : b.teeth === "baleen" ? "her teeth replaced with baleen plates" : `${b.teeth} teeth`;
  const milk = b.lactation && b.lactation_weeks >= 8 ? `she's been giving milk for ${b.lactation_weeks} weeks` : "";
  const age = p.physical_age && Math.abs(p.physical_age - p.age) >= 3 ? `, though her body is ${p.physical_age}` : "";
  const shapeBits = [hips, waist, shoulders].filter(Boolean);
  const extra = [belly ? `${belly}${bellyImplant}` : "", sag, voice, teeth, milk].filter(Boolean);
  const head = `${p.age}${age}, ${b.height_cm}cm and ${tall}, ${build}${muscle ? ` and ${muscle}` : ""}, ${p.origin?.race ? `${p.origin.race}, ` : ""}with ${b.skin} skin, ${face}${shape}, ${hair}, and ${b.eye_color} eyes. She has ${breasts}${implant} with ${nip}, ${assWord(b.butt)}${shapeBits.length ? `, ${shapeBits.join(", ")}` : ""}, and ${pubes}${extra.length ? `, and ${extra.length > 1 ? `${extra.slice(0, -1).join(", ")} and ${extra.at(-1)}` : extra[0]}` : ""}.`;
  const kept = (b.appearance_facts ?? "").replace(STORED_HEAD, "").trim();
  return `${head}${kept && kept !== b.appearance_facts?.trim() ? ` ${kept}` : ""}`;
}

/** Tattoos, piercings, brands, scars and the rest of what's been done to her skin, where it is. */
export function marksLine(p: Person): string {
  const marks = (p.body.marks ?? []).filter((m) => m.where !== "senses");
  if (!marks.length) return "";
  const one = (m: Person["body"]["marks"][number]) => `${m.what}${m.where && !m.what.includes(m.where) ? ` (${m.kind}, ${m.where})` : ` (${m.kind})`}`;
  return `ON HER SKIN, for good, and visible whenever that part of her is: ${marks.map(one).join("; ")}. They're part of how she looks, so anyone who sees her bare sees them, and she knows they're there.`;
}

/** What's on her besides her clothes: collar, shoes and any chastity. */
// Old saves also carry an arrival outfit in a free-form note. The wardrobe wins.
export function outfitLine(p: Person): string {
  const note = p.body.appearance_now?.trim();
  const detail = note && !/^(wearing|naked|nude)\b/i.test(note) ? " Appearance note: " + note : "";
  return "Wearing " + p.clothes + "." + detail;
}

export function gearLine(p: Person): string {
  const bits: string[] = [];
  if (p.collar && !/^(none|no collar|nothing)$/i.test(p.collar)) bits.push(`a ${p.collar.replace(/^an? /i, "")} collar around her neck`);
  if (p.shoes && !/^(none|barefoot|nothing)$/i.test(p.shoes)) bits.push(`${p.shoes} on her feet`);
  else bits.push("bare feet");
  const locked = [p.chastity?.vagina ? "her pussy" : "", p.chastity?.anus ? "her ass" : "", p.chastity?.penis ? "her cock" : ""].filter(Boolean);
  if (locked.length) bits.push(`a chastity device locked over ${locked.join(" and ")}, so nothing gets in or out there until it's unlocked`);
  return `ON HER, whatever else she's wearing: ${bits.join(", ")}.`;
}

/** Her mind and temperament, from the numbers, in words. */
export function mindLines(p: Person): string[] {
  const out: string[] = [];
  const t = p.persona.temperament;
  if (t) {
    const ax = (x: number, lo: string, hi: string) => (x >= 0.7 ? hi : x <= 0.3 ? lo : "");
    const bits = [
      ax(t.openness, "set in her ways and wary of anything new", "curious and drawn to anything new or strange"),
      ax(t.conscientiousness, "careless and disorganised", "conscientious, tidy and dutiful"),
      ax(t.extraversion, "quiet and inward, tired out by company", "outgoing and talkative, and she lights up around people"),
      ax(t.agreeableness, "prickly and contrary", "warm and eager to please"),
      ax(t.neuroticism, "steady and hard to rattle", "anxious and quick to upset"),
    ].filter(Boolean);
    if (bits.length) out.push(`HER TEMPERAMENT, which is how she is underneath whatever the house has done to her: she's ${bits.join(", ")}.`);
  }
  const school = band(p.persona.education, [[15, "she barely had any schooling and reads slowly"], [40, "she had some schooling"], [70, "she's decently educated"], [90, "she's well educated"]], "she's highly educated");
  const wit = { impaired: "she's mentally impaired, so she's slow to follow anything complicated", slow: "she's slow on the uptake", average: "she's of ordinary intelligence", sharp: "she's sharp and quick", brilliant: "she's brilliant, quicker than nearly anyone she meets" }[p.persona.intelligence] ?? "";
  out.push(`HER MIND: ${[wit, school].filter(Boolean).join(", and ")}, and that shows in the words she uses and what she notices.`);
  const a = p.persona.attachment;
  if (a) {
    const style = { secure: "she attaches securely and trusts people who earn it", anxious: "she attaches anxiously, hungry for reassurance and frightened of being dropped", avoidant: "she keeps people at arm's length and goes cold when they get close", disorganized: "she wants closeness and is frightened of it at the same time" }[a.style];
    out.push(`HOW SHE ATTACHES: ${style}${a.under_threat ? `, and when she feels threatened ${a.under_threat.replace(/\.$/, "")}` : ""}${a.soothed_by ? `, and what settles her is ${a.soothed_by.replace(/\.$/, "")}` : ""}.`);
  }
  if (p.persona.values?.length) out.push(`WHAT SHE HOLDS TO: ${p.persona.values.join("; ")}.`);
  const want = { women: "she's only ever attracted to women", men: "she's only ever attracted to men", anyone: "she's attracted to men and women alike", "no one": "she isn't sexually attracted to anyone at all, whatever her body does" }[p.persona.attracted_to] ?? "";
  const libido = p.psyche.libido;
  const drive = typeof libido === "number" ? band(libido, [[15, "she hardly ever wants sex"], [40, "her sex drive is low"], [65, "her sex drive is ordinary"], [85, "her sex drive is high"]], "she wants sex nearly all the time") : "";
  out.push(`DESIRE: ${[want, drive].filter(Boolean).join(", and ")}${p.persona.taste ? `, and the kind of person who catches her eye is ${p.persona.taste.replace(/\.$/, "")}` : ""}.`);
  const ph = p.persona.preferred_hole;
  if (ph?.hole) out.push(`If it were up to her she'd be taken in her ${ph.hole}${ph.known ? "" : ", though the owner hasn't worked that out yet, so it shows in how she reacts rather than in anything she says"}.`);
  const g = p.persona.gregariousness;
  if (g >= 0.75) out.push("She's sociable, the one in the house who talks to everybody, carries news and starts conversations.");
  else if (g <= 0.25) out.push("She keeps to herself in the house, and talks to the others only when she has to.");
  if (p.bond.hope <= 20) out.push("She has very little hope left that her life will ever get better than this.");
  else if (p.bond.hope >= 80) out.push("She's still full of hope that things will get better for her, and it shows.");
  return out;
}

/** Her health, drugs and recovery, said plainly whenever any of it is out of the ordinary. */
export function healthLine(p: Person): string {
  const h = p.health, bits: string[] = [];
  if (h.health <= -50) bits.push("she's seriously ill and it shows in everything she does");
  else if (h.health <= -20) bits.push("she's unwell, pale and short of energy");
  else if (h.health >= 60 && !h.illness && !h.recovery_weeks && !h.injuries?.some(i => i.healed_week == null)) bits.push("she's in glowing good health");
  if (h.illness >= 1) bits.push(["", "she has a cold", "she's sick with a fever", "she's properly ill", "she's very ill", "she's gravely ill"][h.illness]);
  const hurt = (h.injuries ?? []).filter((i) => i.healed_week == null).map((i) => i.what);
  if (hurt.length) bits.push(`she's hurt: ${hurt.join("; ")}`);
  if (h.recovery_weeks > 0) bits.push(`she's recovering from surgery for another ${h.recovery_weeks} week${h.recovery_weeks > 1 ? "s" : ""} and is sore and careful with herself`);
  if (h.drugs?.length) bits.push(`she's being given ${h.drugs.join(", ")}`);
  if (h.curatives) bits.push(h.curatives >= 2 ? "she's on strong curatives" : "she's on curatives");
  if (h.aphrodisiacs) bits.push(["", "she's on a low dose of aphrodisiacs, so she's a little warmer than she'd otherwise be", "she's on aphrodisiacs, so she's turned on most of the time", "she's on heavy aphrodisiacs, so she's desperate with arousal nearly all the time"][h.aphrodisiacs]);
  if (h.addiction >= 60) bits.push("she's badly addicted, and she shakes and sweats when she goes without");
  else if (h.addiction >= 25) bits.push("she's become dependent on what she's been given");
  if (h.diet !== "healthy") bits.push(`she's on a ${h.diet} diet`);
  return bits.length ? `HER HEALTH, as it is this week: ${bits.join(", and ")}.` : "";
}

/** What her womb can and can't do, and what it has done. */
export function fertilityLine(p: Person): string {
  const w = p.womb, bits: string[] = [];
  if (!w || w.uterus === "none" || p.body.vagina === null && w.uterus !== "anal") return "";
  if (w.sterile) bits.push("she's sterile and can't get pregnant");
  else if (w.contraceptives) bits.push("she's on contraceptives, so she can't get pregnant while she's on them");
  else bits.push(w.fertility >= 70 ? "she's very fertile and could easily be bred" : w.fertility >= 35 ? "she's fertile" : "she's not very fertile");
  if (w.uterus === "anal") bits.push("her womb was implanted to open into her rectum, so she can be bred through her ass");
  if (w.births) bits.push(`she's given birth ${w.births === 1 ? "once" : `${w.births} times`}`);
  if (w.miscarriages) bits.push(`she's lost ${w.miscarriages === 1 ? "a pregnancy" : `${w.miscarriages} pregnancies`}`);
  if (w.abortions) bits.push(`she's had ${w.abortions === 1 ? "an abortion" : `${w.abortions} abortions`}`);
  return `HER WOMB: ${bits.join(", and ")}.`;
}

/** Fame, prestige and the fighting skill her sex skills don't cover. */
export function standingLine(p: Person): string {
  const bits: string[] = [];
  if (p.fame?.prestige) bits.push(`${["", "she's somewhat known in the arcology", "she's well known in the arcology", "she's famous across the Free Cities"][p.fame.prestige]}${p.fame.why ? ` for ${p.fame.why.replace(/^for /, "").replace(/\.$/, "")}` : ""}`);
  if ((p.fame?.porn_fame ?? 0) >= 10) bits.push(`${p.fame.porn_fame >= 60 ? "her porn is famous" : "people have seen her porn"}${p.fame.porn_focus ? `, mostly for ${p.fame.porn_focus}` : ""}`);
  const c = p.skills.combat ?? 0;
  if (c >= 15) bits.push(c >= 70 ? "she's a trained and dangerous fighter" : c >= 40 ? "she knows how to fight" : "she can handle herself a little in a fight");
  return bits.length ? `ALSO TRUE OF HER: ${bits.join(", and ")}.` : "";
}
