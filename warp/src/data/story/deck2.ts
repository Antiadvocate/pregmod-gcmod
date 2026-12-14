/**
 * THE DECK, CONTINUED — more that can happen to anyone who owns a building like yours.
 */
import type { ArcDef, Ctx } from "../../engine/story";
import { ownedAdults, closest } from "../../engine/story";
import { valuePerson } from "../../engine/economy";
import { read } from "../../engine/obedience";
import { resolveAct } from "../../engine/intimacy";
import { clamp } from "../../engine/psyche";
import { rng } from "../../engine/rng";

const money = (n: number) => `¤${Math.round(n).toLocaleString()}`;
const cash = (n: number) => (c: Ctx) => (c.s.arcology.cash >= n ? null : `needs ${money(n)}`);
const skill = (id: string, n: number) => (c: Ctx) => (c.skill(id) >= n ? null : `needs ${id} ${n}`);

/* ── the gift ───────────────────────────────────────────────────────────────────────────────── */

const gift: ArcDef = {
  id: "gift", title: "A Gift", kind: "deck",
  when: (s) => s.arcology.week >= 8 && s.arcology.rep > 600,
  start: "arrives",
  beats: {
    arrives: {
      title: "A gift from the Association",
      text: (c) => `A courier from the Owners' Association delivers a woman to your lobby in a ribboned collar, with a card tucked into it that reads *In recognition of your contribution to the city. With the compliments of the membership committee.*

You've been in the Free Cities long enough to know that a present from the Association always comes with a string on it somewhere, even if you can't see it yet. She's beautiful and beautifully trained, and you can't help noticing how very quickly she learns her way around the penthouse.`,
      options: [
        { id: "keep", label: "Thank them and keep her",
          run: (c) => { const p = c.addSlave({ seed: "gift", age: 25, quality: 0.8, how: "a gift from the Owners' Association", devoted: true }); p.skills.whoring = 55; p.skills.entertainment = 60; c.set("gift_id", p.id); c.rep(150);
            return { text: `${p.name} settles in within a day and is charming to absolutely everyone, and by the end of the week she knows the name of every woman in the house, which is sweet of her, and the combination to your office, which is rather less so.`, next: "caught", after: 5 }; } },
        { id: "check", label: "Keep her, and have her watched", need: skill("hacking", 25),
          run: (c) => { const p = c.addSlave({ seed: "gift", age: 25, quality: 0.8, how: "a gift from the Owners' Association", devoted: true }); c.set("gift_id", p.id); c.set("gift_watched", true);
            return { text: `You have a tap put on the dormitory network before she's even unpacked, just to be on the safe side, and three days later she goes and uses it, exactly as you thought she might.`, next: "caught", after: 3 }; } },
        { id: "decline", label: "Send her back with your regrets",
          run: (c) => { c.rep(-150);
            return { text: `The courier takes her back down in the lift looking faintly embarrassed, and the membership committee, who aren't used to having their presents returned, let it be known around the city that they're offended.`, end: "you sent the Association's gift back" }; } },
      ],
    },
    caught: {
      title: "What the gift was for",
      text: (c) => {
        const p = c.s.people[String(c.flag("gift_id"))];
        return `${p?.name ?? "She"} has been sending the Association a weekly summary of your accounts and your household and who you meet and for how long, all very neatly written up, ${c.flag("gift_watched") ? "and your tap caught the very first one before it ever left the building." : "and you only find out when a committee member mentions something at dinner that nobody outside your office could possibly have known."}`;
      },
      options: [
        { id: "turn", label: "Turn her. She reports what you tell her to.", need: (c) => { const p = c.s.people[String(c.flag("gift_id"))]; return p && read(p).trust > -20 ? null : "she'd have to trust you more"; },
          run: (c) => { const p = c.s.people[String(c.flag("gift_id"))]; c.treat(p, "recognition", 6, "turned instead of punished"); c.rep(300);
            return { text: `She agrees without much of an argument, and when you ask her why she shrugs and says, "They never cared what happened to me either, so why should I care about them?" From now on the Association gets its weekly reports just the same, only now you're the one writing them.`, end: "you turned the Association's spy" }; } },
        { id: "punish", label: "Make an example of her",
          run: (c) => { const p = c.s.people[String(c.flag("gift_id"))]; if (p) { resolveAct(c.s, p, "discipline"); p.assignment = "be confined in the cellblock"; } c.treat(p, "cruelty", 8, "caught spying"); c.household("coercion", 2, "saw what happened to the spy");
            return { text: `She's in the cellblock by evening, where the whole household can see what becomes of a spy, and you send the Association a card of your own that reads *Received with thanks.*`, end: "you caught the spy and kept her" }; } },
        { id: "sell", label: "Sell her back to the committee at twice her value",
          run: (c) => { const p = c.s.people[String(c.flag("gift_id"))]; if (p) c.remove(p, "sold", "sold back to the Association", Math.round(valuePerson(c.s, p) * 2)); c.rep(-100);
            return { text: `They pay quietly and without haggling, because they'd rather nobody heard about it, and so their little gift ends up costing them twice what she was worth.`, end: "you sold the gift back" }; } },
      ],
    },
  },
};

/* ── the pit ────────────────────────────────────────────────────────────────────────────────── */

function fighter(p: { skills: { combat: number }; health: { health: number }; body: { muscle: number } }): number {
  return p.skills.combat + p.health.health * 0.2 + p.body.muscle * 0.3;
}

const pit: ArcDef = {
  id: "pit", title: "The Challenge", kind: "deck",
  cast: ["rival_owner"],
  when: (s) => s.arcology.week >= 9 && ownedAdults(s).length >= 3,
  start: "insult",
  beats: {
    insult: {
      title: (c) => `${c.n("rival_owner")} wants a fight`,
      text: (c) => `${c.full("rival_owner")} owns the arcology across the strait, and also a pit fighter called the Widow who hasn't lost a fight in two years and who gets brought up at every dinner whether anyone asked or not.

At the Association dinner ${c.he("rival_owner")} says, loudly enough for the whole table to hear, that your household is soft, and that ${c.he("rival_owner")}'ll put ten thousand on the Widow against anyone you care to send, to first blood or submission, and then everyone at the table goes quiet and waits to hear what you'll say.`,
      options: [
        { id: "accept", label: "Accept, and pick your champion", note: "she fights the Widow",
          pick: { label: "Who fights — her combat training and her health decide it", filter: (p) => p.health.health > -20 },
          run: (c, p) => {
            if (!p) return { text: "" };
            const r = rng(`pit:${c.st.seed}:${p.id}`);
            const mine = fighter(p) + r.int(-15, 15);
            const won = mine > 55;
            if (won) { c.cash(10000); c.rep(700); c.like("rival_owner", -20); c.treat(p, "recognition", 8, "won in the pit"); p.fame.prestige = Math.max(p.fame.prestige, 1) as 1; p.fame.why = "beat the Widow in the pit";
              return { text: `${p.name} goes down twice in the first minute and gets back up both times, and in the third minute she catches the Widow's wrist and turns it and breaks it, so that it's the Widow who bleeds first after all, and ${c.n("rival_owner")} has to count out the money in front of everyone.`, end: `${p.name} beat the Widow` }; }
            c.cash(-10000); c.rep(-300); p.health.health = clamp(p.health.health - 35, -100, 100); p.health.injuries.push({ what: "beaten in the pit", severity: "notable", week: c.week }); c.treat(p, "cruelty", 5, "sent into the pit and beaten");
            return { text: `It lasts all of forty seconds, and then ${p.name} is carried out of the pit with her arm strapped to her chest while ${c.n("rival_owner")} collects the money with the smug little smile you'll be seeing at dinners for months.`, end: `${p.name} lost to the Widow` };
          } },
        { id: "buy", label: "Offer to buy the Widow instead", note: "¤30,000", need: cash(30000),
          run: (c) => { c.cash(-30000); const p = c.addSlave({ seed: "widow", age: 30, quality: 0.6, how: "the Widow, bought out from under a rival's pit" }); p.skills.combat = 85; p.body.muscle = 55; p.fame.prestige = 1; p.fame.why = "the Widow, unbeaten in the pit"; c.like("rival_owner", -10); c.rep(400);
            return { text: `There's a long pause while ${c.n("rival_owner")} works out whether there's any way to say no in front of this many people without looking afraid of you. ${c.He("rival_owner")} can't find one, and so the Widow comes home with you that night.`, end: "you bought the Widow" }; } },
        { id: "decline", label: "\"I don't fight my household for your entertainment.\"",
          run: (c) => { c.rep(-200); c.hope(4); c.like("rival_owner", -5);
            return { text: `Some of the other owners laugh at you openly over their wine, and the story's round the city by breakfast, but your slaves hear it by morning as well, and you can see how relieved they are.`, end: "you refused the pit" }; } },
      ],
    },
  },
};

function relation(c: Ctx): string {
  return rng(`oldlife:${c.st.seed}`).pick(["her husband", "the man she was going to marry", "her father", "her brother"]);
}

/* ── her old life ───────────────────────────────────────────────────────────────────────────── */

const oldlife: ArcDef = {
  id: "oldlife", title: "Her Old Life", kind: "deck",
  when: (s) => s.arcology.week >= 6 && ownedAdults(s).some((p) => p.economics.weeks_owned > 4),
  subject: (s) => ownedAdults(s).filter((p) => p.economics.weeks_owned > 4 && p.origin.acquired_how !== "born to it").sort((a, b) => b.bond.hope - a.bond.hope)[0],
  start: "man",
  beats: {
    man: {
      title: (c) => `Someone for ${c.sn}`,
      text: (c) => {
        const who = relation(c);
        return `There's a man in a suit that doesn't fit him waiting in reception, who says he's ${c.sn}'s ${who.replace("her ", "")} and that he's come all the way from ${c.subj?.origin.nationality ?? "home"} with a lawyer's letter and a cheque for eight thousand and a photograph of her at twenty, which he keeps holding out as though it proves something.

"I'll pay what she's worth," he says, "whatever it is, and if I haven't got it I'll find it somehow."

As it happens, she's worth ${money(valuePerson(c.s, c.subj!))}, which is a good deal more than the cheque in his hand.`;
      },
      options: [
        { id: "sell", label: "Take the eight thousand. Let her go.",
          run: (c) => { c.cash(8000); if (c.subj) c.remove(c.subj, "free", `bought free by ${relation(c)}`); c.hope(10); c.standing(1);
            return { text: `She comes down in her work clothes, and the moment she sees him she runs straight into his arms, and they leave together while your other slaves watch from the stairs and think about who might ever come for them.`, end: `${c.sn} went home with ${relation(c)}` }; } },
        { id: "ask", label: "Ask her what she wants",
          run: (c) => {
            const stays = c.subj ? read(c.subj).devotion > 50 : false;
            if (stays) { c.treat(c.subj, "promise_kept", 8, "given the choice to leave, and stayed"); c.hope(5);
              return { text: `She thinks about it for a long time, long enough that he starts to hope, and then she tells him she wants to stay with you and goes back upstairs without looking round, and he leaves with his photograph and his cheque, heartbroken.`, end: `${c.sn} chose to stay` }; }
            c.cash(8000); if (c.subj) c.remove(c.subj, "free", `chose to go home with ${relation(c)}`); c.hope(8);
            return { text: `"Yes," she says, before you've even finished asking the question, and she walks out with him just as she is, without stopping to pack a single thing.`, end: `${c.sn} chose to go home` };
          } },
        { id: "full", label: "Full price or nothing",
          run: (c) => { c.treat(c.subj, "cruelty", 5, "he came for her and you named a price he couldn't pay");
            return { text: `He can't pay it, of course, and when he tries to argue the point your security units walk him to the lift. ${c.sn} saw the whole thing from the landing, and she goes about her work miserable for days afterwards.`, next: "back", after: 10 }; } },
        { id: "throw", label: "Have him thrown out",
          run: (c) => { c.treat(c.subj, "cruelty", 6, "the man who came for her was thrown out"); c.crime(1);
            return { text: `He's put out on the landward causeway without his letter, and ${c.sn} hears about it from the other slaves that evening, and it breaks her heart in a way she doesn't even try to hide.`, end: `you threw out the man who came for ${c.sn}` }; } },
      ],
    },
    back: {
      title: "He came back",
      text: (c) => `He's back, with the full amount in a bag, and when you ask he tells you he's sold his house and everything else he owned to raise it, so that this bag is all he's got left in the world.`,
      options: [
        { id: "take", label: "Take it", run: (c) => { c.cash(valuePerson(c.s, c.subj!)); if (c.subj) c.remove(c.subj, "free", `bought free by ${relation(c)}, at full price`); c.hope(6);
          return { text: `She goes home with him, and he hasn't a penny left to his name, but you've rarely seen a happier man walk out of your lobby.`, end: `${c.sn} went home, at full price` }; } },
        { id: "no", label: "Tell him she's no longer for sale", run: (c) => { c.treat(c.subj, "cruelty", 7, "not for sale, even at full price"); c.rep(-100);
          return { text: `He won't go quietly when you tell him, so your security units have to drag him out of reception with the bag still clutched to his chest.`, end: `you kept ${c.sn} from the man who came for her` }; } },
      ],
    },
  },
};

/* ── the heiress ────────────────────────────────────────────────────────────────────────────── */

const heiress: ArcDef = {
  id: "heiress", title: "The Heiress", kind: "deck",
  when: (s) => s.arcology.week >= 10 && s.arcology.prosperity > 50,
  start: "debt",
  beats: {
    debt: {
      title: "A marker at the tables",
      text: (c) => `Your club manager brings you a stack of markers for twenty-two thousand, all signed by the daughter of the richest citizen on your residential levels, who's twenty-four and has been playing for three nights straight and has now asked to see you.

She comes in with her chin up as though she's the one doing you a favour. "My father will pay," she says, "but if he finds out about this he'll cut me off without a penny, so I'm offering you something else instead, which is a year of me, on the books, as whatever you like."`,
      options: [
        { id: "take", label: "Take the year", note: "she's yours for 52 weeks, then free",
          run: (c) => { const p = c.addSlave({ seed: "heiress", age: 24, quality: 0.7, how: "signed herself over for a year against gambling debts" }); p.status = "indentured"; p.indenture_weeks = 52; p.bond = { ...p.bond, bond: 0, fear: 10, resentment: 15, hope: 60 }; c.set("heiress", p.id);
            return { text: `She signs the indenture without bothering to read it and hands you back the pen with a flourish, and only then, when it's done, does she ask, "What happens now?" in a voice that's suddenly a great deal less sure of itself.`, next: "father", after: 6 }; } },
        { id: "father", label: "Send the markers to her father",
          run: (c) => { c.cash(22000); c.prosperity(1);
            return { text: `Her father pays within the hour and sends a note thanking you very much for your discretion, and by the weekend she's on a flight to a boarding school in Switzerland, which is presumably where heiresses go to think about what they've done.`, end: "you called in the heiress's debt from her father" }; } },
        { id: "forgive", label: "Tear the markers up",
          run: (c) => { c.standing(1); c.rep(100);
            return { text: `She can't quite believe it, and stands there looking at the pieces, and a month later her father sends you a case of very old wine, so it seems she went and told him anyway.`, end: "you forgave the heiress's debt" }; } },
      ],
    },
    father: {
      title: "Her father finds out",
      text: (c) => {
        const p = c.s.people[String(c.flag("heiress"))];
        return `Her father arrives with two lawyers and the full twenty-two thousand in cash, and from the look of him he hasn't slept since he found out. ${p ? `${p.name} is ${read(p).devotion > 30 ? "at your side when he comes in, and she doesn't move away from you even when he holds out his hand to her" : "on the stairs when he comes in, and she won't come down however he asks"}.` : ""}`;
      },
      options: [
        { id: "release", label: "Take his money and release her",
          run: (c) => { const p = c.s.people[String(c.flag("heiress"))]; c.cash(22000); if (p) c.remove(p, "free", "bought out of her indenture by her father");
            return { text: `She goes home with him, and she can't hide how relieved she is to be going, or how quickly she gets into the car.`, end: "her father bought her out" }; } },
        { id: "keep", label: "\"A contract is a contract.\"",
          run: (c) => { c.rep(200); c.prosperity(-3); const p = c.s.people[String(c.flag("heiress"))]; c.treat(p, "coercion", 3, "held to the contract");
            return { text: `The lawyers read the indenture through twice and can't find a hole in it anywhere, so he leaves without her, and by the end of the month he's moved his business and all its money off your residential levels for good.`, end: "you held the heiress to her year" }; } },
        { id: "her", label: "Let her decide", show: (c) => !!c.s.people[String(c.flag("heiress"))],
          run: (c) => { const p = c.s.people[String(c.flag("heiress"))]!;
            if (read(p).devotion > 30) { c.treat(p, "promise_kept", 6, "chose to finish the year"); return { text: `"I'm staying," she says, "because I signed it, and I meant it when I did," and her father just stands there, stunned, as if he's never met her before.`, end: "the heiress chose to stay" }; }
            c.cash(22000); c.remove(p, "free", "chose to go home with her father");
            return { text: `She leaves with her father the moment she's told she can, and doesn't look back at the penthouse once.`, end: "the heiress went home" }; } },
      ],
    },
  },
};

/* ── twins ──────────────────────────────────────────────────────────────────────────────────── */

const twins: ArcDef = {
  id: "twins", title: "Twins", kind: "deck",
  when: (s) => s.arcology.week >= 5 && s.arcology.cash > 15000,
  start: "lot",
  beats: {
    lot: {
      title: "Two lots, one face",
      text: (c) => `The broker has a pair of identical twins, twenty years old, and he's selling them separately because separately is where the money is, and he mentions that a buyer from Ardent is already interested in one of them.

"Nine thousand each," he says, "or eighteen for the pair, as a favour to you," which is the same price, but he says it as though it isn't.`,
      options: [
        { id: "both", label: "Buy both", note: "¤18,000", need: cash(18000),
          run: (c) => { c.cash(-18000);
            const a = c.addSlave({ seed: "twinA", age: 20, quality: 0.5, how: "bought as one of a pair of twins" });
            const b = c.addSlave({ seed: "twinB", age: 20, quality: 0.5, how: "bought as one of a pair of twins" });
            Object.assign(b.body, { ...a.body, marks: [] }); b.origin.nationality = a.origin.nationality; b.origin.race = a.origin.race;
            b.surname = a.surname;
            c.s.edges.push({ from: a.id, to: b.id, warmth: 90, trust: 85, attraction: 0, power: 0, roles: ["twin"], weeks_known: 1040 }, { from: b.id, to: a.id, warmth: 90, trust: 85, attraction: 0, power: 0, roles: ["twin"], weeks_known: 1040 });
            c.treat(a, "kindness", 6, "bought together with her twin"); c.treat(b, "kindness", 6, "bought together with her twin"); c.set("twins", `${a.id},${b.id}`);
            return { text: `${a.name} and ${b.name} are so relieved not to be split up that they hold hands all the way to the dormitory, and the first thing they do when they get there is push their two beds together.`, next: "sick", after: 8 }; } },
        { id: "one", label: "Buy one", note: "¤9,000", need: cash(9000),
          run: (c) => { c.cash(-9000); const a = c.addSlave({ seed: "twinA", age: 20, quality: 0.5, how: "bought away from her twin, who went to Ardent", hostile: true }); c.treat(a, "cruelty", 5, "separated from her twin");
            return { text: `${a.name} screams when they're pulled apart, and her sister goes off to Ardent, and for a week ${a.name} asks you every night where her sister is until at last she gives up asking.`, end: "you split the twins" }; } },
        { id: "pass", label: "Pass", run: () => ({ text: `You let them go, and the buyer from Ardent takes both of them in the end.`, end: "you passed on the twins" }) },
      ],
    },
    sick: {
      title: "One of the twins",
      text: (c) => {
        const [a, b] = String(c.flag("twins")).split(",").map((id) => c.s.people[id]);
        return `${b?.name ?? "One of them"} is sick with a fever that's gone into her chest, and ${a?.name ?? "her sister"} has been sleeping on the floor of the spa next to her for three nights running, and now she's asked to see you.

"Whatever it costs, take it out of me," she says, "only please make her better."`;
      },
      options: [
        { id: "treat", label: "Pay for the clinic", note: "¤6,000", need: cash(6000),
          run: (c) => { c.cash(-6000); const [a, b] = String(c.flag("twins")).split(",").map((id) => c.s.people[id]); if (b) { b.health.illness = 0; b.health.health = clamp(b.health.health + 30, -100, 100); } c.treat(a, "promise_kept", 8, "you paid to save her sister"); c.treat(b, "kindness", 6, "you paid for the clinic");
            return { text: `The fever breaks on the fourth day, and the next morning the two of them turn up together at your door with your coffee, to thank you in the only way they can think of.`, end: "you saved one twin for the other" }; } },
        { id: "take", label: "\"I'll take it out of you, then.\"",
          run: (c) => { c.cash(-6000); const [a, b] = String(c.flag("twins")).split(",").map((id) => c.s.people[id]); if (b) { b.health.illness = 0; b.health.health = clamp(b.health.health + 30, -100, 100); } if (a) resolveAct(c.s, a, "orders"); c.treat(a, "coercion", 5, "paid for her sister's treatment with herself");
            return { text: `She pays it with her body, and her sister gets better, and she resents you for the bargain every bit as much as she's grateful for it.`, end: "one twin paid for the other" }; } },
        { id: "wait", label: "Let it run its course",
          run: (c) => { const [a, b] = String(c.flag("twins")).split(",").map((id) => c.s.people[id]); if (b) b.health.health = clamp(b.health.health - 25, -100, 100); c.treat(a, "cruelty", 6, "you let her sister stay sick");
            return { text: `She pulls through after two weeks, though only just, and her sister, who sat up with her every night of it, hates you for those two weeks.`, end: "you let the twin's fever run" }; } },
      ],
    },
  },
};

export const DECK2_ARCS: ArcDef[] = [gift, pit, oldlife, heiress, twins];

export { closest };
