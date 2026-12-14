/**
 * THE SACRED FEET — how Podolatry comes to the arcology.
 *
 * A woman starts preaching on the lower concourse that a slave girl's feet are holy. Citizens start
 * kneeling to kiss the feet of your slaves as they pass. You decide whether to crush it, use it, or
 * make it law, and then you live with it: a slave pulls her feet away from the cane and quotes the
 * teaching back at you, the owner across the strait clips his girls' tendons to mock you, and in
 * the end there is a festival, or there isn't.
 *
 * The movement's strength before it is a doctrine is the story flag `feet_movement` (0…100), and the
 * acts that honour or profane feet move it (engine/podolatry.ts).
 */
import type { ArcDef, Ctx } from "../../engine/story";
import { ownedAdults } from "../../engine/story";
import { read } from "../../engine/obedience";
import { clamp } from "../../engine/psyche";
import { feetOf } from "../../engine/genitals";
import { adoptDoctrine, feetAxis } from "../../engine/society";
import { PODOLATRY } from "../podolatry";

const money = (n: number) => `¤${Math.round(n).toLocaleString()}`;
const cash = (n: number) => (c: Ctx) => (c.s.arcology.cash >= n ? null : `needs ${money(n)}`);
const movement = (c: Ctx) => Number(c.flag("feet_movement") ?? 0);
const grow = (c: Ctx, n: number) => {
  const doc = c.s.arcology.doctrines[PODOLATRY.id];
  if (doc) { doc.adoption = clamp(doc.adoption + n, 0, 100); c.out.push(`Podolatry ${n >= 0 ? "spreads" : "loses ground"}`); return; }
  c.set("feet_movement", clamp(movement(c) + n, 0, 100));
  c.out.push(n >= 0 ? "the barefoot movement grows" : "the barefoot movement shrinks");
};
const adopted = (c: Ctx) => !!c.s.arcology.doctrines[PODOLATRY.id];
/** Her soles, in a few words, for the prose. */
const soles = (c: Ctx) => {
  const p = c.subj;
  if (!p) return "bare feet";
  const f = feetOf(p);
  const nails = f.toenails && f.toenails !== "bare" ? `, her toenails painted ${f.toenails}` : "";
  return `${f.soles === "soft" ? "soft, pampered" : f.soles === "calloused" ? "hard, calloused" : "bare"} feet${nails}`;
};


const feet: ArcDef = {
  id: "w_feet", title: "The Sacred Feet", kind: "world", cast: ["prophet", "rival_owner"],
  when: (s) => s.arcology.week >= 9 && ownedAdults(s).length >= 2,
  // The slave the believers fix on: whoever has the best-kept feet in the household.
  subject: (s) => ownedAdults(s).sort((a, b) => feetAxis(b) - feetAxis(a))[0],
  start: "sermon",
  beats: {
    sermon: {
      title: "A preacher on the lower concourse",
      text: (c) => `The arcology's systems flag a clip from the lower concourse for you, of a woman in a plain grey shift standing barefoot on the rim of the fountain and talking to a crowd of maybe sixty citizens. Her name is ${c.full("prophet")}, according to the AI's note that comes with it, and she's been there every evening this week, and the crowd has been a little bigger every time.

What she's saying is simple enough, and that's probably why it's catching. A slave has given up everything but her body, she says, and the part of that body which carries her wherever she's sent is her feet, so a slave's feet are holy, and they ought to be kept bare and washed and oiled and kissed, and nobody has the right to strike them, not even the owner who holds her papers.

The clip ends with ${c.sn} crossing the concourse on an errand with nothing on her feet, and three of the citizens in the crowd getting down on their knees in front of her as she passes, and one of them kissing the top of her foot before she can step away. ${c.sn} just stands there on her ${soles(c)}, with no idea what she's supposed to do about it, looking around for somebody to tell her.`,
      options: [
        { id: "listen", label: "Go down to the concourse and hear her out yourself",
          run: (c) => { c.set("feet_movement", 15); c.like("prophet", 10);
            return { text: `You go down in the evening with two of your security units behind you, and the crowd opens up in front of you as soon as they see who you are, while ${c.n("prophet")} stops in the middle of what she was saying and simply waits for you to reach the fountain.

"You own the one they knelt to," she says, with a copper basin and a jug sitting beside her on the fountain's rim, "and I'd like to see her feet, if you'll allow it, because I'd like to wash them myself."`, next: "audience", after: 0 }; } },
        { id: "send", label: "Send a slave barefoot through the crowd tomorrow, and watch",
          pick: { label: "Who walks through the crowd", filter: (p) => p.health.recovery_weeks <= 0 },
          run: (c, p) => { if (!p) return { text: "" }; c.set("feet_movement", 25); c.rep(150);
            const d = read(p).devotion;
            c.treat(p, "recognition", 4, "citizens knelt to kiss her feet on the concourse");
            return { text: `You send ${p.name} down to the concourse the next evening with nothing on her feet and an errand that takes her straight past the fountain, and you watch it on the feed from the penthouse.

The crowd sees her coming a long way off, and by the time she's halfway across there are twenty people kneeling on the stone in two lines, so that she has no choice but to walk between them. They kiss her feet as she passes, her toes and the tops of her feet and the backs of her heels, and one man presses his forehead to the floor right in front of her so that she has to step around him to get by.

${d > 30 ? `${p.name} comes back up to the penthouse flushed and giggling, and she can't stop saying it, "They were kissing my feet, all of them were, did you see it?"` : d < -20 ? `${p.name} comes back up shaking and furious, and the first thing she says is, "They were all over me, like I was some thing in a church, so please, please don't send me down there again."` : `${p.name} comes back up quiet and a little dazed, and sits on the edge of the couch for a long while rubbing the top of one foot where somebody's mouth was.`}

By morning the clip of her walk has gone all over the arcology, and people who'd never heard of the preacher are suddenly talking about her.`, next: "petition", after: 3 }; } },
        { id: "crush", label: "Have your security units clear the fountain and ban her from the concourse",
          run: (c) => { c.set("feet_movement", 5); c.set("feet_crushed", true); c.like("prophet", -30); c.standing(-1); c.security(2);
            return { text: `Your security units clear the fountain that evening, and ${c.n("prophet")} puts up no fight at all; she lets herself be walked out of the concourse with her basin tucked under her arm, and the crowd trails after her as far as the service stairs.

A week later the arcology's systems report that the meetings are still going on, only now they've moved down into the maintenance levels where there aren't any cameras, so the AI can tell you they're happening but not much about what gets said at them.`, next: "petition", after: 5 }; } },
        { id: "ignore", label: "Leave it alone",
          run: (c) => { c.set("feet_movement", 12);
            return { text: `You leave it alone, so ${c.n("prophet")} goes on preaching every evening and the crowd at the fountain goes on getting bigger, until you start noticing citizens walking the concourse with their shoes in their hands, as though it were the most natural thing in the world.`, next: "petition", after: 4 }; } },
      ],
    },
    audience: {
      title: "The washing",
      text: (c) => {
        const p = c.subj;
        const d = p ? read(p).devotion : 0;
        return `You have ${c.sn} brought down, and she sits on the rim of the fountain where ${c.n("prophet")} points her, and the whole crowd goes so quiet you can hear the water running.

${c.n("prophet")} kneels on the wet stone and takes ${c.sn}'s right foot in both hands, and pours warm water over it from the jug so that it runs down into the basin, and washes it slowly with her thumbs from the heel to the toes and then between each toe in turn. She dries it on the front of her own shift, and then she bends down and kisses the sole right in the middle of the arch and holds her lips there for a long moment before she does the left foot exactly the same way.

${d > 30 ? `${c.sn} looks at you the whole time, trying her best not to smile, and her toes curl up every time ${c.n("prophet")}'s mouth touches them.` : d < -20 ? `${c.sn} sits rigid through all of it, gripping the fountain's rim with both hands, and she pulls her foot back the moment it's let go.` : `${c.sn} doesn't know where to look, so she watches ${c.n("prophet")}'s hands for a while, and then the crowd, and then you, as if one of you might explain it to her.`}

When she's done, ${c.n("prophet")} stays down on her knees and looks up at you. "I want a place on the concourse where I can do this every day, for any slave who's sent to me," she says, "and that's all I'm asking you for."`;
      },
      options: [
        { id: "grant", label: "Give her a stall on the promenade, with a basin and water",
          run: (c) => { c.cash(-1500); grow(c, 15); c.like("prophet", 25); c.standing(1);
            c.treat(c.subj, "recognition", 5, "had her feet washed and kissed before a crowd on the concourse");
            return { text: `You give ${c.n("prophet")} a corner of the promenade with a stone basin plumbed into the water supply. Within a week there is a queue there every evening, with citizens bringing their own slaves to have their feet washed, and other citizens waiting to watch and kneel.`, next: "petition", after: 3 }; } },
        { id: "kneel", label: "Kneel beside her and kiss your slave's feet yourself, in front of everyone",
          run: (c) => { grow(c, 25); c.rep(500); c.set("owner_knelt", true); c.like("prophet", 40);
            c.treat(c.subj, "recognition", 9, "her owner knelt and kissed her feet in front of the whole concourse");
            const p = c.subj; if (p) { p.fame.prestige = Math.max(p.fame.prestige, 1) as 1; p.fame.why = "her owner knelt to kiss her feet on the concourse"; }
            return { text: `You get down on the wet stone next to ${c.n("prophet")}, take ${c.sn}'s foot from her, and kiss it, the ball of her foot, the arch, and the pad of each toe. The crowd makes a sound you've never heard a crowd make.

${c.sn} is staring down at you with her mouth open. When you stand up, she stays sitting on the fountain as if she's forgotten how to move, and a dozen citizens push forward to kiss her feet after you.

By morning everyone in ${c.arcology} knows the owner knelt.`, next: "petition", after: 3 }; } },
        { id: "take", label: "Tell her she can wash your slaves' feet every day, as one of them",
          run: (c) => { const p = c.addSlave({ seed: "prophet", name: c.full("prophet"), age: 34, quality: 0.3, how: "gave herself to you so she could tend your slaves' feet", devoted: true });
            p.origin.background = `preached on the lower concourse that a slave's feet are holy, until she became a slave herself`;
            p.assignment = "house servant"; c.npc("prophet").status = "owned"; c.npc("prophet").person = p.id; grow(c, 10);
            return { text: `${c.n("prophet")} looks at you for a while, and then says yes. She signs herself over at the fountain, with the crowd watching.

She moves into the slave quarters that night with her basin, and the next morning every slave in your household wakes up to her kneeling at the foot of their bed with warm water.`, next: "petition", after: 3 }; } },
      ],
    },
    petition: {
      title: "The barefoot petition",
      text: (c) => `${movement(c) > 30 || c.flag("owner_knelt") ? "Half the concourse goes barefoot now, and you've stopped being surprised by it," : c.flag("feet_crushed") ? "The meetings down in the maintenance levels have only grown since you cleared the fountain," : "The barefoot crowd at the fountain gets bigger every week,"} and now a delegation of citizens comes up to the penthouse with a petition carrying four thousand names.

They want the arcology to make it law that a slave's feet are kept bare and cared for, that no slave is caned on the soles or has her tendons clipped, and that no slave is made to walk on anything that will cut her, and they'd like a copper basin set up at every fountain while you're at it. ${c.flag("feet_crushed") ? `${c.n("prophet")}'s name isn't on it anywhere, but everyone in the room knows perfectly well who wrote it.` : `${c.n("prophet")} is standing at the back of the delegation, barefoot, letting the others do the talking.`}

${c.sn} is serving drinks while they talk, and you notice that every one of them keeps glancing down at her feet as she goes round with the tray.`,
      options: [
        { id: "adopt", label: "Make it law and adopt Podolatry",
          need: (c) => (Object.keys(c.s.arcology.doctrines).length >= 4 ? "you already hold four future societies, so drop one first" : null),
          run: (c) => { const r = adoptDoctrine(c.s, PODOLATRY.id); if (!r.ok) return { text: r.why ?? "" };
            c.s.arcology.doctrines[PODOLATRY.id].adoption = clamp(15 + movement(c) / 2, 0, 60); c.set("podolatry", true); c.rep(400); c.standing(2); c.out.push("Podolatry adopted");
            return { text: `You sign it at your desk with the delegation watching. It goes out on every screen in the arcology within the hour.

That night there are people kneeling at every fountain in ${c.arcology}, and the shoe shops on the promenade are empty. ${c.sn} goes to bed barefoot, like every other slave you own, and finds a small copper basin at the foot of it.`, next: "test", after: 3 }; } },
        { id: "house", label: "Keep your own slaves barefoot and cared for, but don't make it law",
          run: (c) => { grow(c, 6); for (const p of ownedAdults(c.s)) p.shoes = "barefoot"; c.out.push("your household goes barefoot"); c.hope(2);
            return { text: `You tell them the law stays as it is, but that in your own house the slaves will go barefoot and have their feet properly looked after, and you have every pair of shoes collected from the slave quarters that same afternoon.

The delegation goes back down about half satisfied, which is more than most delegations get, and the movement carries on growing without any law to lean on.`, next: "test", after: 4 }; } },
        { id: "tithe", label: "Charge citizens to kneel to your slaves' feet, and keep the rest as it is",
          run: (c) => { c.set("tithe_early", true); c.cash(3000); grow(c, -4);
            return { text: `You tell the delegation you'll set up a proper place on the concourse where citizens can come and kiss your slaves' feet, for a fee, and they look at each other for a moment before some of them start reaching for their wallets right there in your office.

${c.n("prophet")} leaves without a word to anyone, and the believers who notice her go are careful not to look at you.`, next: "test", after: 4 }; } },
        { id: "refuse", label: "Refuse, and have the petition shredded in front of them",
          run: (c) => { grow(c, -10); c.standing(-2); c.like("prophet", -30); c.set("feet_refused", true);
            return { text: `You feed the petition into the shredder beside your desk a few pages at a time while they stand there and watch it go, and the delegation goes back down to the concourse without a word between them.

${c.sn} takes the tray back to the kitchen and stays in there for the best part of an hour before anyone sees her again.`, next: "test", after: 4 }; } },
      ],
    },
    test: {
      title: (c) => `${c.sn} pulls her feet away`,
      wait: (c) => ownedAdults(c.s).length >= 1,
      text: (c) => {
        const p = c.subj;
        const d = p ? read(p).devotion : 0;
        return `You have ${c.sn} brought to the lobby to be punished for dropping a tray of glasses in front of guests, and the bastinado frame is set up by the big window, where the citizens in the atrium below can see everything that happens.

When the attendant reaches for her ankles, ${c.sn} snatches her feet back up underneath her and wraps both arms around them, and holds on.

"No, not my feet," she says, "${adopted(c) ? "because it's the law now, and you're the one who made it the law." : "because everyone on the concourse says they're holy, and you heard them saying it."}" ${d > 30 ? `She's crying, but she's looking straight at you while she says it, and then she begs, "Hit me anywhere else, please, anywhere you like, only not there."` : d < -20 ? `She says it loud enough that the people down in the atrium hear her, and they're already looking up at the window to see what you'll do.` : `Her voice is shaking, and down below a few citizens have stopped walking and are looking up at the window to see what's going on.`}`;
      },
      options: [
        { id: "honour", label: "Let her keep her feet, and punish her another way",
          run: (c) => { grow(c, 8); c.rep(250); c.treat(c.subj, "kindness", 5, "you spared her feet from the cane because the arcology holds them sacred"); c.set("feet_spared", true);
            const p = c.subj; if (p) p.bond.fear = clamp(p.bond.fear - 5, 0, 100);
            return { text: `You tell the attendant to put the cane away, and ${c.sn} gets six strokes across the backs of her thighs instead, bent over the frame, and takes every one of them without making a sound.

Afterwards she kneels and kisses your feet without anybody telling her to, and the citizens down in the atrium watched the whole thing from start to finish and will be telling it in the bars tonight.`, next: "heretic", after: 3 }; } },
        { id: "cane", label: "Cane her soles anyway, in front of the window",
          run: (c) => { grow(c, -18); c.rep(-600); c.standing(-2); c.set("feet_sacrilege_public", true); c.rumor(`the owner caned ${c.sn}'s soles in front of the atrium`, -1);
            c.treat(c.subj, "cruelty", 8, "caned on the soles in front of the atrium after she begged you not to");
            const p = c.subj; if (p) { p.acts = p.acts ?? {}; p.acts["bastinado"] = (p.acts["bastinado"] ?? 0) + 1; p.bond.fear = clamp(p.bond.fear + 12, 0, 100); p.health.health = clamp(p.health.health - 6, -100, 100); }
            return { text: `The attendant pulls her ankles into the frame and you cane her soles yourself, twelve strokes, with the whole atrium watching from below, and from the third stroke on she screams with every one.

She can't walk at all for two days afterwards, and down on the concourse somebody paints a pair of bare footprints in red on the wall outside the penthouse elevator, and for all the arcology's cameras, your security units can't find out who did it.`, next: "heretic", after: 3 }; } },
        { id: "kiss", label: "Tell her she can keep her feet if she kisses yours for an hour, in the window",
          run: (c) => { grow(c, 3); c.treat(c.subj, "coercion", 3, "made to kiss your feet in the lobby window for an hour instead of being caned");
            return { text: `You sit down in the chair by the window and put your feet up on the frame where hers were going to go, and ${c.sn} crawls over to you and starts kissing them.

An hour turns out to be a very long time, long enough for the crowd in the atrium to grow and then get bored and drift away again, and by the end of it her lips are raw and she's kissing the same spot on your instep over and over, and still she keeps going until you tell her she can stop.`, next: "heretic", after: 3 }; } },
        { id: "ask", label: "Send for the preacher and let her decide",
          show: (c) => c.npc("prophet").status === "around" || c.npc("prophet").status === "owned",
          run: (c) => { grow(c, 10); c.like("prophet", 20); c.treat(c.subj, "recognition", 3, "you let the preacher decide her punishment");
            return { text: `${c.n("prophet")} comes up from the concourse and listens to the whole thing, and looks at ${c.sn} for a while, and then kneels down and takes both of her feet into her lap.

"She'll wash the feet of every slave in the house tonight, every last one of them, on her knees," she says, "and that will be her punishment." And ${c.sn} does exactly that, going from bed to bed with the basin until three in the morning.`, next: "heretic", after: 3 }; } },
      ],
    },
    heretic: {
      title: (c) => `${c.n("rival_owner")} clips ${c.his("rival_owner")} girls`,
      text: (c) => `${c.full("rival_owner")}, who owns the arcology across the strait, has put out a video, and there's no pretending it's aimed at anybody but you.

Four of ${c.his("rival_owner")} slaves are lying face down in a row on a surgical table. ${c.He("rival_owner")} strolls down the line lifting each girl's foot and letting it drop, and then a surgeon cuts their Achilles tendons one after another while ${c.he("rival_owner")} talks over it about "the foot cult across the water," and at the end ${c.he("rival_owner")} sets a bare heel on one girl's back like a hunter posing with a trophy.

All of ${c.arcology} has seen it by now, and ${adopted(c) || movement(c) > 25 ? "people are furious, and there are citizens weeping openly in the concourse," : "people are a good deal angrier about it than you'd have expected,"} and a message from ${c.n("rival_owner")} arrives that same afternoon to say that ${c.he("rival_owner")}'s willing to sell you the four girls, "since you love their feet so much."`,
      options: [
        { id: "buy", label: "Buy the four girls and have their tendons repaired", note: "¤18,000", need: cash(18000),
          run: (c) => { c.cash(-18000); grow(c, 12); c.rep(500); c.like("rival_owner", -10);
            for (let i = 0; i < 2; i++) { const p = c.addSlave({ seed: `clipped${i}`, age: 19 + i * 3, quality: 0.4, how: `bought from ${c.full("rival_owner")} after ${c.he("rival_owner")} clipped her tendons on camera`, devoted: i === 0 }); feetOf(p).heels_clipped = true; p.health.recovery_weeks = 0; }
            c.out.push("two more of them are too far gone to save and die on the crossing");
            return { text: `The girls come across the strait on a launch. Two of them die of infection on the way, because the wounds weren't dressed. The two who make it are carried off the boat and straight to your clinic.

They'll need the repair surgery, and weeks to learn to walk again. The first one, when she's put down on your penthouse floor, reaches down and touches her own heel as if she can't believe it's still there.`, next: "festival", after: 4 }; } },
        { id: "denounce", label: "Denounce him on every screen in the region",
          run: (c) => { grow(c, 10); c.rep(300); c.like("rival_owner", -30); const n = c.s.arcology.neighbours[0]; if (n) n.attitude = clamp(n.attitude - 25, -100, 100);
            return { text: `You go on the regional feed with ${c.sn} sitting barefoot at your feet, and you spend four minutes talking about what ${c.n("rival_owner")} did, and you finish by lifting ${c.sn}'s foot onto your knee and kissing it on camera.

It gets more views than ${c.his("rival_owner")} video ever did, and ${c.n("rival_owner")}, who usually has something to say about everything, keeps quiet for once and sends no reply at all.`, next: "festival", after: 4 }; } },
        { id: "clip", label: "Show him you don't care by clipping one of your own", pick: { label: "Whose tendons are cut", filter: (p) => !feetOf(p).heels_clipped },
          run: (c, p) => { if (!p) return { text: "" }; feetOf(p).heels_clipped = true; p.health.recovery_weeks = Math.max(p.health.recovery_weeks, 2); grow(c, -35); c.rep(-900); c.standing(-3);
            c.treat(p, "cruelty", 10, "had her tendons clipped to answer a rival's video"); c.set("feet_betrayed", true); c.rumor(`the owner clipped ${p.name}'s tendons to spite the believers`, -1);
            return { text: `You have ${p.name} put under that afternoon and her tendons cut, and you put the video out yourself, so that everyone across the strait can see you weren't bluffing.

${p.name} wakes up and tries to stand and finds that she can't. The believers on the concourse don't riot, which is what the AI's projections had been bracing you for; they simply stop coming to the fountain, and within the week ${c.n("prophet")} has packed up her basin and gone from the arcology altogether.`, end: "you clipped a slave's tendons and the believers left" }; } },
        { id: "nothing", label: "Ignore it",
          run: (c) => { grow(c, -5);
            return { text: `You don't answer it, and the video goes on circulating for a week or so before people mostly forget about it, though on the concourse the believers start holding their evenings for the four girls across the strait and say their names at the fountain.`, next: "festival", after: 4 }; } },
      ],
    },
    festival: {
      title: "The Feast of Soles",
      wait: (c) => adopted(c) || movement(c) >= 20,
      text: (c) => `The believers want a festival, one day a year when every slave in ${c.arcology} is carried instead of walking and the citizens line the concourse to wash and kiss their feet, and ${adopted(c) ? "your priests of the doctrine have already gone ahead and drawn up the route." : `${c.n("prophet")} has already gone ahead and chosen the day.`}

What they'd really like is for the owner to lead it, and for ${c.sn}, whose feet started all of this in the first place, to be carried at the very front where everyone can see her.`,
      options: [
        { id: "lead", label: "Lead the procession on foot, carrying her yourself", note: "¤6,000", need: cash(6000),
          run: (c) => { c.cash(-6000); grow(c, 20); c.rep(900); c.standing(3); c.hope(4);
            c.treat(c.subj, "recognition", 10, "carried at the front of the Feast of Soles by her owner");
            const p = c.subj; if (p) { p.fame.prestige = Math.max(p.fame.prestige, 2) as 2; p.fame.why = "carried at the head of the first Feast of Soles"; }
            return { text: `You carry ${c.sn} the length of the concourse in your arms, barefoot yourself, with every slave you own carried in litters behind you. Citizens kneel on both sides the whole way, and every hundred meters you stop so they can wash her feet and kiss them. By the end her feet are pink and wrinkled from the water and her toenails have been painted three times.

That night she can't stop talking about it, and she keeps coming back round to asking whether you'll do it again next year, as if she's afraid it might only ever happen the once.`, end: "you led the first Feast of Soles" }; } },
        { id: "crown", label: "Crown one slave the Sole of the Arcology for the year",
          pick: { label: "Who is crowned", filter: () => true },
          run: (c, p) => { if (!p) return { text: "" }; c.cash(-3000); grow(c, 14); c.rep(600);
            feetOf(p).soles = "soft"; feetOf(p).jewelry = [...feetOf(p).jewelry, "a gold anklet with a sole engraved on it"];
            p.fame.prestige = Math.max(p.fame.prestige, 2) as 2; p.fame.why = "crowned the Sole of the Arcology at the Feast of Soles";
            c.treat(p, "recognition", 9, "crowned the Sole of the Arcology");
            return { text: `${p.name} is carried the whole route on a litter with her feet resting on a velvet cushion. At the fountain, ${c.n("prophet")} fastens a gold anklet around her ankle and kisses the sole of each foot, and then the whole concourse lines up to do the same.

${p.name}'s feet are kissed by something like two thousand people that day. She gets used to it about halfway through.`, end: `${p.name} was crowned the Sole of the Arcology` }; } },
        { id: "profit", label: "Hold it, and sell places in the kissing line", note: "money, but it cheapens it",
          run: (c) => { c.cash(14000); grow(c, 4); c.rep(200); const doc = c.s.arcology.doctrines[PODOLATRY.id]; if (doc) doc.policies["foot_tithe"] = 1;
            return { text: `You hold the feast and sell places in the line at the fountain by the minute, and it makes ${money(14000)}, and the tithe of kisses stays in place afterwards because it's far too profitable to take down.

The believers still come, because what else are they going to do, and they pay their money and grumble about it quietly while they're down on their knees.`, end: "the Feast of Soles became a business" }; } },
        { id: "decline", label: "Let them hold it without you",
          run: (c) => { grow(c, 6);
            return { text: `You watch the procession from the penthouse window. It goes the length of the concourse, slow and loud, and your slaves come back up in the evening with clean, pink feet and flowers tucked between their toes.`, end: "the believers held their feast without you" }; } },
      ],
    },
  },
};

export const FEET_ARCS: ArcDef[] = [feet];

