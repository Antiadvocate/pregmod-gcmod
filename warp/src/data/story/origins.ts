/**
 * WHO YOU WERE BEFORE THE BUILDING.
 *
 * Six ways to have come by an arcology. Each sets up the opening position — money, skills, who is
 * already in the house — and each brings its own arc: people from your past with a claim on your
 * future. Writing rules: second person, present tense, things you can see and hear, people who
 * talk like people. No summarising what a scene means.
 */
import type { SaveState, Person } from "../../engine/types";
import type { ArcDef, Ctx } from "../../engine/story";
import { mostResentful, closest, mostValuable, ownedAdults } from "../../engine/story";
import { valuePerson } from "../../engine/economy";
import { read } from "../../engine/obedience";
import { resolveAct } from "../../engine/intimacy";
import type { Rng } from "../../engine/rng";
import { generatePerson } from "../../engine/generate";
import { newMemory } from "../../engine/memory";

export interface Origin {
  id: string;
  name: string;
  /** One line on the card. */
  pitch: string;
  /** What you start with, said plainly. */
  start: string;
  setup: (s: SaveState, r: Rng) => void;
}

const money = (n: number) => `¤${Math.round(n).toLocaleString()}`;
const cash = (n: number) => (c: Ctx) => (c.s.arcology.cash >= n ? null : `needs ${money(n)}`);
const skill = (id: string, n: number) => (c: Ctx) => (c.skill(id) >= n ? null : `needs ${id} ${n}`);

export const ORIGINS: Origin[] = [
  {
    id: "heir",
    name: "The Heir",
    pitch: "Your father built it. He died owing more than it's worth.",
    start: "Average money, a big debt to a man who knew your father, and his head girl, who knew him better than you did.",
    setup: (s) => {
      s.arcology.cash = 55000;
      s.arcology.rep = 900;
      s.player.skills = { trading: 30, hacking: 15, slaving: 20, engineering: 20, medicine: 10, charisma: 30, seduction: 20, intimidation: 20, insight: 20 };
    },
  },
  {
    id: "raider",
    name: "The Raider",
    pitch: "You took it with sixty leased combat machines and a cargo ship, and the last owner got away on a yacht before you ever reached the penthouse.",
    start: "Little money, a leased company of combat machines whose broker expects to be paid, strong security, and the old owner's household, who hate you.",
    setup: (s) => {
      s.arcology.cash = 32000;
      s.arcology.rep = 300;
      s.arcology.security = 72;
      s.arcology.mercenaries = { hired: true, strength: 40, loyalty: 55, upkeep: 2200 };
      s.player.skills = { trading: 15, hacking: 20, slaving: 30, engineering: 15, medicine: 20, charisma: 15, seduction: 15, intimidation: 45, insight: 20 };
      for (const p of ownedAdults(s)) { p.bond.resentment = Math.max(p.bond.resentment, 45); p.bond.fear = Math.max(p.bond.fear, 35); p.origin.acquired_how = "came with the building when you took it"; }
    },
  },
  {
    id: "climber",
    name: "The Climber",
    pitch: "Nine years ago you were on a block in a market like the one downstairs.",
    start: "Modest money and a household that trusts you faster, because you've been where they are, though someone from those years still has your papers.",
    setup: (s) => {
      s.arcology.cash = 45000;
      s.arcology.rep = 150;
      s.player.skills = { trading: 30, hacking: 20, slaving: 45, engineering: 10, medicine: 15, charisma: 20, seduction: 35, intimidation: 15, insight: 40 };
      for (const p of ownedAdults(s)) { p.bond.hope += 15; p.bond.bond += 10; }
    },
  },
  {
    id: "broker",
    name: "The Broker",
    pitch: "Twelve years moving women through the Gulf, and then you bought a building so you could stop moving.",
    start: "Good trading skill, more women than money, and a rival who wants your contacts.",
    setup: (s) => {
      s.arcology.cash = 40000;
      s.arcology.rep = 500;
      s.player.skills = { trading: 55, hacking: 10, slaving: 40, engineering: 10, medicine: 10, charisma: 35, seduction: 20, intimidation: 25, insight: 30 };
      // Stock you didn't sell before you stopped: two more, cheaper, wearier.
      for (let i = 0; i < 2; i++) {
        const p = generatePerson({ seed: `broker-stock:${s.id}:${i}`, week: 1, quality: -0.3, central: true });
        p.origin.acquired_how = "stock left over from your trading days";
        s.people[p.id] = p;
        s.memory[p.id] = newMemory();
      }
    },
  },
  {
    id: "investor",
    name: "The Investor",
    pitch: "A fund bought it for the land. You're the one they sent to make it pay.",
    start: "Lots of money that isn't yours, low standing, and a board that reviews you every quarter.",
    setup: (s) => {
      s.arcology.cash = 150000;
      s.arcology.rep = 100;
      s.player.skills = { trading: 40, hacking: 30, slaving: 10, engineering: 25, medicine: 5, charisma: 30, seduction: 15, intimidation: 20, insight: 25 };
    },
  },
  {
    id: "prodigal",
    name: "The Prodigal",
    pitch: "Your family owns half the coast. They gave you this to keep you out of the way.",
    start: "Plenty of money and name, not much skill, and a sibling who wants what's yours.",
    setup: (s) => {
      s.arcology.cash = 95000;
      s.arcology.rep = 1600;
      s.arcology.public_standing = 2;
      s.player.skills = { trading: 20, hacking: 10, slaving: 15, engineering: 15, medicine: 10, charisma: 40, seduction: 30, intimidation: 10, insight: 15 };
    },
  },
];

export const ORIGIN_BY_ID: Record<string, Origin> = Object.fromEntries(ORIGINS.map((o) => [o.id, o]));

/* ════════════════════════════════════════════════════════════════════════════════════════════
 * THE HEIR — your father's house
 * ════════════════════════════════════════════════════════════════════════════════════════════ */

function heirDebt(c: Ctx): number {
  return Number(c.flag("heir_debt") ?? 90000);
}

const heir: ArcDef = {
  id: "heir", title: "Your Father's House", kind: "origin", origin: "heir",
  cast: ["creditor"],
  subject: (s) => {
    // His head girl: the oldest woman in the house, made devoted to him and wary of you.
    const p = ownedAdults(s).sort((a, b) => b.age - a.age)[0];
    if (p) { p.age = Math.max(p.age, 31); p.bond.bond = 20; p.bond.hope = 30; p.skills.management = { ...p.skills.management, general: 45 }; p.origin.acquired_how = "was your father's head girl for nine years"; }
    return p;
  },
  start: "will",
  beats: {
    will: {
      title: "The reading of the will",
      text: (c) => `The lawyer reads the will in your father's office with the blinds half down, and it takes all of eleven minutes, at the end of which you have the arcology, the household and a very thick folder of debts.

${c.full("creditor")} stands by the window the whole time, because most of that folder is ${c.his("creditor")} paper, and when the lawyer has gone ${c.he("creditor")} stays put, as though it's already half ${c.his("creditor")} office.

"Your father and I had an understanding," ${c.he("creditor")} says, quite pleasantly. "Ninety thousand, and I'm a patient ${c.he("creditor") === "he" ? "man" : "woman"}, or else you sign the building over by the end of the half-year and we part friends, whichever suits you better."

${c.sn}, who was your father's head girl for nine years, is pouring the drinks, and she's listening to every word.`,
      options: [
        { id: "pay", label: "\"You'll get your money.\"", note: "a debt of ¤90,000, and your word on it",
          run: (c) => { c.set("heir_debt", 90000); c.set("heir_word", true); c.like("creditor", 5);
            return { text: `${c.n("creditor")} smiles at that, not unkindly, the way you'd smile at a child announcing it's going to sail round the world. "We'll see about that, won't we, so come by in two months and we'll find out how you're getting on."`, next: "headgirl", after: 1 }; } },
        { id: "understanding", label: "Ask what the understanding actually was",
          run: (c) => { c.set("heir_debt", 90000); c.set("heir_asked", true); c.like("creditor", -5);
            return { text: `${c.n("creditor")} looks at you for a long moment before answering. "Your father borrowed money, and I lent it to him, and that's the whole of the understanding." ${c.He("creditor")} finishes ${c.his("creditor")} drink as though that settles it, but across the room ${c.sn} looks uncomfortable, and it's quite plain from her face that she knows something more.`, next: "headgirl", after: 1 }; } },
        { id: "share", label: "Offer a share of the building instead of cash", note: "halves the debt, but costs you ownership", need: skill("trading", 25),
          run: (c) => { c.set("heir_debt", 45000); c.set("heir_partner", true); c.s.arcology.ownership = Math.max(5, c.s.arcology.ownership - 8); c.like("creditor", 15); c.out.push("−8% ownership");
            return { text: `${c.n("creditor")} actually laughs, which you hadn't expected. "He'd never have offered me that, your father, not in a hundred years, but all right, eight points of the building and I'll cut the paper in half." You shake on it there and then, before either of you can think better of it.`, next: "headgirl", after: 1 }; } },
        { id: "out", label: (c) => `Have her show ${c.him("creditor")} out`, note: "the debt stands, and so does the insult",
          run: (c) => { c.set("heir_debt", 110000); c.set("heir_defiant", true); c.like("creditor", -20); c.treat(c.subj, "recognition", 4, "trusted to throw out the creditor");
            return { text: `You tell ${c.sn} to see ${c.n("creditor")} to the lift, and she does it with an exaggerated politeness that isn't really politeness at all. ${c.n("creditor")} stops in the doorway on the way out and turns round. "Interest compounds," ${c.he("creditor")} says, "and your father always knew that," and by the time the lift doors close the debt is a hundred and ten thousand.`, next: "headgirl", after: 1 }; } },
      ],
    },
    headgirl: {
      title: "His girl",
      text: (c) => `It's past midnight when ${c.sn} knocks on the office door, and she waits to be told to come in, the way she must have waited for him.

She's in the grey robe she used to wear for your father, and she stands beside his chair rather than sitting in it, with one hand resting on the back of it.

"He used to let me sit here while he worked," she says. "I'd read, and he'd swear at the numbers, and that was most of our evenings, and now I don't know what I'm supposed to do."`,
      options: [
        { id: "sit", label: "\"Sit.\"",
          run: (c) => { c.treat(c.subj, "kindness", 6, "you let her sit in his chair"); c.set("heir_hg", "kept");
            const trusts = c.subj ? read(c.subj).trust > -20 : false;
            if (trusts) c.set("heir_ledger", true);
            return { text: trusts
              ? `She sits, and for a while she doesn't say anything at all. Then, without looking up, she says, "He kept a second ledger, in the bottom drawer, taped underneath where you wouldn't think to look, because he didn't want ${c.n("creditor")} to know about it." After that she goes back to her book as though she hadn't said anything.`
              : `She sits, and she doesn't say anything else, and she doesn't read either, only looks at the desk. At some point she falls asleep in the chair, curled up the way she must have done a hundred times before, and you leave her there.`,
              next: c.flag("heir_ledger") ? "ledger" : "payday", after: c.flag("heir_ledger") ? 1 : 6 }; } },
        { id: "tell", label: "Ask her what he was like",
          run: (c) => { c.treat(c.subj, "recognition", 4, "you asked about him"); c.set("heir_ledger", true); c.set("heir_hg", "kept");
            return { text: `She tells you, and once she starts it comes out easily enough. He was vain about his hands and hopeless with money and he cried at films, and he owed ${c.n("creditor")} because ${c.n("creditor")} had bought something for him that he couldn't be seen buying himself. "It's written down," she says, "because he wrote everything down, and there's a ledger in the desk that isn't the ledger."`, next: "ledger", after: 1 }; } },
        { id: "mine", label: "\"You're mine now. I'll show you what that means.\"", note: "you take her, here, in his chair",
          run: (c) => { if (c.subj) resolveAct(c.s, c.subj, "vaginal"); c.treat(c.subj, "cruelty", 6, "taken in his chair the week he died"); c.set("heir_hg", "taken");
            return { text: `You bend her over his desk, pull up her robe and fuck her, and she doesn't fight you, but she stares at his photograph on the shelf the whole time. When you're done she straightens her robe and asks if there's anything else, and then she leaves, and she never comes to the office on her own again.`, next: "payday", after: 6 }; } },
        { id: "sell", label: "Sell her. You don't want his ghosts in the house.",
          run: (c) => { if (c.subj) c.remove(c.subj, "sold", "sold the week her owner died", Math.round(valuePerson(c.s, c.subj) * 0.9)); c.set("heir_hg", "sold"); c.hope(-6);
            return { text: `A broker takes her on Thursday, and she packs one bag and doesn't ask where she's going. The rest of the household watches her go, and they're all a little more afraid of you now than they were on Wednesday.`, next: "payday", after: 6 }; } },
      ],
    },
    ledger: {
      title: "The second ledger",
      text: (c) => `It's where she said it would be, taped to the underside of the bottom drawer, a cheap notebook with a split spine.

It's your father's handwriting, small and slanted, and it's dates and amounts with one name coming up over and over, ${c.full("creditor")}. They aren't loans at all, though; they're payments going the other way, and next to each one is a set of initials and a port.

So ${c.n("creditor")} was never lending your father money. ${c.He("creditor")} was selling him women that weren't ${c.his("creditor")} to sell, and the debt is what your father still owed for the last shipment, and there are enough dates in here to interest the Owners' Association a great deal, and ${c.n("creditor")}'s other clients rather more.`,
      options: [
        { id: "leverage", label: `Show ${"it"} to the creditor and renegotiate`, note: "the debt shrinks, but the creditor won't forget",
          run: (c) => { c.set("heir_debt", Math.round(heirDebt(c) * 0.35)); c.set("heir_leverage", true); c.like("creditor", -35);
            return { text: `You photograph one page and send it to ${c.n("creditor")} with no message at all. ${c.He("creditor")} calls within the hour, and by the end of the call your father's debt is ${money(heirDebt(c))}, and ${c.n("creditor")}'s voice has gone very quiet and very polite.`, next: "payday", after: 5 }; } },
        { id: "sell", label: "Sell the ledger to one of the creditor's rivals", note: "money now, and trouble later",
          run: (c) => { c.cash(35000); c.set("heir_sold_ledger", true); c.like("creditor", -60);
            return { text: `A woman from the Kestrel exchange pays thirty-five thousand for it and doesn't ask how you came by it. Within a fortnight two of ${c.n("creditor")}'s ports are closed to ${c.him("creditor")}, and ${c.he("creditor")} knows exactly where that came from, and so does everyone else who matters.`, next: "payday", after: 5 }; } },
        { id: "burn", label: "Burn it. It's his sin, not yours.",
          run: (c) => { c.set("heir_burned", true); c.treat(c.subj, "kindness", 3, "you kept his secret");
            return { text: `It takes a while to catch, the cheap paper curling and smoking before it finally goes. ${c.sn} watches from the doorway, and it's clear she's grateful, though she doesn't say so.`, next: "payday", after: 5 }; } },
      ],
    },
    payday: {
      title: (c) => `${c.n("creditor")} comes to collect`,
      text: (c) => {
        const d = heirDebt(c);
        const tone = c.npc("creditor").disposition < -30
          ? `${c.He("creditor")} brings two men this time, and they stay by the lift and look at your household like they're pricing it.`
          : `${c.He("creditor")} comes alone, and admires the view, and asks after your health as though the two of you were old friends.`;
        return `${c.n("creditor")} arrives on a Tuesday without calling ahead, because people who are owed money don't need to. ${tone}

"${money(d)}," ${c.he("creditor")} says, sitting down in your father's chair, which you notice and which you're meant to notice. "That's where we are, and I'd quite like to leave here today with some of it."`;
      },
      options: [
        { id: "all", label: (c) => `Pay it all — ${money(heirDebt(c))}`, need: (c) => cash(heirDebt(c))(c),
          run: (c) => { c.cash(-heirDebt(c)); c.set("heir_debt", 0); c.like("creditor", 20); c.rep(200);
            return { text: `${c.n("creditor")} counts it twice, slowly, the way people do who've been short-changed before, and then shakes your hand. "He'd have been surprised," ${c.he("creditor")} says, "and I'll make sure people hear about it."`, next: "end_paid", after: 0 }; } },
        { id: "half", label: (c) => `Pay half — ${money(heirDebt(c) / 2)}`, need: (c) => cash(heirDebt(c) / 2)(c),
          run: (c) => { const h = Math.round(heirDebt(c) / 2); c.cash(-h); c.set("heir_debt", h); c.like("creditor", 5);
            return { text: `"Half," ${c.he("creditor")} says, and considers it for a moment, "well, half is a start, I suppose, and I've waited longer for less." ${c.He("creditor")} stands and buttons ${c.his("creditor")} jacket without any hurry, and on the way to the lift says, "I'll be back for the other half before the season turns, so don't go spending it."`, next: "reckoning", after: 8 }; } },
        { id: "girl", label: "Settle part of it with one of your women", note: "he takes her with him today",
          pick: { label: "Who goes with the creditor", filter: (p) => p.age >= 18 },
          run: (c, p) => { if (!p) return { text: "" }; const v = Math.round(valuePerson(c.s, p) * 1.1); c.set("heir_debt", Math.max(0, heirDebt(c) - v)); c.remove(p, "sold", `given to ${c.full("creditor")} against your father's debt`); c.like("creditor", 10); c.hope(-5);
            return { text: `${c.n("creditor")} looks ${p.name} over the way you'd look over a used car, walking round her once, and then nods and says, "${money(v)} off." ${p.name} looks back at you just once on the way to the lift, and then the doors close, and the debt is ${money(heirDebt(c))} now.`, next: heirDebt(c) > 0 ? "reckoning" : "end_paid", after: heirDebt(c) > 0 ? 8 : 0 }; } },
        { id: "time", label: "Ask for more time", need: (c) => (c.flag("heir_leverage") || c.skill("trading") >= 40 ? null : "needs trading 40, or leverage"),
          run: (c) => { c.like("creditor", -5);
            return { text: c.flag("heir_leverage") ? `${c.He("creditor")} knows perfectly well what you have in that desk drawer, and it shows on ${c.his("creditor")} face. "Take the time, then," ${c.he("creditor")} says, through gritted teeth, and doesn't stay for a second drink.` : `You talk for a good long while and make your case as well as you can. ${c.He("creditor")} listens, and at the end of it ${c.he("creditor")} gives you two months, and you both know perfectly well it's because ${c.he("creditor")} thinks you'll be worth more by then.`, next: "reckoning", after: 8 }; } },
        { id: "no", label: "\"You'll get nothing today.\"",
          run: (c) => { c.like("creditor", -30); c.set("heir_war", true);
            return { text: `${c.n("creditor")} gets up slowly, without any sign of being angry about it. "Your father said that to me once," ${c.he("creditor")} says, "and he paid double in the end." The lift doors close on ${c.him("creditor")}, and that same night somebody sets fire to a waste chute on the industrial level, which you don't suppose is a coincidence.`, next: "reckoning", after: 6 }; } },
      ],
    },
    reckoning: {
      title: "The reckoning",
      text: (c) => {
        if (c.flag("heir_war") || c.npc("creditor").disposition < -40) {
          return `There are three weeks of small disasters, one after another, in which a freight contract is cancelled and a shipment of curatives never arrives and one of your women is followed home from the concourse by a man who doesn't even bother to hide. It's ${c.n("creditor")}, of course, and everyone in the building knows it.

Then ${c.he("creditor")} sends a note, handwritten on good paper, and all it says is *${money(Math.max(heirDebt(c), 1))}, or the building, by Friday.*`;
        }
        return `${c.n("creditor")} is back, as promised, for the rest of it, which comes to ${money(heirDebt(c))}. ${c.He("creditor")}'s brought along a bottle of expensive wine from the year your father was born, which is either a kindness or a threat, and quite possibly both.`;
      },
      options: [
        { id: "pay", label: (c) => `Pay the rest — ${money(heirDebt(c))}`, need: (c) => cash(heirDebt(c))(c),
          run: (c) => { c.cash(-heirDebt(c)); c.set("heir_debt", 0); c.like("creditor", 25);
            return { text: `The last of it goes across the desk, and ${c.n("creditor")} opens the bottle and pours two glasses and drinks to your father, and then, after a moment's thought, to you.`, next: "end_paid", after: 0 }; } },
        { id: "ruin", label: "Take the ledger to the Association", show: (c) => !!c.flag("heir_leverage") || !!c.flag("heir_ledger") && !c.flag("heir_burned") && !c.flag("heir_sold_ledger"),
          run: (c) => { c.set("heir_debt", 0); c.npc("creditor").status = "gone"; c.rep(400); c.standing(1);
            if (c.he("creditor") === "she") {
              const p = c.addSlave({ seed: "creditor", name: c.full("creditor"), age: 44, quality: 0.3, how: "the Association seized her and sold her to cover her debts, and you bought the paper", hostile: true });
              c.npc("creditor").status = "owned"; c.npc("creditor").person = p.id;
              return { text: `The Association moves a good deal faster than you'd expected, and ${c.n("creditor")}'s accounts are frozen by Wednesday, and by the end of the month she's standing on a block in the Grand Exchange to cover what she owes. You buy her cheap, which she's furious about, though not half as furious as she is about who it was that bought her.`, end: "the creditor was ruined, and ended up yours" };
            }
            return { text: `The Association moves a good deal faster than you'd expected, and ${c.n("creditor")}'s accounts are frozen by Wednesday and he's gone by the weekend, on a yacht going south, people say. Your father's debt goes with him, and nobody at the Association seems much inclined to chase it.`, end: "the creditor was ruined and fled" }; } },
        { id: "kill", label: "Have it dealt with. Permanently.", need: (c) => (c.s.arcology.security >= 55 || c.s.arcology.mercenaries.hired ? null : "needs security 55 or leased combat machines"),
          run: (c) => { c.set("heir_debt", 0); c.npc("creditor").status = "dead"; c.crime(5); c.rep(-150); c.household("coercion", 2, "the house heard what happened to the creditor");
            return { text: `It happens on a service stair at two in the morning, and it's in the news by breakfast, though nobody ever asks you about it directly. The debt dies with ${c.him("creditor")}, and your citizens are noticeably more afraid of you now, which has its uses.`, end: "the creditor was killed" }; } },
        { id: "sign", label: "Sign the building over", note: "the game goes on, but you answer to someone now",
          run: (c) => { c.s.arcology.ownership = Math.max(1, c.s.arcology.ownership - 30); c.set("heir_debt", 0); c.like("creditor", 30); c.rep(-300); c.out.push("−30% ownership");
            return { text: `You sign, and to ${c.n("creditor")}'s credit there's no gloating at all. "You can stay on," ${c.he("creditor")} says, "and run it for me, because you're better at it than he ever was."`, end: "you signed the building over and stayed on to run it" }; } },
      ],
    },
    end_paid: {
      title: "Paid",
      text: (c) => `Your father's debts are gone at last, and you burn the folder they came in, page by page, in the office grate.${c.subj && c.subj.status === "owned" ? ` ${c.sn} watches it burn, and when it's done she asks, carefully, what you'd like her to do now.` : ""}`,
      options: [
        { id: "hg", label: "Make her your Head Girl", show: (c) => !!c.subj && c.subj.status === "owned" && c.flag("heir_hg") === "kept",
          run: (c) => { if (c.subj) { c.subj.assignment = "be your Head Girl"; c.treat(c.subj, "recognition", 8, "made Head Girl of your house, not his"); }
            return { text: `She accepts the post, and she moves her things out of your father's old room that same night, without being asked to.`, end: "you paid your father's debts, and kept his head girl" }; } },
        { id: "done", label: "Pour a drink and go to bed",
          run: () => ({ text: `The arcology is finally yours, free and clear.`, end: "you paid your father's debts" }) },
      ],
    },
  },
};

/* ════════════════════════════════════════════════════════════════════════════════════════════
 * THE RAIDER — the man on the yacht
 * ════════════════════════════════════════════════════════════════════════════════════════════ */

function strength(c: Ctx): number {
  const household = ownedAdults(c.s);
  const loyal = household.filter((p) => read(p).devotion > 20).length;
  return c.s.arcology.security + (c.s.arcology.mercenaries.hired ? c.s.arcology.mercenaries.strength : 0)
    + c.npc("captain").disposition / 2 + loyal * 4 + (c.flag("raider_plan") ? 20 : 0) - (c.flag("raider_mutter") ? 15 : 0);
}

const raider: ArcDef = {
  id: "raider", title: "The Man on the Yacht", kind: "origin", origin: "raider",
  cast: ["captain", "deposed"],
  subject: (s) => mostResentful(s),
  start: "pay",
  beats: {
    pay: {
      title: "The broker wants paying",
      text: (c) => `${c.full("captain")} finds you on the observation deck with the sun coming up. ${c.He("captain")} leased you the machines you took this building with four months ago, came along on the cargo ship to see ${c.his("captain")} investment work, and hasn't slept a full night since, and it shows.

"My backers want paying," ${c.he("captain")} says, without much preamble. "They were promised a share of a city, and so far what they've had is a city's worth of paperwork."

Out past the breakwater a white yacht sits at anchor where everyone can see it, and ${c.full("deposed")} has been broadcasting from it all week that you're a pirate, that the registry is void, and that ${c.he("deposed")}'ll be home by summer.

Downstairs, ${c.sn}, who was one of ${c.n("deposed")}'s women and is yours now, is scrubbing the floor where the fighting was worst, as she has every single day for four months.`,
      options: [
        { id: "bonus", label: "Pay the backers a bonus out of what's left", note: "¤15,000", need: cash(15000),
          run: (c) => { c.cash(-15000); c.like("captain", 15); c.s.arcology.mercenaries.loyalty += 10;
            return { text: `${c.n("captain")} wires it on to the backers himself, from a terminal on the concourse where the citizens can watch it happen. It buys you a month of full maintenance on the machines from the company, and a good deal of goodwill in the bars on the lower levels besides, where word goes round that the new owner pays what he owes.`.replace("himself", c.he("captain") === "he" ? "himself" : "herself"), next: "envoy", after: 3 }; } },
        { id: "shares", label: "Promise the backers shares in the building",
          run: (c) => { c.set("raider_shares", true); c.like("captain", 8);
            return { text: `"Shares," ${c.n("captain")} says, rolling the word round like ${c.he("captain")}'s tasting it. "They'll like that, I should think, but they won't like it at all if the shares never pay out, and they'll remember who promised them."`, next: "envoy", after: 3 }; } },
        { id: "loot", label: "Let the backers take their pick of the old household for a week",
          run: (c) => { c.like("captain", 18); c.household("cruelty", 5, "given to the broker's backers for a week"); c.set("raider_loot", true); c.rumor(`the new owner gave ${c.n("deposed")}'s women to his creditors`, -1);
            return { text: `The backers are delighted when ${c.n("captain")} tells them, and they come over on the ferry, and for a week they use the old household's slaves however they like, every night, while you let it happen. When it's over ${c.sn} goes back to scrubbing the same patch of floor, and the others are terrified of you in a way no amount of shouting would ever have managed.`, next: "envoy", after: 3 }; } },
        { id: "wait", label: "\"They'll be paid when the building pays.\"",
          run: (c) => { c.like("captain", -12); c.set("raider_mutter", true);
            return { text: `${c.n("captain")} doesn't argue with you, or say anything much at all, and you'd honestly have preferred the argument. ${c.He("captain")} just goes back downstairs, and by that evening a dozen of the leased machines have been recalled to ${c.his("captain")} depot for what the paperwork calls maintenance.`, next: "envoy", after: 3 }; } },
      ],
    },
    envoy: {
      title: "A message from the yacht",
      text: (c) => `A launch comes in from the yacht under a white flag, and on it is a woman in a good coat carrying a leather folder, who asks for you by name.

"${c.n("deposed")} makes you an offer," she says, once she's sitting down. "Eighty thousand, today, for ${c.sn}, because she was ${c.his("deposed")} favourite, and you don't need her and ${c.he("deposed")} does." She opens the folder and turns it round so you can read it. "And in return ${c.he("deposed")} goes south and doesn't come back."

${c.sn} is standing just behind you with a tray, and she's terrified, and she's trying very hard not to let it show.`,
      options: [
        { id: "sell", label: "Take the money. Send her back.", note: "+¤80,000", show: (c) => !!c.subj && c.subj.status === "owned",
          run: (c) => { if (c.subj) c.remove(c.subj, "sold", `sent back to ${c.full("deposed")}`, 80000); c.set("raider_deal", true); c.like("deposed", 20);
            return { text: `${c.sn} goes down to the launch sobbing, and the envoy shakes your hand, and the yacht, you can't help noticing, stays exactly where it is.`, next: "night", after: 8 }; } },
        { id: "no", label: "\"She stays. So do I.\"",
          run: (c) => { c.like("deposed", -20); c.treat(c.subj, "recognition", 6, "you refused to send her back to him");
            return { text: `The envoy closes the folder without any fuss, as though she'd expected nothing else, and says, "${c.He("deposed")} thought you'd say that." When she's gone ${c.sn} thanks you, quietly, and it's the first time she's ever spoken to you without being spoken to first.`, next: "night", after: 7 }; } },
        { id: "hold", label: "Keep the envoy too", note: "she's worth something, and she knows things",
          run: (c) => { const p = c.addSlave({ seed: "envoy", age: 29, quality: 0.5, how: `came as ${c.full("deposed")}'s envoy and was kept`, hostile: true }); c.set("raider_envoy", p.id); c.like("deposed", -35);
            return { text: `Your security units take her folder and her coat and her shoes, and she doesn't scream, which you find you rather respect. ${p.name}, it turns out, has been ${c.n("deposed")}'s lawyer for six years and knows exactly how many guns are on that yacht.`, next: "squeeze", after: 1 }; } },
      ],
    },
    squeeze: {
      title: "What the envoy knows",
      text: (c) => {
        const e = c.s.people[String(c.flag("raider_envoy"))];
        return `${e?.name ?? "The envoy"} has been in a locked room for a day now, and she's sitting on the edge of the bed when you come in, trying hard to look calm and not quite managing it.

"I'm not going to tell you anything," she says, and her voice only wobbles a little on the last word.`;
      },
      options: [
        { id: "deal", label: "Offer her a good place in the house for the truth",
          run: (c) => { const e = c.s.people[String(c.flag("raider_envoy"))]; c.treat(e, "promise_kept", 6, "offered a real place for the truth"); c.set("raider_plan", true);
            return { text: `She thinks about it for a long time, and then she tells you everything, which is that forty hired combat machines and a fishing fleet out of Ardent are going to come on the night of the next new moon, through the freight doors on the industrial level. "He's never once kept a promise to me," she says, "so let's see whether you do."`, next: "night", after: 5 }; } },
        { id: "break", label: "Break her until she talks", note: "ugly, and it works",
          run: (c) => { const e = c.s.people[String(c.flag("raider_envoy"))]; if (e) { resolveAct(c.s, e, "discipline"); resolveAct(c.s, e, "restraint"); } c.treat(e, "cruelty", 8, "made to talk"); c.set("raider_plan", true);
            return { text: `You tie her down and whip her until she talks, and it takes most of the night. By the end she's sobbing out everything, the forty machines and the fishing fleet and the freight doors and the new moon, and afterwards she's terrified of you in a way she's never going to get over.`, next: "night", after: 5 }; } },
        { id: "use", label: "Send her back to him with a false plan", need: skill("hacking", 25),
          run: (c) => { const e = c.s.people[String(c.flag("raider_envoy"))]; if (e) c.remove(e, "gone", "sent back to the yacht carrying a lie"); c.set("raider_plan", true); c.set("raider_trap", true);
            return { text: `You let her overhear exactly what you want ${c.n("deposed")} to hear, and then you let her escape, which she manages very convincingly. When they come, they'll come exactly where you're waiting for them.`, next: "night", after: 5 }; } },
      ],
    },
    night: {
      title: "The night they come back",
      text: (c) => `${c.flag("raider_plan") ? "You knew it was coming, and you've been waiting up for it. " : ""}At two in the morning the freight doors on the industrial level blow inward, and the lights go out across four floors at once.

Your security units report in at once, and the arcology's systems put it all up on the screens in front of you: fishing boats, thirty or forty hired machines coming in through the doors, and ${c.n("deposed")} with them, shouting orders from the lead boat where the external cameras can pick ${c.him("deposed")} out. Something goes off on the industrial level, the feed from it cuts out, and the AI waits on your orders.`,
      options: [
        { id: "fight", label: "Meet them at the doors", note: (c) => `your strength ${Math.round(strength(c))}`,
          run: (c) => {
            const won = strength(c) >= 85 || !!c.flag("raider_trap");
            if (won) { c.npc("deposed").status = "owned"; c.like("captain", 10); c.rep(500); c.standing(2);
              return { text: `It's all over by four, because ${c.n("deposed")}'s machines were sent in for a sleeping building and found yours wide awake. ${c.flag("raider_trap") ? "They came exactly where you'd told them to come, straight into your guns. " : ""}Your security units bring ${c.n("deposed")} up to the penthouse in cable ties, with ${c.his("deposed")} good coat torn at the shoulder.`, next: "fate", after: 0 }; }
            c.cash(-20000); c.s.arcology.ownership = Math.max(5, c.s.arcology.ownership - 10); c.out.push("−10% ownership");
            const lost = ownedAdults(c.s).slice(0, 2); for (const p of lost) c.remove(p, "gone", `taken in ${c.full("deposed")}'s raid`);
            return { text: `You hold the penthouse, but you lose three floors below it, and by dawn ${c.n("deposed")}'s machines have pulled back to the boats with whatever they could carry, and some of what they carried was yours. The yacht is still out there at anchor, and everyone in the building can see it from the windows.`, next: "second", after: 6 };
          } },
        { id: "bribe", label: (c) => `Buy off the broker who leased ${c.him("deposed")} the machines`, note: "¤25,000", need: (c) => cash(25000)(c) ?? skill("trading", 30)(c),
          run: (c) => { c.cash(-25000); c.npc("deposed").status = "owned"; c.rep(300);
            return { text: `You find the broker who leased ${c.n("deposed")} the machines and name a number, and there's a long silence on the line, and then the shooting stops. The machines march ${c.n("deposed")} to the freight doors and hand ${c.him("deposed")} over like a parcel that's been delivered to the wrong address.`, next: "fate", after: 0 }; } },
        { id: "captain", label: "Let the broker run the fight from his end", note: "how much does the broker like you?",
          run: (c) => {
            if (c.npc("captain").disposition >= 10) { c.npc("deposed").status = "owned"; c.like("captain", 10);
              return { text: `"On it," comes the answer, and ${c.n("captain")} takes the leased machines over from ${c.his("captain")} end of the line, and you watch it happen on the screens, which is fast and brutal and works. At half past three ${c.n("captain")} comes back on and says, "Got ${c.him("deposed")}," sounding rather pleased about it.`, next: "fate", after: 0 }; }
            c.npc("captain").status = "gone"; c.s.arcology.mercenaries = { hired: false, strength: 0, loyalty: 0, upkeep: 0 }; c.s.arcology.security = Math.max(10, c.s.arcology.security - 30); c.out.push("your leased machines are gone");
            return { text: `There's a long pause on the line. "Tell you what," ${c.n("captain")} says at last, "you handle it," and the channel goes dead. By morning ${c.n("captain")} has recalled every machine ${c.he("captain")} leased you and gone, and so is ${c.n("deposed")}'s raid, because the two of them took each other's money and left together, and you still have the arcology, though only just.`, next: "second", after: 6 };
          } },
      ],
    },
    second: {
      title: "The yacht, again",
      text: (c) => `The white yacht is back at anchor, and ${c.n("deposed")} has given an interview to a Kestrel paper calling you a squatter with a navy. Some of your citizens, you're told, have started to agree with that description.`,
      options: [
        { id: "sink", label: "Put it on the bottom of the harbour", need: (c) => (c.s.arcology.security >= 50 ? null : "needs security 50"),
          run: (c) => { c.npc("deposed").status = "dead"; c.rep(200); c.standing(-1); c.crime(3);
            return { text: `An underwater drone plants a limpet mine in the night, and the yacht goes down with its lights still on and ${c.n("deposed")} still aboard, and that's the end of the interviews.`, end: "you sank the old owner with his yacht" }; } },
        { id: "buy", label: (c) => `Buy out ${c.his("deposed")} claim`, note: "¤40,000", need: cash(40000),
          run: (c) => { c.cash(-40000); c.npc("deposed").status = "gone"; c.like("deposed", 30); c.rep(150);
            return { text: `Lawyers meet on neutral ground, and ${c.n("deposed")} signs a quitclaim for forty thousand and a promise never to sail within sight of the breakwater again. The yacht leaves on the evening tide, and nobody in the building is sorry to see it go.`, end: "you bought out the old owner's claim" }; } },
        { id: "ignore", label: (c) => `Let ${c.him("deposed")} shout. You have a city to run.`,
          run: (c) => { c.standing(-1);
            return { text: `You let ${c.him("deposed")} shout, and get on with running the place. Over the next few months the interviews dry up, as interviews do, and one morning you look out and the yacht is simply gone.`, end: "the old owner gave up and sailed away" }; } },
      ],
    },
    fate: {
      title: (c) => `${c.n("deposed")}`,
      text: (c) => `${c.full("deposed")} kneels on the penthouse carpet that used to be ${c.his("deposed")}. ${c.He("deposed")}'s bleeding from the scalp and still won't stop threatening you, first with lawyers and then with the registry and then with the Association, as though any of them were in the room.

The household has come up to watch, all of them, crowding in at the doors. ${c.subj && c.subj.status === "owned" ? `${c.sn} is right at the front, where she can see everything.` : ""}`,
      options: [
        { id: "hang", label: (c) => `Hang ${c.him("deposed")} from the atrium rail`, note: "the city will remember it",
          run: (c) => { c.npc("deposed").status = "dead"; c.rep(600); c.standing(-2); c.household("coercion", 3, "saw the old owner hanged"); c.hope(-5); c.treat(c.subj, "kindness", 5, "watched the man who owned her hang");
            return { text: `It's done at noon, where the shoppers on the concourse can all see it, and the household watches from the penthouse gallery. ${c.subj && c.subj.status === "owned" ? `${c.sn} is glad to see it, and doesn't pretend otherwise.` : ""} Nobody ever challenges your ownership again after that, not in the registry and not anywhere else.`, end: "you hanged the old owner in the atrium" }; } },
        { id: "ransom", label: (c) => `Ransom ${c.him("deposed")} back to ${c.his("deposed")} family`, note: "+¤60,000",
          run: (c) => { c.cash(60000); c.npc("deposed").status = "gone"; c.like("deposed", -40);
            return { text: `${c.His("deposed")} family pays within a week, grudgingly, in three instalments, and ${c.n("deposed")} leaves in a hired car. ${c.He("deposed")}'ll hate you forever, but from a long way away, which is the best kind of hatred to have.`, end: "you ransomed the old owner" }; } },
        { id: "give", label: (c) => `Give ${c.him("deposed")} to ${c.his("deposed")} old household`, show: (c) => ownedAdults(c.s).length >= 2,
          run: (c) => { c.npc("deposed").status = "dead"; c.household("recognition", 6, "you let them have the man who owned them"); c.hope(8); c.rep(200);
            return { text: `You hand ${c.him("deposed")} over to the slaves ${c.he("deposed")} used to own, and leave the room, and close the door behind you. ${c.He("deposed")} doesn't survive the night, and in the morning the servants' quarters are calm for the first time since you came, and ${c.sn} has stopped scrubbing the floor.`, end: "you gave the old owner to the women he'd owned" }; } },
        { id: "keep", label: "Keep her. Collar her.", show: (c) => c.he("deposed") === "she",
          run: (c) => { const p = c.addSlave({ seed: "deposed", name: c.full("deposed"), age: 41, quality: 0.5, how: "owned this building until you took it, then tried to take it back", hostile: true }); c.npc("deposed").person = p.id; c.hope(6);
            return { text: `She screams when they put the collar on, and none of her old slaves lift a finger to help her. By evening she's down in the servants' quarters in a slave's tunic, and her former slaves are teaching her how to fold sheets, with what you'd have to call a certain enthusiasm.`, end: "the old owner wears your collar" }; } },
      ],
    },
  },
};

/* ════════════════════════════════════════════════════════════════════════════════════════════
 * THE CLIMBER — your papers
 * ════════════════════════════════════════════════════════════════════════════════════════════ */

const climber: ArcDef = {
  id: "climber", title: "Your Papers", kind: "origin", origin: "climber",
  cast: ["old_owner"],
  subject: (s) => closest(s),
  start: "gala", delay: 2,
  beats: {
    gala: {
      title: "A face across the room",
      text: (c) => `It's the Owners' Association gala, on the top floor of the Kestrel spire, and you're three drinks in and managing fine, better than fine, really.

Then you see ${c.full("old_owner")} across the room, nine years older and greyer and still wearing the same smug smile. ${c.He("old_owner")} owned you for four years, having bought you for eleven hundred and sold you on for nine, and everything you know about training slaves you learned from being ${c.his("old_owner")} slave.

${c.He("old_owner")} sees you, and raises ${c.his("old_owner")} glass just slightly, the way you'd greet an old acquaintance across a crowded room.`,
      options: [
        { id: "toast", label: "Walk over and toast back",
          run: (c) => { c.like("old_owner", 10); c.set("climber_faced", true);
            return { text: `"Look at you," ${c.he("old_owner")} says, and actually sounds pleased about it. "I always said you'd go far, but I never thought it would be up." ${c.He("old_owner")} chats with you about your arcology as though the two of you were old friends, and you leave as soon as you decently can, more shaken than you'd like to admit.`, next: "papers", after: 3 }; } },
        { id: "cut", label: (c) => `Look straight through ${c.him("old_owner")} and leave`,
          run: (c) => { c.like("old_owner", -15); c.set("climber_cut", true);
            return { text: `You put your glass down on a waiter's tray and walk out, and someone standing near ${c.n("old_owner")} laughs at you as you go, not quite quietly enough.`, next: "papers", after: 3 }; } },
        { id: "tell", label: (c) => `Tell the room who ${c.he("old_owner")} is to you`,
          run: (c) => { c.like("old_owner", -30); c.rep(-100); c.standing(1); c.set("climber_public", true);
            return { text: `You say it loud enough for the whole table to hear: "This is ${c.full("old_owner")}, my first owner, and ${c.he("old_owner")} used to make me sleep in the laundry." The table goes quiet, and ${c.n("old_owner")} smiles very thinly and says, "And look how well it turned out." Half the room thinks you're vulgar and the other half thinks you're brave, and you're not sure yet which half you agree with.`, next: "papers", after: 3 }; } },
      ],
    },
    papers: {
      title: "A courier with an envelope",
      text: (c) => `A courier brings an envelope to your office and won't leave it with anyone but you.

Inside is a photocopy of your indenture, with your old name on it and your old photograph, from when you were younger and thinner and frightened all the time, and a stamp from ${c.arcology}'s own registry that was never voided when you bought your way out, because nobody ever thought it would need to be, and the arcology's systems still carry it, mirrored into the Association's shared registry along with everything else.

Clipped to it is a card in ${c.n("old_owner")}'s handwriting, which says *For your files; I kept the original.*`,
      options: [
        { id: "void", label: "Pay to have it purged from the Association's registry quietly", note: "¤25,000", need: cash(25000),
          run: (c) => { c.cash(-25000); c.set("climber_void", true);
            return { text: `The fee clears without a single query, which tells you it's been paid for this sort of thing before, and the AI purges the local copy the same hour. The record disappears, and although the original is still sitting in ${c.n("old_owner")}'s safe, in ${c.arcology} it no longer means anything at all.`, next: "claim", after: 4 }; } },
        { id: "hack", label: "Erase it from the registry yourself", need: skill("hacking", 30),
          run: (c) => { c.set("climber_void", true); c.set("climber_hacked", true);
            return { text: `It takes a night and most of a pot of coffee, and when you're done there's no record anywhere in ${c.arcology} that you were ever a slave.`, next: "claim", after: 4 }; } },
        { id: "call", label: (c) => `Call ${c.him("old_owner")} and ask what ${c.he("old_owner")} wants`,
          run: (c) => { c.set("climber_called", true); c.like("old_owner", 5);
            return { text: `${c.n("old_owner")} picks up on the first ring, as if the phone had been sitting there waiting. "I want to be remembered," ${c.he("old_owner")} says, "and I want to be invited to things, and one night, some time, I want to see whether you still know how to kneel, and then I'll burn it." ${c.He("old_owner")} hangs up before you can say anything at all.`, next: "claim", after: 3 }; } },
        { id: "laugh", label: "Throw it in the bin",
          run: (c) => { c.set("climber_ignored", true);
            return { text: `You throw it in the bin and go back to work, but you can't stop thinking about it, and it sits there at the edge of your mind for the rest of the week.`, next: "claim", after: 4 }; } },
      ],
    },
    claim: {
      title: "A claim of ownership",
      text: (c) => c.flag("climber_void")
        ? `${c.n("old_owner")}'s lawyer files a claim of ownership against you anyway, and it's thrown out within a day, because there's nothing left to claim. But it's in the papers all the same, and now everyone in the Association knows what you used to be.`
        : `The arcology's registry flags it at the top of the morning's reports, which is never a good sign: someone has filed a claim of ownership on you, with a valid original, and under the Association's rules the registry is bound to act on it in thirty days unless it's contested.

${c.n("old_owner")}, meanwhile, has sent you flowers, with a card that doesn't say anything at all.`,
      options: [
        { id: "own", label: "Say it in public before they can", show: (c) => !!c.flag("climber_void"),
          run: (c) => { c.rep(200); c.standing(2); c.household("recognition", 4, "you told the city what you used to be"); c.hope(6); c.like("old_owner", -10);
            return { text: `You give a short interview on the concourse and answer every question straight: yes, you were a slave, yes, for six years, and yes, you own the building now. Your slaves see it on the screens in the dormitory, and ${c.subj?.name ?? "one of them"} comes and asks you that night whether it's true, and you tell her it is.`, next: "end", after: 2 }; } },
        { id: "court", label: "Contest it in the registry's arbitration", show: (c) => !c.flag("climber_void"), note: "¤15,000 in lawyers", need: cash(15000),
          run: (c) => { c.cash(-15000); const household = ownedAdults(c.s); const devoted = household.filter((p) => read(p).devotion > 25).length;
            if (devoted >= Math.ceil(household.length / 2)) { c.rep(150); c.like("old_owner", -20);
              return { text: `Your household testifies, one after another, and each of them tells the arbitration hearing how you run your house, and the registry's ruling comes back that a person who owns an arcology is self-evidently not property, and ${c.n("old_owner")} is left to pay the costs.`, next: "end", after: 2 }; }
            c.rep(-200);
            return { text: `You win in the end, but only on a technicality, after a week of hearings in which your household is asked, under oath, what you're like to them. Not many of them had anything good to say, and everyone in the Association heard every word of it.`, next: "end", after: 2 }; } },
        { id: "night", label: (c) => `Give ${c.him("old_owner")} the night ${c.he("old_owner")} asked for`, show: (c) => !c.flag("climber_void") && !!c.flag("climber_called"), note: "and get the original",
          run: (c) => { c.set("climber_knelt", true); c.like("old_owner", 25);
            return { text: `You go to ${c.his("old_owner")} apartment alone, without telling anyone where you're going. ${c.He("old_owner")} has you strip and kneel, and uses you all night the way ${c.he("old_owner")} used to, as though the nine years had never happened. In the morning ${c.he("old_owner")} burns the original in front of you, and you never tell anyone about that night, not ever.`, next: "end", after: 2 }; } },
        { id: "kill", label: "Make sure the claim has nobody to pursue it", show: (c) => !c.flag("climber_void"), need: (c) => (c.s.arcology.security >= 50 ? null : "needs security 50"),
          run: (c) => { c.npc("old_owner").status = "dead"; c.crime(4); c.rep(-100);
            return { text: `${c.n("old_owner")} dies in ${c.his("old_owner")} sleep, officially, and the claim lapses along with ${c.him("old_owner")}, and you send flowers, which seems only fair.`, next: "end", after: 2 }; } },
      ],
    },
    end: {
      title: "What she asks you",
      text: (c) => `${c.subj?.name ?? "One of your slaves"} brings your coffee in the morning and then hangs around nervously by the door instead of going, which isn't like her.

"The others say you were one of us," she says at last, "before, I mean, before all of this."`,
      options: [
        { id: "truth", label: "Tell her the truth, all of it",
          run: (c) => { c.treat(c.subj, "recognition", 8, "you told her what you used to be"); c.set("climber_told", true);
            return { text: `You tell her about the laundry, and the block, and what you had to do to get out, and she listens without interrupting once. At the end she asks, "So it's possible, then, to get out?" and you tell her that it is.`, end: "you made your peace with your papers" }; } },
        { id: "strong", label: "\"It made me who I am. It'll do the same for you.\"",
          run: (c) => { c.treat(c.subj, "coercion", 3, "told her it would make her strong");
            return { text: `She nods and goes back to work.`, end: "you told the house what you used to be, and what you are now" }; } },
        { id: "none", label: "\"That's not your concern.\"",
          run: (c) => { c.treat(c.subj, "neglect", 2, "told it wasn't her concern");
            return { text: `"Yes, of course," she says quickly, and goes.`, end: "you kept your past to yourself" }; } },
      ],
    },
  },
};

/* ════════════════════════════════════════════════════════════════════════════════════════════
 * THE BROKER — the one you sold
 * ════════════════════════════════════════════════════════════════════════════════════════════ */

const broker: ArcDef = {
  id: "broker", title: "The One You Sold", kind: "origin", origin: "broker",
  cast: ["rival_broker", "sold_one"],
  start: "book", delay: 1,
  beats: {
    book: {
      title: "An offer for your book",
      text: (c) => `${c.full("rival_broker")} comes to see the building, which you'd half been expecting. ${c.He("rival_broker")} compliments everything and is quite obviously working out what it's all worth the whole time, the way people in your old trade always are.

"You're out of the trade now," ${c.he("rival_broker")} says, "and you've got a building, so what do you need your contacts for? Forty thousand for the book, meaning the captains, the brokers in Lagos and the man in Odessa who doesn't ask."

It's a fair price, which is exactly what makes you suspicious of it.`,
      options: [
        { id: "sell", label: "Sell it", note: "+¤40,000",
          run: (c) => { c.cash(40000); c.set("broker_sold_book", true); c.like("rival_broker", 20);
            return { text: `${c.n("rival_broker")} flips through it on the spot, nodding at the names like old friends. "I'll look after them," ${c.he("rival_broker")} says, and pockets twelve years of your work as easily as a box of matches.`, next: "block", after: 5 }; } },
        { id: "fake", label: (c) => `Sell ${c.him("rival_broker")} a book full of dead numbers`, need: skill("trading", 50), note: "+¤40,000, and an enemy when it's found out",
          run: (c) => { c.cash(40000); c.set("broker_fake", true); c.like("rival_broker", 10);
            return { text: `You spend a night writing it, and you enjoy it more than you probably should, since half the captains in it are dead and one's in prison and the man in Odessa is a police informant. ${c.n("rival_broker")} pays in cash and leaves happy. ${c.He("rival_broker")}'ll find out in about a month, and it won't be a pleasant month for anybody after that.`, next: "block", after: 5 }; } },
        { id: "no", label: "\"It's not for sale.\"",
          run: (c) => { c.like("rival_broker", -10);
            return { text: `"Everything's for sale," ${c.n("rival_broker")} says, "and you're the one who taught me that, if you remember." ${c.He("rival_broker")} finishes ${c.his("rival_broker")} coffee and leaves, and you have the distinct feeling ${c.he("rival_broker")}'ll try another way.`, next: "block", after: 5 }; } },
        { id: "partner", label: "Offer a partnership instead", need: skill("trading", 35),
          run: (c) => { c.set("broker_partner", true); c.like("rival_broker", 15);
            return { text: `The idea is that you'll source and ${c.he("rival_broker")}'ll ship and the two of you will split it, and ${c.n("rival_broker")} thinks it over for a while and then shakes your hand. Your market prices will be kinder to you for a while, at least.`, next: "block", after: 5 }; } },
      ],
    },
    block: {
      title: "On the block",
      text: (c) => `It's the Tuesday auction on the commercial level, and you're only there for a cook.

Lot fourteen is a woman in her thirties with a scar through one eyebrow, and the auctioneer calls her ${c.n("sold_one")}, and you know her. Eight years ago you bought her in Tangier and sold her in Doha, to a man you told her had a good house.

She recognizes you in the second row, and she glares at you, and keeps on glaring.`,
      options: [
        { id: "buy", label: "Buy her", note: "¤7,000", need: cash(7000),
          run: (c) => { c.cash(-7000); const p = c.addSlave({ seed: "sold_one", name: c.full("sold_one"), age: 34, quality: 0.1, how: "you sold her eight years ago, and now you've bought her back", hostile: true }); c.npc("sold_one").status = "owned"; c.npc("sold_one").person = p.id; p.health.health = -10;
            return { text: `Nobody bids against you, and she's brought up to your office in the evening, absolutely furious with you. "You told me it was a good house," she says, and it's the only thing she says.`, next: "yours", after: 0 }; } },
        { id: "free", label: "Buy her freedom through a lawyer, anonymously", note: "¤12,000", need: cash(12000),
          run: (c) => { c.cash(-12000); c.npc("sold_one").status = "gone"; c.set("broker_freed", true);
            return { text: `A lawyer you've never met buys lot fourteen and walks her out of the building with a ticket and a sealed envelope, and she never finds out who paid for any of it.`, next: "rival", after: 6 }; } },
        { id: "pass", label: "Look at your programme until the lot is over",
          run: (c) => { c.set("broker_passed", true);
            return { text: `The bidding is slow, and in the end she goes for five thousand to a buyer in a good suit, who turns out to be ${c.full("rival_broker")}'s man. As she's led off she glares back at you over her shoulder, all the way to the door.`, next: "rival", after: 5 }; } },
      ],
    },
    yours: {
      title: (c) => `${c.n("sold_one")}`,
      text: (c) => `She's been in the house a week now, and she works hard, but she doesn't talk to you unless she absolutely has to, and the other slaves are wary of her without quite knowing why.

Tonight, though, she's waiting outside your door when you come up.`,
      options: [
        { id: "sorry", label: "Tell her you're sorry",
          run: (c) => { const p = c.s.people[c.npc("sold_one").person ?? ""]; c.treat(p, "kindness", 5, "you said you were sorry"); c.set("broker_sorry", true);
            return { text: `She laughs, and it isn't a nice laugh. "Sorry," she says, "well, I had a baby in that good house, and they took him off me at six weeks," and then she goes to bed without another word.`, next: "rival", after: 4 }; } },
        { id: "free", label: "Free her", note: "she leaves the household",
          run: (c) => { const p = c.s.people[c.npc("sold_one").person ?? ""]; if (p) c.remove(p, "free", "freed by the broker who sold her"); c.hope(8); c.set("broker_freed", true);
            return { text: `You hand her the papers, and she reads every single line of them before she believes it. At the door she stops and turns round. "It doesn't make us even," she says, "but it's something," and your other slaves watch her walk out of the front door a free woman.`, next: "rival", after: 4 }; } },
        { id: "hg", label: "Make her your Head Girl", note: "she knows exactly how houses go wrong",
          run: (c) => { const p = c.s.people[c.npc("sold_one").person ?? ""]; if (p) { p.assignment = "be your Head Girl"; p.skills.management = { ...p.skills.management, general: 50 }; } c.treat(p, "recognition", 8, "made Head Girl by the broker who sold her");
            return { text: `She's stunned, and for a moment you think she's going to refuse. Then she says, "Fine," and by the end of the week she has rearranged the entire household, fired the cook, and put the two youngest girls in rooms with locks on the inside.`, next: "rival", after: 4 }; } },
        { id: "use", label: "\"You're mine again. Act like it.\"",
          run: (c) => { const p = c.s.people[c.npc("sold_one").person ?? ""]; if (p) resolveAct(c.s, p, "orders"); c.treat(p, "cruelty", 5, "told to act like property");
            return { text: `"Yes," she says, "I remember how," and she kneels right there in the corridor and waits for orders, and her eyes are completely empty.`, next: "rival", after: 4 }; } },
      ],
    },
    rival: {
      title: (c) => `${c.n("rival_broker")} makes a move`,
      text: (c) => {
        if (c.flag("broker_fake")) return `${c.n("rival_broker")} has found out about the book, since two of ${c.his("rival_broker")} captains were arrested in Odessa on the strength of it. ${c.He("rival_broker")} sends you a photograph of your own front door, taken from a boat, with nothing at all written on the back.`;
        if (c.flag("broker_passed")) return `${c.n("rival_broker")} brings ${c.n("sold_one")} to a party on the concourse, on a leash and in very little else, and makes sure you're there to see it. "Your old stock," ${c.he("rival_broker")} says to the whole room, "and holding up well, isn't she?"`;
        return `Your suppliers start calling back late, and then they stop calling back at all, and it turns out ${c.n("rival_broker")} has been buying up every captain who used to sell to you, at a loss, purely so that you can't.`;
      },
      options: [
        { id: "buy", label: (c) => `Buy her from ${c.him("rival_broker")}, whatever it costs`, show: (c) => !!c.flag("broker_passed"), note: "¤20,000", need: cash(20000),
          run: (c) => { c.cash(-20000); const p = c.addSlave({ seed: "sold_one2", name: c.full("sold_one"), age: 34, quality: 0.1, how: "sold by you, bought by your rival, bought back by you", hostile: true }); c.npc("sold_one").person = p.id; c.like("rival_broker", -10);
            return { text: `${c.n("rival_broker")} names a ridiculous price, and you pay it on the spot, in front of everyone. ${c.n("sold_one")} unclips her own leash and hands it to ${c.him("rival_broker")} on the way past, without a word.`, end: "you bought back the woman you sold, twice" }; } },
        { id: "war", label: (c) => `Undercut ${c.him("rival_broker")} everywhere, at a loss`, note: "−¤15,000", need: cash(15000),
          run: (c) => { c.cash(-15000); c.like("rival_broker", -25); c.npc("rival_broker").status = "gone"; c.rep(200);
            return { text: `You still know everyone ${c.he("rival_broker")} knows, and they still like you better, and although it costs you a quarter's profit, by the end of it ${c.n("rival_broker")} is shipping to Ardent and nowhere else, and complaining about you to anyone who'll listen.`, end: "you drove your rival out of the trade" }; } },
        { id: "peace", label: (c) => `Meet ${c.him("rival_broker")} and make peace`, need: skill("trading", 40),
          run: (c) => { c.like("rival_broker", 30); c.set("broker_partner", true);
            return { text: `You meet on a boat, on neutral ground, and by the second bottle the two of you have divided up the Gulf trade between you as neatly as a cake.`, end: "you made peace with your rival" }; } },
        { id: "sink", label: (c) => `Have ${c.his("rival_broker")} boat meet an accident`, need: (c) => (c.s.arcology.security >= 50 ? null : "needs security 50"),
          run: (c) => { c.npc("rival_broker").status = "dead"; c.crime(5);
            return { text: `The boat doesn't come back from Ardent, and there's a small paragraph about it in the shipping news that nobody much reads, and within the month your suppliers are calling back on time again.`, end: "your rival didn't come back from Ardent" }; } },
      ],
    },
  },
};

/* ════════════════════════════════════════════════════════════════════════════════════════════
 * THE INVESTOR — the board
 * ════════════════════════════════════════════════════════════════════════════════════════════ */

function target(c: Ctx, q: number): number {
  const base = Number(c.flag("inv_base") ?? 150000);
  const bold = c.flag("inv_bold") ? 1.3 : 1;
  return Math.round(base * (0.55 + q * 0.2) * bold);
}

function q2hit(c: Ctx): boolean {
  const t = target(c, 2);
  return c.s.arcology.cash >= t || (c.npc("chair").disposition >= 30 && c.s.arcology.cash >= t * 0.8);
}

const investor: ArcDef = {
  id: "investor", title: "The Board", kind: "origin", origin: "investor",
  cast: ["chair"],
  start: "call",
  beats: {
    call: {
      title: "The first call",
      text: (c) => `The fund's chair, ${c.full("chair")}, calls you on video from an office that looks as though nobody has ever actually worked in it.

"We don't need you to be good at this," ${c.n("chair")} says. "We need the building to be worth more in a year than it is today, and we'll review you every quarter, and if you hit the number you'll be very comfortable, and if you miss it twice we'll send someone who won't."

Then, after a pause just long enough to be polite: "Any questions?"`,
      options: [
        { id: "double", label: "\"I'll beat the numbers by a third.\"", note: "harder targets, but a bigger reward",
          run: (c) => { c.set("inv_base", c.s.arcology.cash); c.set("inv_bold", true); c.like("chair", 15);
            return { text: `${c.n("chair")} is impressed, or does a very good job of seeming it. "Then we'll hold you to it," and the call ends, and when the paperwork comes through that afternoon your targets have gone up accordingly.`, next: "q1", after: 13 }; } },
        { id: "fine", label: "\"Understood.\"",
          run: (c) => { c.set("inv_base", c.s.arcology.cash);
            return { text: `"Good," and the call ends, and you're left looking at the calendar, where your first review is thirteen weeks away.`, next: "q1", after: 13 }; } },
        { id: "back", label: "\"Then leave me alone to do it.\"",
          run: (c) => { c.set("inv_base", c.s.arcology.cash); c.like("chair", -10);
            return { text: `${c.n("chair")} smiles and says, "Of course," and that very afternoon a junior analyst starts emailing you every day with questions about the laundry budget.`, next: "q1", after: 13 }; } },
      ],
    },
    q1: {
      title: "First quarterly review",
      text: (c) => {
        const t = target(c, 1);
        const hit = c.s.arcology.cash >= t;
        return `The review is at nine, and you have ${money(c.s.arcology.cash)} on the books against a target of ${money(t)}.

${hit ? `${c.n("chair")} looks through the figures and nods, and says, "Good work," which is about as warm as the fund ever gets.` : `${c.n("chair")} scrolls through the figures in silence for what feels like a very long time. "You're short," ${c.he("chair")} says, "and I'd like to hear why."`}`;
      },
      options: [
        { id: "ok", label: "Take the praise", show: (c) => c.s.arcology.cash >= target(c, 1),
          run: (c) => { c.like("chair", 10); c.cash(10000); c.set("inv_hits", 1);
            return { text: `The fund wires a performance bonus that same afternoon, and ${c.n("chair")} asks whether it would be all right to come and visit in the spring.`, next: "visit", after: 6 }; } },
        { id: "cook", label: "Fix the numbers before the call", show: (c) => c.s.arcology.cash < target(c, 1), need: skill("hacking", 30),
          run: (c) => { c.set("inv_cooked", true); c.set("inv_hits", 1);
            return { text: `By nine the numbers say what they need to say, and ${c.n("chair")} is satisfied. If the fund's auditors ever look closely, though, they'll find what you did, and you try not to think too hard about that.`, next: "visit", after: 6 }; } },
        { id: "sell", label: "Sell someone before the call to make the number", show: (c) => c.s.arcology.cash < target(c, 1),
          pick: { label: "Who you sell", filter: () => true },
          run: (c, p) => { if (!p) return { text: "" }; const v = Math.round(valuePerson(c.s, p)); c.remove(p, "sold", "sold to make a quarterly number", v); c.hope(-5);
            const hit = c.s.arcology.cash >= target(c, 1); c.set("inv_hits", hit ? 1 : 0);
            return { text: `${p.name} is on a transport by eight, and at nine you ${hit ? "make the number" : "are still short, but closer"}, and ${c.n("chair")} doesn't ask how, because the fund has never much cared how.`, next: "visit", after: 6 }; } },
        { id: "short", label: "Explain, honestly", show: (c) => c.s.arcology.cash < target(c, 1),
          run: (c) => { c.set("inv_hits", 0); c.like("chair", -5);
            return { text: `${c.n("chair")} listens to all of it without interrupting, and then nods once, slowly. "One miss," ${c.he("chair")} says, "and everyone gets one," and you both know that if you miss twice you're out.`, next: "visit", after: 6 }; } },
      ],
    },
    visit: {
      title: (c) => `${c.n("chair")} comes to see the building`,
      text: (c) => `${c.full("chair")} arrives in person, which nobody had warned you about. ${c.He("chair")} wants to see everything, the brothel and the kitchens and the dormitories and the books, and ${c.he("chair")} asks the Madam three questions you didn't know the answers to yourself, which is a little embarrassing.

At the end of the day, up in the penthouse, ${c.he("chair")} takes ${c.his("chair")} shoes off and starts eyeing up your slaves in a way that's hard to mistake.`,
      options: [
        { id: "offer", label: "Offer one of them for the night",
          pick: { label: "Who stays with the chair", filter: (p) => p.age >= 18 },
          run: (c, p) => { if (!p) return { text: "" }; resolveAct(c.s, p, "oral"); c.treat(p, "coercion", 3, `given to the fund's chair for a night`); c.like("chair", 25);
            return { text: `${p.name} goes with ${c.n("chair")} to the guest suite, and ${c.n("chair")} uses her all night. In the morning ${c.n("chair")} is in an excellent mood and ${p.name} is exhausted, and you suspect the next review will be a generous one.`, next: "q2", after: 7 }; } },
        { id: "dinner", label: "Take them to dinner and talk shop",
          run: (c) => { c.like("chair", 10); c.cash(-2000);
            return { text: `You talk about occupancy rates and food imports until midnight, and ${c.n("chair")} is better at this than you and doesn't bother to hide it, but at the end ${c.he("chair")} gives you three ideas that are actually good.`, next: "q2", after: 7 }; } },
        { id: "cold", label: "Keep it professional and send them to their hotel",
          run: (c) => { c.like("chair", -5);
            return { text: `${c.n("chair")} is clearly disappointed.`, next: "q2", after: 7 }; } },
      ],
    },
    q2: {
      title: "Second quarterly review",
      text: (c) => {
        const t = target(c, 2);
        const hit = q2hit(c);
        return `It's ${money(c.s.arcology.cash)} against a target of ${money(t)} this time.${c.flag("inv_cooked") ? " The fund's auditors have been going through the systems since Monday, and nobody has told you yet what they've found." : ""}

${hit ? `"Good," ${c.n("chair")} says, "better than good, in fact, and the board wants to talk to you about the future."` : c.flag("inv_hits") === 0 ? `"That's twice," ${c.n("chair")} says, and does sound sorry about it. "I'm sorry, I really am, but someone will be there on Friday to take over from you."` : `"You're short," ${c.n("chair")} says, "again, if we're being honest about the first one, and I think we should be."`}`;
      },
      options: [
        { id: "future", label: "Hear them out", show: (c) => !!q2hit(c),
          run: (c) => { c.cash(25000); c.like("chair", 15);
            return { text: `The board offers you a stake of ten percent of whatever the building's worth in five years, on top of your salary, and ${c.n("chair")} is smiling as you sign.`, next: "final", after: 12 }; } },
        { id: "buyout", label: "Buy the fund out", note: "¤250,000", need: cash(250000),
          run: (c) => { c.cash(-250000); c.s.arcology.ownership = Math.min(100, c.s.arcology.ownership + 30); c.npc("chair").status = "gone"; c.out.push("+30% ownership");
            return { text: `${c.n("chair")} is surprised, and doesn't quite manage to hide it, but the fund sells, and the arcology is yours.`, end: "you bought the building out from under the fund" }; } },
        { id: "fight", label: "Refuse to hand over and dare them to remove you", show: (c) => !q2hit(c), need: (c) => (c.s.arcology.security >= 50 ? null : "needs security 50"),
          run: (c) => { c.npc("chair").disposition = -60; c.rep(-200); c.standing(1); c.set("inv_seized", true);
            return { text: `The replacement arrives on Friday with two lawyers and is met at the lift by your security units, and they all go straight back down again. The fund can sue you if it likes, but your arcology doesn't recognize their courts, and your citizens are enjoying the drama enormously.`, end: "you seized the building from the fund that owned it" }; } },
        { id: "go", label: "Go quietly", show: (c) => !q2hit(c), note: "you stay as the owner's manager, and the fund takes a cut",
          run: (c) => { c.s.arcology.ownership = Math.max(1, c.s.arcology.ownership - 15); c.out.push("−15% ownership"); c.like("chair", 10);
            return { text: `The replacement turns out to be a nervous man called Gerald who knows nothing whatsoever about slaves, and within a month he's asking you to run the place for him. You do, for a smaller cut than before, which is the part that stings.`, end: "the fund took more of the building, and you run it for them" }; } },
      ],
    },
    final: {
      title: "The annual meeting",
      text: (c) => `It's a year in, and the building is worth ${money(c.s.arcology.cash + c.s.arcology.prosperity * 1000)} by the fund's arithmetic, and ${c.n("chair")} flies in for the annual meeting and takes you aside afterwards, out on the terrace.

"I'm leaving the fund to start my own," ${c.he("chair")} says. "I want you in with me, or else I want you to stay here and be my competition, and honestly either's fine, I just want to know which."`,
      options: [
        { id: "with", label: "Go in with them", run: (c) => { c.like("chair", 25); c.set("inv_partner", true); c.cash(30000);
          return { text: `You shake on it in the lift on the way down, and ${c.n("chair")}'s new fund puts money into ${c.arcology} within the month, on better terms than the old one ever did.`, end: "you went into business with the chair" }; } },
        { id: "rival", label: "\"Competition, then.\"", run: (c) => { c.like("chair", -5); c.rep(200);
          return { text: `${c.n("chair")} laughs, genuinely, and says, "Good, because I'd have been disappointed in you otherwise."`, end: "you and the chair are rivals now" }; } },
      ],
    },
  },
};

/* ════════════════════════════════════════════════════════════════════════════════════════════
 * THE PRODIGAL — blood
 * ════════════════════════════════════════════════════════════════════════════════════════════ */

function theirs(c: Ctx): number {
  return Math.round(Number(c.flag("prod_start") ?? worth(c.s)) * (c.flag("prod_sabotage") ? 1.05 : 1.25));
}
function won(c: Ctx): boolean { return worth(c.s) >= theirs(c); }

function worth(s: SaveState): number {
  return Math.round(s.arcology.cash + s.arcology.prosperity * 1500 + s.arcology.rep * 20 + ownedAdults(s).reduce((n, p) => n + valuePerson(s, p), 0));
}

const prodigal: ArcDef = {
  id: "prodigal", title: "Blood", kind: "origin", origin: "prodigal",
  cast: ["sibling"],
  subject: (s) => closest(s),
  start: "visit", delay: 2,
  beats: {
    visit: {
      title: (c) => `${c.n("sibling")} visits`,
      text: (c) => `${c.full("sibling")} arrives without calling, the way ${c.he("sibling")} always has, with luggage for a week and a smile for the staff.

"Mother sent me to see how you're getting on," ${c.he("sibling")} says, walking straight past you into the penthouse. "I told her you'd have burned it down by now, so don't go making a liar of me."

${c.He("sibling")} eyes up your slaves the way ${c.he("sibling")} used to eye your toys when you were kids.`,
      options: [
        { id: "party", label: "Throw a party in their honour", note: "¤8,000", need: cash(8000),
          run: (c) => { c.cash(-8000); c.rep(300); c.like("sibling", 5); c.set("prod_party", true);
            return { text: `Half the Association turns up, which is more than you'd dared hope for. ${c.n("sibling")} is charming to everyone and tells three of them stories about you as a child that are true and humiliating, and the papers call it the party of the season, and Mother hears all about it by morning.`, next: "letter", after: 4 }; } },
        { id: "gift", label: "Give them one of your women for the week",
          pick: { label: `Who stays with your sibling`, filter: (p) => p.age >= 18 },
          run: (c, p) => { if (!p) return { text: "" }; c.like("sibling", 20); c.treat(p, "coercion", 4, "lent to the owner's sibling for a week"); c.set("prod_lent", p.id);
            return { text: `${c.n("sibling")} is delighted, and fucks her every night of the week, and ${p.name} comes back at the end of it with a new bracelet on her wrist and won't talk about it to anyone.`, next: "letter", after: 4 }; } },
        { id: "show", label: "Show them how the place actually runs",
          run: (c) => { c.like("sibling", -5); c.set("prod_shown", true);
            return { text: `You walk ${c.n("sibling")} through the books and the facilities and the dormitories. ${c.He("sibling")} gets bored in the first hour and asks sharper questions in the second, and by the end you've taught your sibling exactly how your building makes money, which may not have been wise.`, next: "letter", after: 4 }; } },
        { id: "out", label: "\"Go home. Tell Mother I'm fine.\"",
          run: (c) => { c.like("sibling", -15);
            return { text: `${c.n("sibling")} laughs and stays for a week anyway, in a hotel on the concourse, and sends Mother a photograph of your lobby every day with a different unflattering caption.`, next: "letter", after: 4 }; } },
      ],
    },
    letter: {
      title: "A letter from your mother",
      text: (c) => `It comes on the heavy cream paper with the crest, because your mother has never sent anyone an email in her life and isn't about to start now.

*I am not well, whatever your sibling may have told you, and when I go the coast goes to whichever of you has built more by the end of next year. I will not divide it, because I did not raise either of you to share.*

It's signed with her full name, as though you might otherwise not know who it was from.`,
      options: [
        { id: "race", label: "Accept. You'll beat them.", run: (c) => { c.set("prod_race", true); c.set("prod_start", worth(c.s)); c.like("sibling", -10);
          return { text: `You write back a single line, which is *Understood*, and that evening ${c.n("sibling")} calls you, laughing. "You know you're going to lose," ${c.he("sibling")} says, and hangs up before you can answer.`, next: "move", after: 8 }; } },
        { id: "ally", label: "Propose to your sibling that you split it", need: skill("trading", 25), run: (c) => { c.set("prod_ally", true); c.like("sibling", 20);
          return { text: `${c.n("sibling")} thinks about it for longer than you'd expected. "She'll hate that," ${c.he("sibling")} says, "so all right, yes," and for the first time since you were kids, the two of you are on the same side.`, next: "move", after: 8 }; } },
        { id: "refuse", label: "Write back that you don't want it", run: (c) => { c.set("prod_refused", true); c.rep(100);
          return { text: `*Keep it,* you write, *I have a city,* and you post it before you can change your mind. ${c.n("sibling")} sends you flowers the next day, purely to rub it in.`, next: "move", after: 8 }; } },
      ],
    },
    move: {
      title: (c) => `${c.n("sibling")} makes a move`,
      text: (c) => c.flag("prod_ally")
        ? `${c.n("sibling")} calls you late one night. "Mother's changed the will," ${c.he("sibling")} says, "so that everything goes to whichever of us breaks the alliance first, because she thinks one of us will." There's a long pause on the line, and then: "I want you to know I thought about it."`
        : `${c.subj?.name ?? "One of your women"} brings you a note she found under her pillow, and it's from ${c.n("sibling")}, in ${c.his("sibling")} looping hand. It offers her freedom and a flat in the family's city and a monthly allowance, on condition that she walks out of your building and tells the papers what goes on in it.

She could have taken the offer and simply gone, but she brought it to you instead, and she's standing there waiting to see what you'll make of that.`,
      options: [
        { id: "reward", label: "Reward her for bringing it to you", show: (c) => !c.flag("prod_ally"),
          run: (c) => { c.treat(c.subj, "recognition", 8, "she brought you your sibling's note instead of taking the offer"); c.set("prod_loyal", true);
            return { text: `You ask her what she wants, and after some thought she asks for a window, so you give her a room with one, facing the sea, and she's delighted with it.`, next: "will", after: 10 }; } },
        { id: "freeher", label: "Let her take the offer, if she wants it", show: (c) => !c.flag("prod_ally"),
          run: (c) => { const stays = c.subj ? read(c.subj).devotion > 35 : false;
            if (stays) { c.treat(c.subj, "promise_kept", 8, "offered freedom, and stayed"); c.hope(5); return { text: `She reads the note again and then puts it in the fire. "I don't want ${c.his("sibling")} flat," she says, "and I'd like to stay here, if it's all the same to you."`, next: "will", after: 10 }; }
            if (c.subj) c.remove(c.subj, "free", `walked out on your sibling's offer`); c.rep(-300);
            return { text: `She goes, and a week later she's on a Kestrel news programme, talking, and ${c.n("sibling")} sends you a clipping of it.`, next: "will", after: 10 }; } },
        { id: "back", label: "Return the favour by bribing their household manager", need: cash(15000), show: (c) => !c.flag("prod_ally"),
          run: (c) => { c.cash(-15000); c.like("sibling", -20); c.set("prod_sabotage", true);
            return { text: `${c.n("sibling")}'s manager starts sending you the weekly accounts, so you have your sibling's whole operation on your desk every Monday morning, and it's a good deal weaker than you'd thought.`, next: "will", after: 10 }; } },
        { id: "trust", label: "\"I thought about it too.\"", show: (c) => !!c.flag("prod_ally"),
          run: (c) => { c.like("sibling", 15);
            return { text: `${c.n("sibling")} laughs down the line, and you can hear that it's mostly relief. "Good," ${c.he("sibling")} says, "then neither of us is stupid," and you hang up still allies, which is more than your mother bargained for.`, next: "will", after: 10 }; } },
        { id: "betray", label: "Break the alliance first", show: (c) => !!c.flag("prod_ally"),
          run: (c) => { c.like("sibling", -50); c.set("prod_betrayed", true); c.set("prod_race", true); c.set("prod_start", worth(c.s) - 50000);
            return { text: `You call your mother's lawyer that same afternoon, and by evening ${c.n("sibling")} knows, and ${c.he("sibling")} never speaks to you again.`, next: "will", after: 10 }; } },
      ],
    },
    will: {
      title: "Your mother's funeral",
      text: (c) => {
        const mine = worth(c.s);
        return `It rains at the funeral, and a hundred people come, most of them for the will rather than for her.

The lawyer reads it in the library afterwards, and your holding is valued at ${money(mine)} and ${c.n("sibling")}'s at ${money(theirs(c))}.${c.flag("prod_ally") && !c.flag("prod_betrayed") ? " Neither of you broke the alliance, and the lawyer reads that clause twice, as though he can't quite believe it." : ""}`;
      },
      options: [
        { id: "win", label: "Take what's yours", show: (c) => !!won(c) && !c.flag("prod_ally") || !!c.flag("prod_betrayed") && !!won(c),
          run: (c) => { c.cash(200000); c.rep(1000); c.like("sibling", -30); c.npc("sibling").status = "gone";
            return { text: `The coast is yours, all of it, and ${c.n("sibling")} storms out of the library without a word to anyone.`, end: "you inherited the coast" }; } },
        { id: "split", label: "Split it, as agreed", show: (c) => !!c.flag("prod_ally") && !c.flag("prod_betrayed"),
          run: (c) => { c.cash(100000); c.rep(600); c.like("sibling", 20); c.npc("sibling").status = "ally";
            return { text: `You split it down the middle, the way she said she never would, and afterwards you and ${c.n("sibling")} get drunk in the kitchens like you used to when you were kids.`, end: "you and your sibling split the inheritance" }; } },
        { id: "lose", label: "Congratulate them", show: (c) => !won(c) && !(c.flag("prod_ally") && !c.flag("prod_betrayed")),
          run: (c) => { c.like("sibling", 15); c.rep(-200);
            return { text: `You shake ${c.n("sibling")}'s hand in front of everyone, since there's nothing else to be done. "You did better than I thought you would," ${c.he("sibling")} says, quite smugly, and holds on to your hand a moment longer than necessary.`, end: "your sibling inherited the coast" }; } },
        { id: "gave", label: "You already said you didn't want it", show: (c) => !!c.flag("prod_refused"),
          run: (c) => { c.like("sibling", 25); c.rep(200);
            return { text: `The lawyer reads your letter aloud, and there's a murmur around the library, and ${c.n("sibling")} is stunned, which you have to admit you rather enjoy.`, end: "you gave up the coast for your city" }; } },
      ],
    },
  },
};

export const ORIGIN_ARCS: ArcDef[] = [heir, raider, climber, broker, investor, prodigal];

/** Helper for tests and the start screen. */
export function isPerson(x: unknown): x is Person { return !!x && typeof x === "object" && "psyche" in (x as object); }
export { mostValuable };
