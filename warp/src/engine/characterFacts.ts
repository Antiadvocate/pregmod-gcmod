import { pursuitBrief } from "./pursuits";
import { tongueOf } from "./origins";
import type { Person, SaveState } from "./types";
import { contactWeeks, hasSharedScene } from "./acquaintance";
import { mobility, describeFeet, describeGenitals } from "./genitals";
import { marksLine } from "./marks";
import { describeTraits } from "./fleshcraft";
import { latitudeOf } from "./voice";

// Physical limits and active relationships apply on every turn. Bring the more
// expensive records into focus only when the subject is relevant. These tokens
// select data before generation. They never edit dialogue or prescribe a reply.
type Part = string | false | undefined | null | number;
const join = (parts: Part[]) => parts.filter(Boolean).join(", ");
const words = (value: string) => value.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const named = (p: Person) => [p.name, p.surname].filter(Boolean).join(" ");
const label = (value: string) => value.replaceAll("_", " ");
const skill = (n: number) => n >= 70 ? "expert" : n >= 40 ? "experienced" : n >= 15 ? "basic" : "untrained";

export function characterFacts(s: SaveState, p: Person, query = ""): string {
  const b = p.body, h = p.health, w = p.womb, e = p.economics, r = p.romance;
  const week = s.arcology.week, adult = p.age >= 18;
  const owned = p.status === "owned" || p.status === "indentured";
  const established = contactWeeks(s,p).length > 0 || hasSharedScene(s,p);
  const terms = new Set(words(query));
  const about = (keys: string) => words(keys).some(x => terms.has(x));
  const lines: string[] = [];
  const add = (topic: string, ...parts: Part[]) => {
    const detail = join(parts);
    if (detail) lines.push(topic + " — " + detail);
  };

  // A generated origin story and prior years in service do not establish
  // familiarity with this player. Never seed the first conversation with rituals.
  const o = p.origin;
  add("Background", !p.persona.speech?.second?.language && tongueOf(p) && "first language " + tongueOf(p), o.acquired_how === "conjured"
    ? "conjured in week " + o.acquired_week + ". No prior stay here is implied"
    : join([o.background !== p.persona.background && o.background, o.how, o.acquired_how]),
    o.acquired_how !== "conjured" && (o.slave_years === -1 ? "born into service" : o.slave_years && o.slave_years > 0 && o.slave_years + " years in service before this household"),
    p.status === "indentured" && p.indenture_weeks != null && p.indenture_weeks + " contract weeks left",
    p.slave_name && p.slave_name !== p.name && "also called " + p.slave_name);
  if (p.status === "free" && p.free_life) {
    const life = p.free_life;
    add("Independent life", life.district, life.fortune > 30 ? "prospering" : life.fortune < -30 ? "struggling" : "getting by",
      life.stance + " toward player", p.exit_week != null && "freed week " + p.exit_week, p.exit_note);
  }

  if (adult && p.physical_age !== p.age) add("Physical age", p.physical_age + " years");
  if (adult && about("body anatomy genitals surgery implants")) add("Physical details",
    b.butt_implant && "buttock implant " + b.butt_implant, b.prostate && "prostate grade " + b.prostate,
    b.vagina != null && (b.hymen ? "intact hymen" : "no intact hymen"));
  if (adult && b.lactation && b.lactation_weeks > 0) add("Lactation", b.lactation_weeks + " weeks");
  const parents = p.parents;
  const relative = (id?: string) => id && id !== p.id && s.people[id] ? named(s.people[id]) : "";
  if (parents) add("Parents", relative(parents.mother) && "mother " + relative(parents.mother),
    parents.owner ? "father is the player" : relative(parents.father) && "father " + relative(parents.father));
  const ties = s.edges.filter(edge => edge.from === p.id && relative(edge.to)).map(edge => {
    const name = relative(edge.to);
    const mention = about(name);
    const detail = join([edge.roles.join(", "), edge.warmth > 40 ? "fond" : edge.warmth < -40 && "hostile",
      edge.trust > 40 ? "trusts" : edge.trust < -40 && "distrusts",
      edge.power > 40 ? "has authority over them" : edge.power < -40 && "answers to them",
      edge.weeks_known > 0 && mention && "known for " + edge.weeks_known + " weeks", edge.note]);
    return { text: detail && name + " (" + detail + ")", priority: (mention ? 1000 : 0) + edge.roles.length * 100 + Math.abs(edge.warmth) + Math.abs(edge.trust) };
  }).filter(x => x.text).sort((a,b) => b.priority - a.priority);
  add("Connections, presence unknown", ...ties.slice(0, 3).map(x => x.text));
  const manners = (p.manner ?? []).filter(x => x.week <= week && (x.id ? relative(x.id) :
    Object.values(s.people).some(person => person.name === x.toward || named(person) === x.toward) ||
    Object.values(s.faces ?? {}).some(face => face.name === x.toward)));
  add("How she treats others", ...manners.slice(-3).map(x => (relative(x.id) || x.toward) + " — " + x.how));
  if (established) {
    add("Established habits", ...(p.ways ?? []).filter(x => x.week <= week && x.week >= o.acquired_week).slice(-2).map(x => x.text));
    if (r && (owned || r.standing !== "property")) add("With player", r.since_week > 0 && r.since_week <= week && "current standing since week " + r.since_week, ...(r.rites ?? []).slice(-3), r.exclusive && "exclusive", r.vow, r.dominion > 40 ? "she usually decides" : r.dominion < -40 && "player usually decides",
      (r.granted || r.refused) && "past requests granted " + r.granted + ", refused " + r.refused);
  }
  if (s.player.owned_by === p.id) add("Her rules for player", ...(p.agreements ?? []).filter(x => x.by === "her" && x.week <= week).map(x => x.rule));
  if (p.latitude || !owned || (r && r.standing !== "property")) add("Latitude", {
    free: "can speak freely", latitude: "may speak her mind within limits", slave: "expected to defer",
  }[latitudeOf(p)]);
  const mind = p.psyche;
  add("Coping", mind.discharge_lift > 0 && "temporary relief from tension", mind.braced_run > 1 && "sustained guardedness", mind.open_run > 1 && "sustained openness", mind.state !== "intact" && mind.break_mode,
    mind.capacity < -2 ? "normally on edge" : mind.capacity > 2 && "normally at ease",
    mind.relaxation < -2 && (mind.recovery < .12 ? "slow to settle" : mind.recovery > .28 && "settles quickly"),
    mind.consecutive_clenched > 1 && "sustained strain",
    mind.settled_run > 1 && "in a settled stretch",
    mind.relaxation - mind.prev_relaxation > 3 ? "tension has eased" :
      mind.relaxation - mind.prev_relaxation < -3 && "suddenly tense");
  if (established) add("Recent treatment",
    p.bond.weeks_since_cruelty > 2 && p.bond.weeks_since_cruelty <= week - o.acquired_week && "no recorded cruelty for " + p.bond.weeks_since_cruelty + " weeks",
    p.bond.weeks_since_kindness > 2 && p.bond.weeks_since_kindness <= week - o.acquired_week &&
      "no recorded kindness for " + p.bond.weeks_since_kindness + " weeks",
    (p.bond.indulged ?? 0) > 65 && "accustomed to getting her way",
    p.bond.resentment > 55 && "still holds a grudge", p.bond.hope < 20 && "sees little prospect of change");
  if (owned && p.rules_exempt) add("Assignment", "exempt from automated assignment rules");
  if (owned && p.rules) add("Personal rules take precedence",
    p.rules.relationships && "household relationships " + label(p.rules.relationships),
    p.rules.between && "reports " + label(p.rules.between),
    p.rules.consent === "required" && "consent required",
    p.rules.speech === "free" && "speech unrestricted by house rules",
    p.rules.mobility === "free" && "may move around the house");
  if (owned && p.misbehaved && p.misbehaved.week === week) add("This week", p.misbehaved.what);

  const work = about("job jobs work business skills training manage manager money pay wage wages earned earn income customers clients cost price ledger");
  const roles = Object.values(s.arcology.facilities).filter(f => f.manager === p.id).map(f => f.name);
  const management = Object.entries(p.skills.management ?? {}).filter(([,v]) => v > 0)
    .sort((a,b) => b[1] - a[1]).slice(0,work ? 6 : 2).map(([role,n]) => skill(n) + " at " + label(role) + " management");
  add("Experience", roles.length && "manages " + roles.join(", "), ...management,
    p.governs && "holds a government post", p.pulled_from && "temporarily reassigned from " + p.pulled_from.assignment,
    (p.skills.combat >= 15 || about("combat fight defend fighting spar")) && skill(p.skills.combat) + " in combat");
  if (work && owned) add("Household ledger, separate from her money",
    "last week income " + e.income_last_week + ", upkeep " + e.upkeep_last_week + ", customers " + e.customers_last_week,
    "lifetime income " + e.income_lifetime + ", upkeep " + e.upkeep_lifetime, e.price_paid && "purchase price " + e.price_paid);
  add("Reputation", p.fame.prestige && ["", "locally known", "well known", "famous"][p.fame.prestige],
    p.fame.prestige && p.fame.why, p.idol && p.idol.weeks && p.idol.image + " stage persona, " + p.idol.fans + " fans",
    adult && p.fame.porn_fame >= 10 && "known for " + (p.fame.porn_focus || "adult film work"));

  const look = p.look;
  const marks = (b.marks ?? []).filter(m => m.where !== "senses").sort((a,b) => Number(about(b.where)) - Number(about(a.where)));
  add("Visible when in view", p.legwear, look?.glasses && "glasses", look?.lips && look.lips + " lips",
    look?.ears && look.ears + " ears", look?.tail && look.tail + " tail",
    ...(b.features ?? []).map(f => join([label(f.id), f.detail, f.where])),
    ...marks.slice(0,4).map(m => m.kind + " " + m.what + " on " + m.where + (m.week > 0 ? " (week " + m.week + ")" : "")), marksLine(s,p.stains?.slice(-3)));
  add("Physical limits", mobility(p).note, describeTraits(p),
    h.attrition > 35 && "lasting wear even after rest",
    ...Object.entries(h.sore ?? {}).filter(([,until]) => until >= week).map(([spot]) => "sore " + spot),
    ...(h.injuries ?? []).filter(i => i.healed_week == null && i.severity !== "minor").map(i => i.severity + " " + i.what));
  if (adult && about("body belly abdomen stomach")) add("Abdomen", b.belly && "belly size " + b.belly, b.belly_implant && "implant " + b.belly_implant);
  if (about("weight weigh tall size measurements hair height")) add("Measurements", b.weight_kg + " kg", b.hair_length + " cm hair");
  if (adult && b.feet && about("feet foot soles sole toes toenails arch arches toe pedicure heels shoes shoe socks footwear")) add("Feet", describeFeet({ ...p, body: { ...b, feet: { ...b.feet } } }));
  if (adult && about("anatomy genitals penis cock dick vagina clit balls")) add("Anatomy", describeGenitals(p));
  if (adult && (w.fetuses.length || about("pregnant pregnancy birth children babies baby fertility fertile contraception contraceptives period cycle womb miscarriage"))) {
    const uterus = w.uterus ?? (b.vagina === null ? "none" : "natal");
    add("Reproductive history", uterus === "none" && "no uterus", w.sterile && "sterile",
      w.contraceptives && "on contraception", w.fertile_known && !w.sterile && uterus !== "none" && "fertility " + w.fertility + "/100",
      uterus !== "none" && about("cycle period") && "cycle day " + w.cycle_day,
      w.births && w.births + " births", w.miscarriages && w.miscarriages + " miscarriages", w.abortions && w.abortions + " abortions",
      w.fetuses.some(f => f.by_owner) && "player is a recorded parent",
      w.fetuses.length && w.weeks + " weeks pregnant", w.fetuses.length && "carrying " + w.fetuses.length, b.lactation && "lactating");
  }
  const aim = pursuitBrief(s,p);
  if (aim) lines.push(aim);
  return lines.join("\n");
}
