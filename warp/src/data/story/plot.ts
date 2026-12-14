/**
 * THE MAIN PLOT — the original game's week-by-week chain, adapted.
 *
 * The original ran a fixed sequence from the arcology's first months to a coup in week 71: the
 * strip club closing, the shooting contest, the slave food scandal, the militia, the mercenaries,
 * the invasion and the raid, the Daughters of Liberty, the bombing, the knights, the collaborator,
 * the hacker, and the coup, whose outcome was decided by what you had built up in the weeks before
 * without being told it was the test. This keeps that shape: every chapter opens on its week, and
 * the coup reads the flags the earlier chapters set.
 *
 * Flags the coup reads: plot_militia, plot_drones, plot_mercs, plot_knights, plot_hacker,
 * plot_double (a double agent inside the Daughters), plot_bodyguard_hero, plot_food_concealed.
 */
import type { ArcDef, Ctx } from "../../engine/story";
import { ownedAdults, mostValuable, mostResentful } from "../../engine/story";
import { read } from "../../engine/obedience";
import { clamp } from "../../engine/psyche";

const money = (n: number) => `¤${Math.round(n).toLocaleString()}`;
const cash = (n: number) => (c: Ctx) => (c.s.arcology.cash >= n ? null : `needs ${money(n)}`);
const pop = (c: Ctx, n: number) => {
  c.s.arcology.population = Math.max(200, Math.round(c.s.arcology.population + n));
  c.out.push(`${n >= 0 ? "+" : "−"}${Math.abs(Math.round(n)).toLocaleString()} citizens`);
};
const has = (c: Ctx, k: string) => !!c.flag(k);
/** The best fighter in the house, for the chapters that need one. */
const fighter = (c: Ctx) => ownedAdults(c.s).sort((a, b) => b.skills.combat - a.skills.combat)[0];
const most = (c: Ctx) => ownedAdults(c.s).sort((a, b) => read(b).devotion - read(a).devotion)[0];

/** Your strength when someone finally comes for the arcology. */
export function defenseScore(c: Ctx): number {
  let n = 0;
  if (has(c, "plot_militia")) n += 1;
  if (has(c, "plot_drones")) n += 1;
  if (has(c, "plot_mercs")) n += 2;
  if (has(c, "plot_knights")) n += 1;
  if (has(c, "plot_hacker")) n += 1;
  if (has(c, "plot_quartered")) n += 0.5;
  n += c.s.arcology.security / 40;
  return n;
}

/* ── week 6 and 8: the strip club ───────────────────────────────────────────────────────────── */

const club: ArcDef = {
  id: "p_club", title: "The Club on the Promenade", kind: "plot", at: 6,
  start: "closing",
  beats: {
    closing: {
      title: "The strip club is closing",
      text: (c) => `There's been a strip club on the promenade since before you owned ${c.arcology}, the old-fashioned kind with free women dancing for tips and a long bar down one wall, and it simply can't compete any more, because the slave-staffed clubs don't pay any wages at all and the girls in them do a great deal more than dance. So the owner is closing at the end of the week.

That leaves eleven dancers about to be out of work, most of them with rent due on apartments in your arcology and nothing much saved, and a couple of them have come up to the penthouse to ask what you mean to do about it, since it's your arcology, as they put it, and it was your market that did this to them.`,
      options: [
        { id: "hire", label: "Take them on as paid staff in your own businesses", note: "¤3,000 a week for a while",
          need: cash(6000),
          run: (c) => { c.cash(-6000); c.prosperity(2); c.standing(1); c.set("club_hired", true);
            return { text: `You find places for all of them, some waiting tables in the penthouse and some hostessing at your events and three of them dancing in your own club alongside the slaves, and they're paid properly and get to keep their apartments.

The citizens on the promenade notice that you looked after them, and it does you more good in the bars than you'd have guessed it would.`, next: "aftermath", after: 2 }; } },
        { id: "severance", label: "Pay each of them a severance out of your own pocket", note: "¤4,000",
          need: cash(4000),
          run: (c) => { c.cash(-4000); c.standing(1); c.set("club_severance", true);
            return { text: `You have your assistant hand each of the eleven dancers an envelope with two months' rent in it, and some of them cry when they open it, though one of them looks you in the eye and tells you it won't be enough, and she's very probably right about that.`, next: "aftermath", after: 2 }; } },
        { id: "own", label: "Lend them the money to set up on their own", note: "¤5,000, paid back later if it works",
          need: cash(5000),
          run: (c) => { c.cash(-5000); c.set("club_parlor", true); c.prosperity(1);
            return { text: `You lend them enough to take over the lease themselves and turn the place into something they can run. They decide on a massage parlor, since that's what the customers were paying for half the time anyway.`, next: "aftermath", after: 2 }; } },
        { id: "nothing", label: "It's the market, and they'll find something",
          run: (c) => { c.set("club_nothing", true); c.standing(-1);
            return { text: `You tell them it's the market and that the market isn't your problem, and they go back down in the elevator without another word, though you can tell from their faces exactly what they'll be saying about you once the doors have closed.`, next: "aftermath", after: 2 }; } },
      ],
    },
    aftermath: {
      title: "One of the dancers",
      text: (c) => `${has(c, "club_parlor") ? "The massage parlor on the promenade is doing fine, and the dancers who run it have already paid back a third of your loan, which is better than most of your investments manage." : has(c, "club_hired") ? "Most of the dancers you took on are still working for you, and doing it well enough." : "Most of the dancers have packed up and left the arcology for somewhere cheaper."}

One of them hasn't, though. Her name is Kira, and she was the youngest of them, and she comes up to the penthouse on her own in her one good dress and asks to see you.

"I can't make rent," she says, "and I've tried everything I can think of, and I know what happens to people who can't pay here, so I'd rather it was you than the debt collectors." She takes a breath before the rest of it. "I want you to enslave me, please, and I'll dance for you, and I'll do anything the girls in the new clubs do."`,
      options: [
        { id: "enslave", label: "Enslave her",
          run: (c) => { const p = c.addSlave({ seed: "kira", name: "Kira", age: 19, quality: 0.5, how: "a dancer from the old strip club who begged you to enslave her when she couldn't make rent", devoted: true });
            p.skills.entertainment = Math.max(p.skills.entertainment, 55);
            return { text: `You have the papers drawn up while she waits. She signs them with her hand shaking, and then she stands up, takes her dress off, and folds it neatly on the chair, because she knows she won't be wearing it again.

"Where do you want me?" she asks.`, end: "you took in a dancer who begged to be enslaved" }; } },
        { id: "rent", label: "Pay her rent and send her home", note: "¤1,500", need: cash(1500),
          run: (c) => { c.cash(-1500); c.standing(1);
            return { text: `You pay her rent for three months and tell her to go and find a job. She looks at you as though she doesn't understand, then thanks you three times on the way out.`, end: "you paid a dancer's rent instead of enslaving her" }; } },
        { id: "refuse", label: "Send her away",
          run: (c) => ({ text: `You tell her no and send her back down, and two weeks later her name turns up in your records anyway, enslaved for debt just as she said she would be and sold at the Grand Exchange to a buyer from out of town.`, end: "you turned away a dancer who asked to be enslaved" }) },
      ],
    },
  },
};

/* ── week 17: the shooting contest ──────────────────────────────────────────────────────────── */

const shoot: ArcDef = {
  id: "p_shoot", title: "The Invitation", kind: "plot", at: 17,
  start: "invite",
  beats: {
    invite: {
      title: "An invitation to shoot",
      text: (c) => `A card arrives on heavy paper, inviting you to the private marksmanship contest a group of Free City owners holds every year on an old military range up the coast. Nobody really goes for the shooting, of course; everyone there owns an arcology, and it's out on that range that they work out who they'll be doing business with for the next year.

Guests are welcome to bring one slave to shoot for them, the card adds, if they'd rather not handle a rifle themselves.`,
      options: [
        { id: "shoot", label: "Go, and shoot yourself",
          run: (c) => { const won = c.skill("warfare") >= 30 || c.s.arcology.security > 55;
            c.set("plot_shoot", won ? "won" : "lost"); c.rep(won ? 700 : 200);
            return { text: won ? `You shoot well, well enough that by the last round it's down to you and a woman who owns three arcologies in the Gulf, and you beat her by a single ring, and afterwards half the owners on the range want a word with you over drinks.` : `You shoot badly, and everyone there sees you do it, but you came, and you shook all the right hands in the clubhouse afterwards, and that was always the real point of the day.`, end: won ? "you won the owners' shooting contest" : "you went to the owners' shooting contest" }; } },
        { id: "slave", label: "Bring a slave to shoot for you",
          pick: { label: "Who shoots", filter: (p) => p.health.recovery_weeks <= 0 },
          run: (c, p) => { if (!p) return { text: "" }; const good = p.skills.combat >= 35;
            if (good) { c.rep(900); c.treat(p, "recognition", 7, "won the owners' shooting contest for you"); p.fame.prestige = Math.max(p.fame.prestige, 1) as 1; p.fame.why = "won the owners' shooting contest"; c.set("plot_shoot", "won"); c.set("plot_bodyguard", p.id); }
            else { c.rep(-100); c.treat(p, "cruelty", 2, "embarrassed at the owners' shooting contest"); }
            return { text: good ? `${p.name} shoots in a borrowed jacket and nothing else, barefoot on the firing line, and she doesn't miss once, so that the owners stop talking among themselves to watch her, and when she wins one of them comes straight over and offers you a price for her on the spot.` : `${p.name} has never held a rifle in her life, and it shows from the first shot, and the other owners are terribly polite about it, which is somehow worse than if they'd laughed. All the way home on the flight she keeps her eyes on the window so she won't have to look at you.`, end: good ? `${p.name} won the shooting contest for you` : "your slave lost the shooting contest" }; } },
        { id: "decline", label: "Decline",
          run: (c) => ({ text: `You send your regrets, and the next month you hear all about who was there and which deals got made out on the range while you weren't.`, end: "you declined the owners' invitation" }) },
      ],
    },
  },
};

/* ── week 20: slave food ────────────────────────────────────────────────────────────────────── */

const food: ArcDef = {
  id: "p_food", title: "The Slave Food Study", kind: "plot", at: 20,
  start: "study",
  beats: {
    study: {
      title: "What's in the slave food",
      text: (c) => `Your head of nutrition brings you a report she was never supposed to see. The company that makes the liquid slave food that half the Free Cities feed their slaves on, you included, ran a long-term study on it, and the results are bad, because slaves raised on the stuff become dependent on it and get sick when they're switched off it, and the longer they've been on it the worse that gets.

The company buried the study, and your nutritionist only has a copy because a friend of hers slipped it to her. As it happens you own a small stake in the company through a fund, and you're one of very few people outside it who knows.`,
      options: [
        { id: "publish", label: "Publish it", note: "it costs you the stake, and some owners' goodwill",
          run: (c) => { c.cash(-4000); c.rep(500); c.standing(2); c.set("plot_food_published", true);
            return { text: `You release the study on the regional feeds under your own name, and the company's shares collapse overnight and take your stake down with them, and owners all over the Free Cities are furious about it, some of them with the company and quite a few of them with you.

Your own citizens are mostly impressed, as it turns out, and in your own household you start switching everyone over onto real food.`, end: "you published the slave food study" }; } },
        { id: "conceal", label: "Sit on it, and sell your stake before anyone finds out", note: "profitable",
          run: (c) => { c.cash(9000); c.set("plot_food_concealed", true);
            return { text: `You say nothing, and sell your stake quietly through three different brokers so nobody can trace it, and go on feeding your slaves the same food as before, and you get a very good price for it all.

Your nutritionist knows, of course, and she hasn't said anything about it yet, though you can't help noticing how carefully she avoids you in the corridors.`, end: "you buried the slave food study" }; } },
        { id: "quiet", label: "Say nothing, but switch your own household onto real food", note: "¤3,000",
          need: cash(3000),
          run: (c) => { c.cash(-3000); for (const p of ownedAdults(c.s)) p.health.health = clamp(p.health.health + 4, -100, 100); c.hope(2);
            return { text: `You don't publish it, but the next week your kitchens start turning out real bread and eggs and fruit, and some of your slaves are sick for a few days coming off the liquid food before they start getting better, and wondering aloud what's brought it on.`, end: "you quietly switched your slaves off the slave food" }; } },
      ],
    },
  },
};

/* ── week 24: the militia ───────────────────────────────────────────────────────────────────── */

const militia: ArcDef = {
  id: "p_militia", title: "Arms", kind: "plot", at: 24,
  start: "arms",
  beats: {
    arms: {
      title: "Every owner is arming",
      text: (c) => `A small arcology on the other side of the sea was taken last month by a gang of raiders who simply walked in through the service entrances, and they hung the owner's body from the top of the spire for everyone to see, and ever since then every owner in the Free Cities has been buying guns.

The arcology's systems have been flagging the same weaknesses every night since, and the AI lays out the two ways you could answer them, which are to let your citizens buy into the defense by sponsoring a civic fleet of security units of their own, or to buy a fleet of armed security drones that answer to you and nobody else.`,
      options: [
        { id: "militia", label: "Found a civic fleet the citizens sponsor", note: "costs ¤8,000, and the citizens will feel it's their arcology too",
          need: cash(8000),
          run: (c) => { c.cash(-8000); c.set("plot_militia", true); c.security(8); c.standing(1);
            return { text: `You open a civic depot in the lower levels where any citizen can put money toward a security unit, and nine hundred of them sign up in the first week, so that on weekend mornings whole families come down to the parking levels to watch the units they paid for run through their drills, painting names on the hulls and enjoying themselves enormously.`, end: "you founded a civic fleet of security units" }; } },
        { id: "drones", label: "Buy security drones", note: "costs ¤12,000, and they answer only to you",
          need: cash(12000),
          run: (c) => { c.cash(-12000); c.set("plot_drones", true); c.security(12);
            return { text: `The drones arrive in crates and your engineers spend a week installing their charging racks along the ceilings of the main concourses, and now wherever your citizens happen to look up there's one hanging there over them, watching them go about their day.`, end: "you bought security drones" }; } },
        { id: "both", label: "Both", note: "¤20,000", need: cash(20000),
          run: (c) => { c.cash(-20000); c.set("plot_militia", true); c.set("plot_drones", true); c.security(18);
            return { text: `You do both, so the citizens' sponsored units run their drills in the parking levels on weekend mornings while the drones hang from the ceiling above them and watch the families who come down to see it.`, end: "you built a civic fleet and bought drones" }; } },
        { id: "neither", label: "Neither",
          run: (c) => ({ text: `You decide ${c.arcology} is secure enough as it is, and the AI doesn't argue the point, though you notice it logging your decision alongside its own assessment, where anyone who looks later will find the two side by side.`, end: "you didn't arm the arcology" }) },
      ],
    },
  },
};

/* ── week 31: the mercenaries ───────────────────────────────────────────────────────────────── */

const mercs: ArcDef = {
  id: "p_mercs", title: "The Leased Machines", kind: "plot", at: 31, cast: ["captain"],
  start: "offer",
  beats: {
    offer: {
      title: "A Free City has been sacked",
      text: (c) => `It's happened again, and this time to a real city: an Old World army crossed the border and sacked a Free City two hundred kilometers down the coast, and the owners there are all dead or fled, and their slaves have been driven away in trucks.

The company of combat machines that was leased to defend the place wasn't paid for in time, so its broker had it shut down and shipped out the day before, and now the broker, ${c.full("captain")}, is in ${c.arcology} with three hundred machines crated up on the docks, looking for a permanent contract. ${c.He("captain")} wants floor space in your arcology to rack them in and a monthly fee, and makes no bones about having learned to ask for the money up front.`,
      options: [
        { id: "hire", label: "Hire them permanently", note: "¤25,000 now, and they're yours",
          need: cash(25000),
          run: (c) => { c.cash(-25000); c.set("plot_mercs", true); c.security(20); c.like("captain", 30); c.npc("captain").status = "ally";
            return { text: `You sign ${c.n("captain")}'s contract and hand over two floors of an empty office block as a depot, and the machines are racked and running that week, walking the lower levels on patrol routes the AI draws up for them, and crime down there drops by half almost at once.`, end: "you leased a company of combat machines" }; } },
        { id: "loan", label: "Hire them on credit", note: "a ¤25,000 debt",
          run: (c) => { c.loan(25000, 20, 0.2, "bank"); c.set("plot_mercs", true); c.security(20); c.like("captain", 20); c.npc("captain").status = "ally";
            return { text: `You haven't got the money, so you borrow it, and ${c.n("captain")}'s machines are racked in the office block while your bank begins sending you letters about it with a regularity you could almost admire.`, end: "you leased combat machines on credit" }; } },
        { id: "decline", label: "Send them on their way",
          run: (c) => { c.like("captain", -20);
            return { text: `You tell ${c.n("captain")} no, and ${c.he("captain")} only shrugs as though ${c.he("captain")}'d expected as much, and a week later the whole company of machines is shipped to an arcology up the coast.`, end: "you turned the leased machines away" }; } },
      ],
    },
  },
};

/* ── week 35: snatch and grab ───────────────────────────────────────────────────────────────── */

const snatch: ArcDef = {
  id: "p_snatch", title: "Snatch and Grab", kind: "plot", at: 35,
  subject: (s) => mostValuable(s),
  start: "grab",
  beats: {
    grab: {
      title: (c) => `${c.sn} has been taken`,
      text: (c) => `${c.sn} was out on the promenade with an escort this afternoon when a van pulled across the service lane, and four men in masks jumped out and put her escort unit down with a pulse baton and dragged ${c.sn} into the back, all in about eleven seconds, and the cameras caught every one of them.

${has(c, "plot_drones") ? "Two of your drones went after the van and still have it in sight, and it's heading for the docks," : has(c, "plot_mercs") ? "Within a minute the leased machines report that they have the van in sight on the dock road," : "Your security units lost the van somewhere down in the lower levels,"} and twenty minutes later the message arrives, asking for ${money(12000)} or you'll never see her again.`,
      options: [
        { id: "strike", label: "Send your machines after the van", show: (c) => has(c, "plot_drones") || has(c, "plot_mercs"),
          run: (c) => { c.rep(400); c.security(3); c.treat(c.subj, "recognition", 6, "you sent your machines to get her back from kidnappers"); c.set("plot_snatch_saved", true);
            return { text: `They catch the van on the dock road before it gets anywhere near the water, and there's a short, loud exchange of fire, and then ${c.sn} is pulled out of the back, bound and gagged but not hurt.

When she's brought up to the penthouse she goes straight to you and holds on, and she keeps holding on for a long time, as if you might be taken away next.`, end: `you got ${c.sn} back from the kidnappers` }; } },
        { id: "pay", label: "Pay the ransom", note: "¤12,000", need: cash(12000),
          run: (c) => { c.cash(-12000); c.treat(c.subj, "kindness", 4, "you paid a ransom to get her back"); c.crime(4);
            return { text: `You pay, and three hours later ${c.sn} is left blindfolded in a stairwell in the lower levels, frightened but all right, and by the next morning everyone in the lower levels knows that you're an owner who pays.`, end: `you ransomed ${c.sn}` }; } },
        { id: "go", label: "Go after her yourself with your security units",
          run: (c) => { const ok = c.s.arcology.security > 45 || c.skill("warfare") >= 25;
            if (ok) { c.rep(600); c.treat(c.subj, "recognition", 9, "you came for her yourself"); c.set("plot_snatch_saved", true);
              return { text: `You take four security units and go down after them yourself, and find the van in a loading bay on the docks with the kidnappers standing around it arguing about a boat that hasn't turned up yet, so it's all over very quickly.

${c.sn} sees you come through the door and bursts into tears, because of all the people she thought might come for her, you weren't the one she was expecting.`, end: `you rescued ${c.sn} yourself` }; }
            const p = c.subj; if (p) c.remove(p, "gone", "taken by kidnappers on the promenade");
            return { text: `You're too late, and the loading bay is empty except for one of ${c.sn}'s shoes and the tire marks of the van, and when you get to the water's edge you're told the boat pulled out ten minutes before you arrived.`, end: `${c.sn} was taken` }; } },
        { id: "refuse", label: "Refuse to pay",
          run: (c) => { const p = c.subj; if (p) c.remove(p, "gone", "taken by kidnappers on the promenade, and you refused the ransom"); c.hope(-4);
            return { text: `You don't answer the message, and no second one ever comes, and ${c.sn} is never seen in ${c.arcology} again, and the rest of your household understands exactly what you decided and what she was worth to you.`, end: `you refused the ransom and lost ${c.sn}` }; } },
      ],
    },
  },
};

/* ── week 43 and 46: the invasion and the raid ──────────────────────────────────────────────── */

const invasion: ArcDef = {
  id: "p_invasion", title: "The Invasion", kind: "plot", at: 43, cast: ["general"],
  start: "attack",
  beats: {
    attack: {
      title: "An army at the border",
      text: (c) => `The failed state inland has been teetering on the edge of collapse for years, and now its last general, ${c.full("general")}, has decided that the Free City is worth more than whatever's left of the country, and ${c.he("general")}'s coming for it with four thousand men and a few old tanks and nothing whatever to lose.

The Free City's owners meet in emergency session, and it's made very clear that every arcology is expected to put up whatever it has. ${defenseScore(c) >= 3 ? `Between ${has(c, "plot_mercs") ? "the leased combat machines" : "your security units"}${has(c, "plot_militia") ? ", the citizens' civic fleet" : ""}${has(c, "plot_drones") ? " and your drones" : ""}, you have rather more than most of them, and they know it.` : "You haven't got much to offer, and the others round the table can see that as well as you can."}`,
      options: [
        { id: "field", label: "Send your forces out to meet them", show: (c) => defenseScore(c) >= 2,
          run: (c) => { const win = defenseScore(c) >= 3; c.rep(win ? 1500 : -400); c.set("plot_invasion", win ? "won" : "bloodied"); if (!win) c.security(-10);
            return { text: win ? `Your machines hold the coast road alongside the other arcologies' machines through two days of hard fighting, and on the second night ${c.n("general")}'s army breaks and runs, and your units march hundreds of prisoners home while your citizens find a good deal to boast about.` : `Your units go out and get badly mauled, and although the other arcologies' machines hold the line in the end, ${c.arcology}'s part in it isn't something anybody will be praising at the dinners afterwards.`, next: "prisoners", after: 1 }; } },
        { id: "walls", label: "Hold the arcology and let the others fight",
          run: (c) => { c.rep(-300); c.set("plot_invasion", "held");
            return { text: `You close your gates and wait it out, and the other arcologies' machines beat ${c.n("general")}'s army on the coast road without any help from you, and they win, and they make quite sure to remember afterwards who wasn't there.`, next: "prisoners", after: 1 }; } },
        { id: "fund", label: "Pay for more combat machines for the others instead", note: "¤20,000", need: cash(20000),
          run: (c) => { c.cash(-20000); c.rep(500); c.set("plot_invasion", "paid");
            return { text: `You write a check to the Free City's war fund, and it leases two more companies of combat machines, and those machines win the fight on the coast road, and afterwards your name is read out on the list of donors where everyone who matters can hear it.`, next: "prisoners", after: 1 }; } },
      ],
    },
    prisoners: {
      title: "The prisoners",
      text: (c) => `${c.n("general")}'s army is beaten, and ${c.he("general")} was caught on the second night trying to slip away in a civilian car. The prisoners, eight hundred of them, are being held in a warehouse on the docks while the owners sit down and divide them up between them.

${c.arcology}'s share comes to forty men and women, and ${c.n("general")} is on the table as well, for whichever owner wants ${c.him("general")} badly enough to pay.`,
      options: [
        { id: "enslave", label: "Take your share as slaves",
          run: (c) => { for (let i = 0; i < 3; i++) { const p = c.addSlave({ seed: `pow${i}`, age: 20 + i * 4, quality: 0.1, how: `taken prisoner when ${c.n("general")}'s army was beaten`, hostile: true }); p.skills.combat = Math.max(p.skills.combat, 40); }
            c.cash(8000); c.out.push("the rest are sold at the Grand Exchange");
            return { text: `You keep the three best-looking women and sell the rest at the Grand Exchange, and the three come up to the penthouse in a line, still wearing the torn remains of their uniforms, and one of them spits on your floor before anyone's even told her where to stand.`, next: "raid", after: 3 }; } },
        { id: "general", label: (c) => `Buy ${c.n("general")} and make an example of ${c.him("general")}`, note: "¤5,000", need: cash(5000),
          run: (c) => { c.cash(-5000); c.rep(600); c.security(4); c.npc("general").status = "dead";
            return { text: `You buy ${c.n("general")} and have ${c.him("general")} hanged from a crane on the docks, where every ship coming into the Free City will see ${c.him("general")} swinging there, and your citizens come down in their hundreds to have a look.`, next: "raid", after: 3 }; } },
        { id: "ransom", label: "Ransom them back to their families",
          run: (c) => { c.cash(6000); c.standing(1);
            return { text: `You let it be known that the families of your forty prisoners can buy them back, and most of them do, scraping together whatever they have left, so it doesn't come to much money in the end, but it comes to something.`, next: "raid", after: 3 }; } },
        { id: "free", label: "Let your share go",
          run: (c) => { c.standing(2); c.rep(-200); c.set("plot_freed_pows", true);
            return { text: `You open the warehouse door and tell your forty prisoners they can walk home, and the other owners decide you've gone soft and say so, while some of the prisoners stop at the gate on their way out and turn round to look back up at the arcology for a while before they go.`, next: "raid", after: 3 }; } },
      ],
    },
    raid: {
      title: "An invitation to a raid",
      text: (c) => `With ${c.n("general")}'s army gone, the city it marched out of has no soldiers left in it at all, and a group of owners is putting together a raid to go in fast and take everyone who can be sold and get out again before anybody there manages to organize, and they'd like to know whether ${c.arcology} is in.

There are three groups worth the trouble of taking, as they see it, and one is the soldiers who deserted before the battle and are hiding in the old barracks, another is the civilians sheltering in the cathedral, and the third is the largest camp, on the river, which is a mix of everyone.`,
      options: [
        { id: "soldiers", label: "Take the deserters from the barracks",
          run: (c) => { for (let i = 0; i < 2; i++) { const p = c.addSlave({ seed: `raidsol${i}`, age: 22 + i * 5, quality: 0.2, how: "a deserter taken in the raid on the abandoned city", hostile: true }); p.skills.combat = Math.max(p.skills.combat, 50); }
            c.rep(200);
            return { text: `Your units catch the deserters asleep in the old barracks, and the two women among them turn out to be strong and angry and to know exactly how to fight, so that it takes two of your units to get each of them into the truck.`, end: "you raided the abandoned city for soldiers" }; } },
        { id: "civilians", label: "Take the civilians from the cathedral",
          run: (c) => { for (let i = 0; i < 3; i++) c.addSlave({ seed: `raidciv${i}`, age: 18 + i * 6, quality: 0.3, how: "taken from the cathedral in the raid on the abandoned city" }); c.standing(-2);
            return { text: `The civilians don't fight at all. They come out of the cathedral with their hands up and the priest comes out behind them, begging, and you take three young women from among them while the rest are shared out between the other owners.`, end: "you raided the abandoned city for civilians" }; } },
        { id: "largest", label: "Take the biggest group, the river camp",
          run: (c) => { for (let i = 0; i < 5; i++) c.addSlave({ seed: `raidriv${i}`, age: 18 + i * 5, quality: 0.05, how: "taken from the river camp in the raid on the abandoned city", hostile: i % 2 === 0 }); c.standing(-3); c.security(-4);
            return { text: `The river camp is big and filthy and half the people in it are sick, and your units take everyone who can still walk, so you end up with five women out of it and a great deal of trouble along with them.`, end: "you raided the river camp" }; } },
        { id: "decline", label: "Stay out of it",
          run: (c) => { c.standing(1);
            return { text: `You tell them ${c.arcology} won't be taking part, and the raid goes ahead without you all the same, and the auctions the following month are full of people from the abandoned city.`, end: "you stayed out of the raid" }; } },
      ],
    },
  },
};

/* ── week 56: the underground railroad ──────────────────────────────────────────────────────── */

const railroad: ArcDef = {
  id: "p_railroad", title: "The Daughters of Liberty", kind: "plot", at: 56, cast: ["insurgent"],
  subject: (s) => mostResentful(s),
  start: "message",
  beats: {
    message: {
      title: "A message from the Daughters",
      text: (c) => `A slave in your arcology, not one of yours but a citizen's, was found this morning in a shipping container on the docks with twenty others, on her way out of the Free City, and although the smuggler got clean away, someone had painted a woman's face on the container wall with a broken chain across it, which is the mark of the Daughters of Liberty.

The arcology's systems have traced how the container got past your checkpoints, and the AI puts the answer on your screen without comment, though you won't like it: someone inside your own household has been passing on the checkpoint schedules, and it's ${c.sn}.

She doesn't know that you know. Tonight there's a message waiting in her room from ${c.full("insurgent")}, the Daughters' local leader, and all it says is, "The next one goes out on the 14th."`,
      options: [
        { id: "confront", label: "Confront her privately",
          run: (c) => { const p = c.subj; const d = p ? read(p).devotion : 0;
            if (p && d > 0) { c.treat(p, "kindness", 4, "you confronted her about the Daughters privately instead of punishing her"); c.set("plot_railroad_turned", true);
              return { text: `You wait for her in her room and hold up the message when she comes in, and ${c.sn} goes white, and then sits down on the bed and tells you everything, who approached her and what she passed on and where the containers go, all of it tumbling out at once.

"I thought they were going to help people," she says, "and I honestly never thought about what it would mean for you."`, end: `${c.sn} told you everything about the Daughters` }; }
            c.treat(p, "coercion", 5, "confronted about helping the Daughters of Liberty");
            return { text: `You wait for her in her room and hold up the message, and ${c.sn} looks at it and then at you and closes her mouth, and she keeps it closed the whole night through, whatever you say to her.`, end: `${c.sn} wouldn't talk about the Daughters` }; } },
        { id: "example", label: "Make a public example of her",
          run: (c) => { c.treat(c.subj, "cruelty", 9, "made a public example for helping the Daughters of Liberty"); c.security(6); c.hope(-6); c.rep(300); c.like("insurgent", -30);
            return { text: `You have ${c.sn} put in the stocks on the promenade for a week with a sign hung around her neck, and the citizens throw things at her as they pass, and every day the rest of your household has to walk past her on their way to work, and every day they keep their eyes on the ground and walk a little faster.`, end: `you made an example of ${c.sn}` }; } },
        { id: "watch", label: "Let her carry on, and watch who she talks to",
          run: (c) => { c.set("plot_watching", true); c.security(2);
            return { text: `You put the message back exactly where it was and have the AI follow ${c.sn} through every camera in the arcology, and on the 14th another container goes out and you let it go, which costs some citizen a slave but gets you three more names in the Daughters.`, end: `you let ${c.sn} carry on so you could watch the Daughters` }; } },
        { id: "sell", label: "Sell her before she does any more damage",
          run: (c) => { const p = c.subj; if (p) c.remove(p, "sold", "sold after she was caught helping the Daughters of Liberty", 8000);
            return { text: `${c.sn} is on the block at the Grand Exchange by the end of the week, and she doesn't cry, but stands there looking up at the gallery the whole time, and you can't shake the feeling that she's searching it for somebody in particular.`, end: `you sold ${c.sn} for helping the Daughters` }; } },
      ],
    },
  },
};

/* ── week 58: the bombing ───────────────────────────────────────────────────────────────────── */

const bombing: ArcDef = {
  id: "p_bombing", title: "The Bombing", kind: "plot", at: 58,
  start: "bomb",
  beats: {
    bomb: {
      title: "A girl on the promenade",
      text: (c) => {
        const guard = c.flag("plot_bodyguard") ? c.s.people[String(c.flag("plot_bodyguard"))] : fighter(c);
        return `You're crossing the promenade with your escort when a girl steps out of the crowd, young and naked and wearing a slave collar, which is something nobody in ${c.arcology} would look at twice, and she walks straight at you with her arms held out as though all she wants in the world is to give you a hug.

${has(c, "plot_drones") ? "One of your drones drops out of the ceiling to scan her, and every alarm on the promenade goes off at once, because there's a bomb implanted in her abdomen." : "There's something wrong about the way she's walking, though you couldn't have said what."} ${guard ? `${guard.name} is right there beside you.` : "Your security units are a few steps behind you, too far to do much."}`;
      },
      options: [
        { id: "guard", label: "Put your bodyguard between you and her",
          pick: { label: "Who steps in", filter: (p) => p.health.recovery_weeks <= 0 },
          run: (c, p) => { if (!p) return { text: "" }; const good = p.skills.combat >= 30 || has(c, "plot_drones");
            if (good) { c.treat(p, "recognition", 10, "threw the bomber away from you on the promenade"); p.fame.prestige = Math.max(p.fame.prestige, 2) as 2; p.fame.why = "saved her owner from a suicide bomber"; c.set("plot_bodyguard_hero", p.id); c.rep(800);
              return { text: `${p.name} gets to the girl first and lifts her clean off her feet and throws her over the railing into the fountain, where the bomb goes off underwater and blows out every window on that side of the promenade, though in the end nobody but the bomber dies.

${p.name} is soaked and shaking and has glass in her hair, and she keeps asking whether you're all right, over and over, as if she can't quite believe the answer.`, end: `${p.name} saved you from a bomber` }; }
            p.health.health = clamp(p.health.health - 45, -100, 100); p.health.injuries.push({ what: "caught in a bomb blast on the promenade", severity: "grave", week: c.week }); c.treat(p, "cruelty", 4, "caught the blast of a bomb meant for you");
            return { text: `${p.name} steps in front of you just as the bomb goes off and takes the blast herself, and you're thrown across the promenade with your ears ringing and your face cut, but alive.

${p.name} is alive too, though only just, and the surgeons tell you she'll live but that it's going to be months before she's anything like herself again.`, end: `${p.name} took a bomb blast meant for you` }; } },
        { id: "run", label: "Run",
          run: (c) => { c.s.arcology.rep = Math.max(0, c.s.arcology.rep - 300); c.out.push("−300 reputation"); pop(c, -6); c.security(-4);
            return { text: `You run, and behind you the girl goes off in the middle of the crowd and kills six citizens, and by evening the footage of you running away with your escort around you is on every screen in the arcology.`, end: "you ran from a bomber and citizens died" }; } },
        { id: "shoot", label: "Order your security units to shoot her",
          run: (c) => { c.rep(100); c.security(2); c.standing(-1);
            return { text: `Your units shoot her from six meters away and she falls, and the bomb doesn't go off, and when a disposal unit takes it apart later they find it was meant to be triggered remotely, which means that whoever was holding the trigger decided, for reasons of their own, not to use it.

The dead girl had been sold at the Grand Exchange three weeks ago, and for all the AI's digging through the sale records, there's no finding out who bought her.`, end: "your security units shot the bomber" }; } },
      ],
    },
  },
};

/* ── week 62: defense fears ─────────────────────────────────────────────────────────────────── */

const fears: ArcDef = {
  id: "p_fears", title: "Defense Fears", kind: "plot", at: 62,
  start: "fears",
  beats: {
    fears: {
      title: "The citizens are afraid",
      text: (c) => `After the bombing a delegation of citizens asks for an audience, and they're frightened, because the talk in the bars is that the bombing was a beginning rather than an end, and that someone is going to try to take ${c.arcology} the way the raiders took that arcology across the sea.

What they want is security units stationed in the residential rings where people can see them, and they're willing to pay part of the cost themselves if that's what it takes.`,
      options: [
        { id: "quarter", label: "Station security units in the residential rings", note: "¤6,000",
          need: cash(6000),
          run: (c) => { c.cash(-6000); c.set("plot_quartered", true); c.security(6); c.standing(1);
            return { text: `You put security units in the residential rings, a squad racked in every block in the empty apartments, and the citizens' children give them names and the old women leave flowers on their charging racks, which turns out to do wonders for everyone's morale as well.`, end: "you stationed security units among the citizens" }; } },
        { id: "militia", label: "Tell them to sponsor more civic units", show: (c) => has(c, "plot_militia"),
          run: (c) => { c.security(4); c.set("plot_militia_grown", true);
            return { text: `You tell the delegation that the civic depot is open and that anyone who wants to feel safer can put money toward another unit, and four hundred more citizens sign up within the week.`, end: "you grew the civic fleet" }; } },
        { id: "reassure", label: "Tell them there's nothing to worry about",
          run: (c) => { c.standing(-1);
            return { text: `You tell the delegation that ${c.arcology} is perfectly safe, and they plainly don't believe a word of it, and they go back down to the bars and tell everyone so.`, end: "you told the citizens not to worry" }; } },
      ],
    },
  },
};

/* ── week 65: citizens and civilians ────────────────────────────────────────────────────────── */

const knights: ArcDef = {
  id: "p_knights", title: "Citizens and Civilians", kind: "plot", at: 65,
  when: (s) => !!s.story?.flags["plot_mercs"],
  start: "choose",
  beats: {
    choose: {
      title: "What the leased machines become",
      text: (c) => `${c.n("captain")}'s machines have been walking ${c.arcology} long enough now that they're part of the place, and the citizens have started giving the ones on their routes names, so ${c.n("captain")} comes to you with a proposal to stop leasing the company and make it into something permanent. ${c.He("captain")} has four ideas about how, and lays them all out for you.`,
      options: [
        { id: "knights", label: "Knights: buy the heavy armored frames outright and post them at the gates",
          run: (c) => { c.set("plot_knights", "knights"); c.rep(600); c.security(8); c.cash(-5000);
            return { text: `You buy the heaviest frames outright, and ${c.n("captain")} hands you their command keys in the atrium with half the arcology looking on while the big armored machines kneel in a row behind ${c.him("captain")}, and so the citizens take to calling them ${c.arcology}'s knights, of all things.`, end: "your leased machines became knights" }; } },
        { id: "evocati", label: "Evocati: rack the company as a reserve through the residential rings",
          run: (c) => { c.set("plot_knights", "evocati"); c.standing(2); c.security(6); pop(c, 300);
            return { text: `The company is split up and racked in reserve bays all through the residential rings, ready to wake whenever they're called, and word of how safe the rings have become brings families from all over the Free City to move into the arcology.`, end: "your leased machines became a reserve in the rings" }; } },
        { id: "eagles", label: "Black Eagles: an elite tier of units keyed to you alone",
          run: (c) => { c.set("plot_knights", "eagles"); c.security(12); c.cash(-4000); c.standing(-1);
            return { text: `The best of them are refitted, painted black and racked in the spire one floor below your penthouse, keyed to your voice and your codes and nobody else's, and the citizens find them more than a little frightening, which is rather the idea.`, end: "your leased machines became the Black Eagles" }; } },
        { id: "shorn", label: "Shorn Ones: stripped-down hunter units that stop for nothing",
          run: (c) => { c.set("plot_knights", "shorn"); c.security(10); c.rep(300); c.crime(-6);
            return { text: `${c.n("captain")} has the company stripped down to bare frames and blades and set to hunting the parking levels and service corridors at night, and crime in the lower levels stops almost completely, because nobody wants to meet one of them in a dark corridor.`, end: "your leased machines became the Shorn Ones" }; } },
      ],
    },
  },
};

/* ── week 67: the collaborator ──────────────────────────────────────────────────────────────── */

const collab: ArcDef = {
  id: "p_collab", title: "The Collaborator", kind: "plot", at: 67, cast: ["insurgent"],
  subject: (s) => ownedAdults(s).sort((a, b) => read(b).devotion - read(a).devotion)[0],
  start: "codes",
  beats: {
    codes: {
      title: (c) => `${c.sn} has something to tell you`,
      text: (c) => `${c.sn} comes to you late at night, when you're alone, and closes the door carefully behind her before she says anything.

"They asked me for the security codes," she says, "the Daughters did, a woman called ${c.full("insurgent")} who came up to me in the market and said something big is coming soon and they need the codes to the spire's inner doors, and that if I got them for her I'd be free when it was all over." She's twisting her hands together as she talks. "I haven't given her anything, I promise you, because I wanted to tell you first."`,
      options: [
        { id: "double", label: "Give her fake codes to pass on, and make her your spy",
          run: (c) => { c.set("plot_double", true); c.treat(c.subj, "recognition", 8, "you trusted her to spy on the Daughters for you");
            return { text: `You write out a set of codes that open nothing at all and tell ${c.sn} to take them to ${c.n("insurgent")} and bring back everything she hears, and she nods, frightened, and also, you can see, more than a little proud to be trusted with it.

Over the next few weeks she brings you names and dates and, in the end, a map of the service tunnels with marks drawn all over it.`, end: `${c.sn} became your spy inside the Daughters` }; } },
        { id: "refuse", label: "Tell her to have nothing more to do with them",
          run: (c) => { c.treat(c.subj, "kindness", 4, "you thanked her for telling you about the Daughters");
            return { text: `You thank her and tell her to stay away from the market, and she does as she's told, and you don't hear anything more about the Daughters for a while, though you're well aware that hearing nothing isn't the same as there being nothing to hear.`, end: `${c.sn} stayed away from the Daughters` }; } },
        { id: "reward", label: "Reward her for telling you, and double the units on the doors",
          run: (c) => { c.cash(-2000); c.security(5); c.treat(c.subj, "recognition", 6, "rewarded for telling you the Daughters approached her");
            return { text: `You give ${c.sn} a gold anklet and a day off, and you double the security units on the spire's inner doors, and the AI changes all the codes that same night.`, end: `you rewarded ${c.sn} and changed the codes` }; } },
      ],
    },
  },
};

/* ── week 69: the hacker ────────────────────────────────────────────────────────────────────── */

const hacker: ArcDef = {
  id: "p_hacker", title: "The Hacker", kind: "plot", at: 69, cast: ["hacker"],
  start: "offer",
  beats: {
    offer: {
      title: "An offer from a hacker",
      text: (c) => `A message appears on your private terminal, at an address you've never given to anyone, which is unsettling enough before you've even read it.

"hi. ur arcologys network is like swiss cheese lol. someone is already in it, not me, someone paying real money. i can lock it down before they use it. ${money(10000)}. or dont and find out what happens. - ${c.n("hacker")}"

You have the arcology's systems run a check on the network, and the AI reports back after an hour that there are traces of something it can't account for, which means the hacker is very probably right about someone being in it.`,
      options: [
        { id: "hire", label: "Pay the hacker", note: "¤10,000", need: cash(10000),
          run: (c) => { c.cash(-10000); c.set("plot_hacker", true); c.like("hacker", 30);
            return { text: `You pay, and two days later another message turns up that says "done. they had backdoors in ur doors, ur drones and ur elevators. theyre gone now. ur welcome.", and when your engineers go and check, it turns out to be perfectly true.`, end: "you paid the hacker" }; } },
        { id: "own", label: "Have your own engineers find it", need: (c) => (c.skill("hacking") >= 30 ? null : "needs hacking 30"),
          run: (c) => { c.set("plot_hacker", true);
            return { text: `You and your engineers spend three long nights going through the network, and the hacker was right, because there are backdoors into the door controls and the drones and the elevators, planted by someone with a great deal of money, and you close every one of them.`, end: "you found the backdoors yourself" }; } },
        { id: "ignore", label: "Ignore it",
          run: (c) => ({ text: `You delete the message and think no more about it, and a week later there's another one waiting that says only, "ok ur funeral."`, end: "you ignored the hacker" }) },
      ],
    },
  },
};

/* ── weeks 71 and 72: the coup ──────────────────────────────────────────────────────────────── */

const coup: ArcDef = {
  id: "p_coup", title: "The Coup", kind: "plot", at: 71, cast: ["insurgent", "rival_owner"],
  start: "night",
  beats: {
    night: {
      title: "The night of the coup",
      text: (c) => {
        const d = defenseScore(c);
        const warn = has(c, "plot_double") ? `${most(c)?.name ?? "Your spy"} brought you the date two days before, that the Daughters were coming with hired combat machines behind them on the night of the new moon, so you've at least had two days to get ready for it.` : "It comes without any warning at all, in the middle of an ordinary night.";
        return `${warn}

At two in the morning the lights go out across ${c.arcology}, and ${has(c, "plot_hacker") ? "the backup generators come on and the spire's doors stay locked, because whoever planned this was counting on backdoors that aren't there any more," : "the spire's inner doors swing open on their own, because someone else has hold of the network now,"} and combat machines painted grey come up through the service tunnels with ${c.full("insurgent")}'s Daughters guiding them.

${d >= 5 ? `${has(c, "plot_knights") ? "Your heavy frames" : has(c, "plot_mercs") ? "The leased combat machines" : "Your security units"} are already on the move to meet them, which is exactly what you paid for all those months ago.` : d >= 3 ? "Your security units are fighting back, but there are too few of them and they're spread thin across too many floors." : "Your security units are outnumbered from the very first minute, and you can see it on the screens as plainly as anyone."}`;
      },
      options: [
        { id: "fight", label: "Lead the defense yourself",
          run: (c) => { const win = defenseScore(c) + (has(c, "plot_double") ? 2 : 0) + (c.skill("warfare") >= 30 ? 1 : 0) >= 4.5;
            c.set("plot_coup", win ? "won" : "lost");
            if (win) { c.rep(2000); c.standing(3); c.security(10); c.like("insurgent", -50); c.npc("insurgent").status = "dead";
              return { text: `You fight on the stairs of your own spire with a rifle in your hands, and by dawn the grey machines are all wrecked or shut down and the Daughters with them are dead or captured, and ${c.n("insurgent")} is among the dead, lying in the very service tunnel she came in through.

${c.arcology} wakes up to find out that it nearly fell in the night, and didn't, and that its owner was the one standing on the stairs when it counted.`, next: "aftermath", after: 1 }; }
            return lost(c);
          } },
        { id: "hide", label: "Lock yourself in the penthouse with your slaves and let your machines fight",
          run: (c) => { const win = defenseScore(c) + (has(c, "plot_double") ? 2 : 0) >= 5; c.set("plot_coup", win ? "won" : "lost");
            if (win) { c.rep(900); c.security(8);
              return { text: `You lock the penthouse doors and wait with your slaves around you in the dark, listening to the shooting come closer and then stop. At dawn your security units report the spire clear and the penthouse doors unlock, and it's over.`, next: "aftermath", after: 1 }; }
            return lost(c);
          } },
        { id: "flee", label: "Get to the roof and the helicopter",
          run: (c) => { c.set("plot_coup", "fled"); c.cash(-Math.round(c.s.arcology.cash * 0.3)); c.rep(-1500); c.standing(-4);
            const house = ownedAdults(c.s).sort((a, b) => read(a).devotion - read(b).devotion);
            for (const p of house.filter((x) => read(x).devotion < 0).slice(0, Math.ceil(house.length * 0.6))) c.remove(p, "free", "freed by the Daughters of Liberty during the coup");
            return { text: `You get to the roof with the slaves who'd follow you and lift off with the spire burning below, and by the time your security units take the arcology back three days later the Daughters have freed most of the slaves who didn't go with you and emptied a third of your accounts besides.

You come back to an arcology where every last citizen knows you got in a helicopter and left them to it, and they look at you accordingly.`, next: "aftermath", after: 1 }; } },
      ],
    },
    aftermath: {
      title: "Who paid for it",
      text: (c) => `${c.flag("plot_coup") === "won" ? "The captured Daughters talk, once they've been persuaded to, and the AI pulls the wrecked machines' logs," : "The AI spends a week going through whatever logs are left,"} and it turns out the Daughters never paid for the machines in grey; somebody else did, and the money leads straight across the strait to ${c.full("rival_owner")}.

${c.He("rival_owner")} wanted ${c.arcology} for ${c.him("rival_owner")}self and paid the Daughters to take it, and now you have the proof of it sitting on your desk, and what you do with it is entirely up to you.`,
      options: [
        { id: "private", label: (c) => `Confront ${c.him("rival_owner")} privately, and make ${c.him("rival_owner")} pay`, note: "money",
          run: (c) => { c.cash(40000); c.like("rival_owner", -20);
            return { text: `You call ${c.n("rival_owner")} and tell ${c.him("rival_owner")} exactly what you have, and there's a long silence on the line, and by the end of the week ${money(40000)} has arrived in your accounts from a company that doesn't exist, and the two of you go on pretending at dinners that nothing ever happened.`, end: "you made your rival pay for the coup, quietly" }; } },
        { id: "public", label: "Reveal it to the whole Free City",
          run: (c) => { c.rep(1500); c.standing(3); const n = c.s.arcology.neighbours[0]; if (n) { n.attitude = -100; n.prosperity = clamp(n.prosperity - 30, 0, 200); } c.like("rival_owner", -60);
            return { text: `You put everything on the regional feeds, the transfers and the orders and the prisoners' statements, and the other owners cut ${c.n("rival_owner")} off within a day. ${c.His("rival_owner")} arcology's credit collapses soon after, and ${c.his("rival_owner")} citizens start packing up and leaving for anywhere else that will have them.`, end: "you exposed your rival as the one behind the coup" }; } },
        { id: "trace", label: "Follow the money, and take what it paid for",
          need: (c) => (c.skill("trading") >= 25 || has(c, "plot_hacker") ? null : "needs trading 25 or the hacker"),
          run: (c) => { const n = c.s.arcology.neighbours[0]; if (n) n.ownership = clamp(n.ownership + 25, 0, 100); c.cash(10000);
            return { text: `You follow the money back through the shell companies, quietly, and find that ${c.n("rival_owner")} borrowed it against ${c.his("rival_owner")} own arcology, so you buy up the debt, and now you own a quarter of ${c.his("rival_owner")} arcology, and ${c.he("rival_owner")} knows perfectly well who holds it.`, end: "you took a quarter of your rival's arcology" }; } },
      ],
    },
  },
};

function lost(c: Ctx) {
  c.cash(-Math.round(c.s.arcology.cash * 0.4)); c.rep(-2000); c.standing(-3); c.security(-20);
  // The Daughters take the ones who want to go most, not the whole house: the least devoted half.
  const house = ownedAdults(c.s).sort((a, b) => read(a).devotion - read(b).devotion);
  const gone = house.filter((p) => read(p).devotion < 20).slice(0, Math.floor(house.length / 2));
  for (const p of gone) c.remove(p, "free", "freed by the Daughters of Liberty in the coup");
  c.set("plot_coup_lost", true);
  return { text: `It goes badly, and by dawn the grey machines hold the lower half of the spire, and the Daughters have gone through the slave quarters opening every door they could find, ${gone.length ? `and ${gone.length} of your slaves walk out with them.` : "though not one of your slaves goes with them."}

It takes three days and every favour you have with the other owners to get the arcology back, and you do keep it in the end, but it's a different place now, because everyone in it watched you come within a hair of losing it.`, next: "aftermath", after: 1 };
}

export const PLOT_ARCS: ArcDef[] = [club, shoot, food, militia, mercs, snatch, invasion, railroad, bombing, fears, knights, collab, hacker, coup];
