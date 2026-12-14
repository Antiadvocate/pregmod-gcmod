/**
 * THE DECK — things that can happen to anyone who owns a building like yours.
 *
 * Each run shuffles these and draws one every few weeks, if its conditions hold. Most of them are
 * about somebody in your household, chosen when the arc starts, so the same arc about a different
 * woman is a different story.
 */
import { fromOf } from "../../engine/origins";
import type { ArcDef, Ctx } from "../../engine/story";
import { mostValuable, mostResentful, closest, ownedAdults } from "../../engine/story";
import { valuePerson } from "../../engine/economy";
import { read } from "../../engine/obedience";
import { resolveAct } from "../../engine/intimacy";
import { clamp } from "../../engine/psyche";

const money = (n: number) => `¤${Math.round(n).toLocaleString()}`;
const cash = (n: number) => (c: Ctx) => (c.s.arcology.cash >= n ? null : `needs ${money(n)}`);
const skill = (id: string, n: number) => (c: Ctx) => (c.skill(id) >= n ? null : `needs ${id} ${n}`);
const secure = (n: number) => (c: Ctx) => (c.s.arcology.security >= n ? null : `needs security ${n}`);

function goodPiece(c: Ctx): boolean {
  const house = ownedAdults(c.s);
  const avg = house.length ? house.reduce((n, p) => n + read(p).devotion, 0) / house.length : 0;
  return c.flag("jour_charmed") ? avg > -25 : c.flag("jour_curated") ? avg > -10 : avg > 20;
}

/* ── the journalist ─────────────────────────────────────────────────────────────────────────── */

const journalist: ArcDef = {
  id: "journalist", title: "The Journalist", kind: "deck",
  cast: ["journalist"],
  when: (s) => s.arcology.week >= 4,
  start: "ask",
  beats: {
    ask: {
      title: "A request for an interview",
      text: (c) => `${c.full("journalist")} writes for the Kestrel Ledger, which every member of the Owners' Association reads over breakfast whether they'll admit it or not, and ${c.he("journalist")} wants a week inside ${c.arcology}, with the run of the floors and the facilities and, most of all, the household. "Warts and all," the email says, "because people want to know how it actually works," and you rather suspect it's the warts ${c.he("journalist")} is really after.

${c.He("journalist")}'s last piece was about an arcology in the Sahel, and its owner lost his seat on the Association about a month after it ran, which is the kind of thing you can't help noticing.`,
      options: [
        { id: "open", label: "Give them the full tour", note: "your household decides how it reads",
          run: (c) => { c.set("jour_open", true);
            return { text: `${c.n("journalist")} turns up with one bag and a recorder and asks, of all things, to sleep in the servants' quarters, and you let ${c.him("journalist")}, because saying no would look worse than saying yes. For a week ${c.he("journalist")} eats with your household and asks them the kind of questions you've never once thought to ask them yourself, and they answer, and you have no idea what they're saying.`, next: "piece", after: 2 }; } },
        { id: "curated", label: "Give them a tour you've arranged", need: skill("slaving", 25),
          run: (c) => { c.set("jour_curated", true); c.cash(-3000);
            return { text: `You pick the rooms and the women and the hours yourself, and you make sure the dormitories get new sheets and the arcade is closed for maintenance for the whole of the week, which costs a bit but seems well worth it. ${c.n("journalist")} obviously notices all of this, because nobody who writes for the Ledger is stupid, but doesn't say a word about it, and you can't quite decide whether that's a good sign or a bad one.`, next: "piece", after: 2 }; } },
        { id: "charm", label: (c) => `Have ${c.him("journalist")} to dinner first, and win ${c.him("journalist")} over`, need: skill("charisma", 35),
          run: (c) => { c.set("jour_open", true); c.set("jour_charmed", true); c.like("journalist", 25);
            return { text: `You give ${c.n("journalist")} dinner on the penthouse terrace before the tour starts, and you're very good company, the kind of good company that's hard work if you're doing it properly. By the second bottle ${c.he("journalist")}'s laughing at your stories, and by the end of the week ${c.he("journalist")} has stopped asking the questions that end careers and started asking the ones that make for a nice profile.`, next: "piece", after: 2 }; } },
        { id: "refuse", label: "Decline",
          run: (c) => { c.like("journalist", -10);
            return { text: `You decline, politely, and ${c.n("journalist")} goes off and writes the piece anyway, from the outside, using your delivery records and three former citizens who were only too happy to talk. It's unflattering and not especially accurate, though you doubt many of the Ledger's readers will care much about the second part.`, end: "you kept the journalist out" }; } },
        { id: "bribe", label: "Offer them money not to write about you", note: "¤10,000", need: cash(10000),
          run: (c) => { c.cash(-10000);
            if (c.skill("trading") >= 35) { c.like("journalist", 5); return { text: `${c.n("journalist")} takes it, which honestly surprises you a little, and goes off and writes about your neighbours instead.`, end: "you paid the journalist to look elsewhere" }; }
            c.rep(-300); c.standing(-2);
            return { text: `${c.n("journalist")} takes the money, and then prints the email you sent offering it, word for word, under a headline that is just your name and the word "BRIBE" in letters big enough to read from the far side of the concourse.`, end: "the journalist printed your bribe" }; } },
      ],
    },
    piece: {
      title: "The piece runs",
      text: (c) => {
        return goodPiece(c)
          ? `The Ledger runs it over three pages under the title "The Kind House", and ${c.n("journalist")} quotes your women by name, and what they say about you is good, some of it good in ways that genuinely surprise you, since you'd never have guessed they'd noticed those things at all.`
          : `The Ledger runs it over three pages under the title "Inventory", and ${c.n("journalist")} quotes your women by name, and what they say about you is brutal, the kind of brutal that people in the Association will be quoting back at you over dinner for months to come.`;
      },
      options: [
        { id: "thank", label: "Send a case of wine to the paper",
          show: (c) => goodPiece(c),
          run: (c) => { c.rep(500); c.standing(2); c.like("journalist", 15); c.hope(5);
            return { text: `Your household reads it on the dormitory screen, and some of them read it twice, slowly, as though they're checking it really says what it seems to say. Within the week prospective citizens are writing in to ask about apartments, which is the part the accountants like best.`, end: "the journalist wrote you a good piece" }; } },
        { id: "sue", label: "Sue the paper", note: "¤8,000", need: cash(8000),
          show: (c) => !goodPiece(c),
          run: (c) => { c.cash(-8000); c.rep(-100);
            return { text: `The suit keeps the story in the news for another month, which is exactly the opposite of what you wanted, and in the end you settle out of court and come out of the whole business looking worse than you did before you started it.`, end: "you sued over a bad piece and lost" }; } },
        { id: "punish", label: "Find out who talked, and deal with them",
          show: (c) => !goodPiece(c),
          pick: { label: "Who talked", filter: (p) => read(p).devotion < 20 },
          run: (c, p) => { if (!p) return { text: "" }; resolveAct(c.s, p, "discipline"); c.treat(p, "cruelty", 7, "punished for what she told the journalist"); c.household("coercion", 3, "saw what happened to the one who talked"); c.rep(-100);
            return { text: `You make an example of ${p.name} in front of the others, and it works, in the sense that nobody in your house is ever going to say a word to a journalist again. Somehow the Ledger finds out about it anyway and runs a follow-up, which you suppose was always going to happen.`, end: "you punished the one who talked" }; } },
        { id: "take", label: "Take the journalist", show: (c) => c.he("journalist") === "she", need: secure(45),
          run: (c) => { const p = c.addSlave({ seed: "journalist", name: c.full("journalist"), age: 33, quality: 0.4, how: "came to write about you and stayed as property", hostile: true }); c.npc("journalist").status = "owned"; c.npc("journalist").person = p.id; c.rep(-200); c.crime(2);
            return { text: `She's picked up on the concourse the night the piece runs, and officially she left on the evening ferry, which is what the ferry's manifest will say if anyone asks. Actually she's down in your cellblock, demanding a lawyer she's never going to get, and the Ledger will just have to find somebody else to write its features.`, end: "the journalist is yours now" }; } },
        { id: "shrug", label: "Let it go",
          run: (c) => { c.rep(-200);
            return { text: `It's in the news for a week and then everybody moves on to something else, though some of your citizens think a little less of you for it, and your slaves talk about it among themselves for a good while after.`, end: "you let the piece stand" }; } },
      ],
    },
  },
};

/* ── the preacher ───────────────────────────────────────────────────────────────────────────── */

const zealot: ArcDef = {
  id: "zealot", title: "The Preacher", kind: "deck",
  cast: ["zealot"],
  when: (s) => s.arcology.week >= 6 && s.arcology.population > 800,
  start: "sermon",
  beats: {
    sermon: {
      title: "A preacher on the lower levels",
      text: (c) => `${c.n("zealot")} preaches from an upturned crate by the water recyclers on the lower levels, down where the rent is cheapest, and he gets forty people a night now and seventy on Sundays, which is more than some of your bars manage.

He doesn't talk about God much, though; he talks about you instead, and about what's on your floors and what you pay for it, and what the people who live underneath all of it are worth to you, and the recording your security units brought back makes it very plain he's a good speaker.`,
      options: [
        { id: "listen", label: "Go and listen, in person",
          run: (c) => { c.set("zeal_met", true); c.like("zealot", 5);
            return { text: `You stand at the back in a plain coat, and ${c.n("zealot")} picks you out within a minute and doesn't even pause for breath. He says your name, and "welcome", and then preaches straight at you for a solid hour while the crowd keeps turning round to look, and afterwards, when they've all gone home, he asks if you'd like a cup of tea.`, next: "tea", after: 0 }; } },
        { id: "arrest", label: "Have him arrested for incitement", need: secure(40),
          run: (c) => { c.security(3); c.crime(4); c.standing(-1); c.set("zeal_martyr", true);
            return { text: `Four security units take him off his crate in front of seventy people, and nobody fights them, but everybody films it. By morning people have started leaving flowers on the empty crate, and they keep on coming all day.`, next: "martyr", after: 3 }; } },
        { id: "ignore", label: "Let him preach",
          run: (c) => { c.set("zeal_grows", true);
            return { text: `You let him preach, and by the end of the month it's a hundred and forty people on Sundays and somebody has painted one of his slogans across the brothel door in letters a foot high.`, next: "martyr", after: 4 }; } },
        { id: "buy", label: "Offer him a better crate", note: "¤5,000 a month to preach something else", need: cash(5000),
          run: (c) => { c.cash(-5000); c.set("zeal_bought", true);
            return { text: `He listens to the whole offer politely and then laughs. "I'll take the money," he says, "and I'll give it to the people downstairs, and I'll still say what I say," and he means every word of it, so now you're paying a man to stand on a crate and insult you.`, next: "martyr", after: 4 }; } },
      ],
    },
    tea: {
      title: "Tea with the preacher",
      text: (c) => `His room is about the size of a cupboard, and he makes tea on a camp stove and gives you the only cup, and drinks his own out of a jam jar without apologising for it.

"I don't want your building," he says, setting the jar down. "I want the people on the bottom floors to have one thing in their lives that isn't for sale, and if you give me that, I'll stop talking about yours."`,
      options: [
        { id: "chapel", label: "Build him a chapel on the lower levels", note: "¤12,000", need: cash(12000),
          run: (c) => { c.cash(-12000); c.prosperity(4); c.crime(-6); c.like("zealot", 30); c.npc("zealot").status = "ally";
            return { text: `It's a bare room with good light and nothing in it that anyone can buy, and he preaches there now, and he's noticeably less angry than he was. Crime from the lower levels goes down, and some of your women ask whether they might be allowed to go along on Sundays.`, end: "you built the preacher a chapel" }; } },
        { id: "refuse", label: "\"Everything's for sale. That's what a city is.\"",
          run: (c) => { c.like("zealot", -20); c.set("zeal_grows", true);
            return { text: `"Then I'll keep talking," he says, quite pleasantly, and pours you more tea as though the two of you had just been discussing the weather.`, next: "martyr", after: 4 }; } },
        { id: "free", label: "Offer to free one of your women if he'll stop",
          pick: { label: "Who goes free", filter: () => true },
          run: (c, p) => { if (!p) return { text: "" }; c.remove(p, "free", "freed as a gift to the preacher"); c.like("zealot", 25); c.hope(8); c.standing(2);
            return { text: `He's quiet for a long time, and then he stands up and shakes your hand. ${p.name} leaves the arcology with him, and he preaches about it that Sunday, and after that he never mentions you by name again, which was the bargain.`, end: "you freed a woman for the preacher" }; } },
      ],
    },
    martyr: {
      title: (c) => (c.flag("zeal_martyr") ? "The crate has flowers on it" : "The preacher's crowd"),
      text: (c) => c.flag("zeal_martyr")
        ? `${c.n("zealot")} is in your cells, and his people are out on the concourse every single night now, three hundred of them holding candles and not doing anything else at all, which is somehow worse. Your brothel's takings are down a third, and the Association has asked, very politely, what exactly you intend to do about it.`
        : `There are three hundred people on the concourse with candles, and ${c.n("zealot")} stands on his crate in the middle of them reading out the names of the women in your household, one after another. He has every single name right, and you'd very much like to know who gave them to him.`,
      options: [
        { id: "release", label: "Let him go, publicly",
          run: (c) => { c.standing(1); c.crime(-3); c.like("zealot", 15);
            return { text: `You open the cell yourself, with the cameras there to see it, and the crowd goes quiet when he walks out. To your surprise he thanks you, out loud, and then asks them all to go home, and most of them actually do.`, end: "you released the preacher" }; } },
        { id: "disperse", label: "Clear the concourse", need: secure(50),
          run: (c) => { c.crime(8); c.standing(-3); c.rep(200); c.prosperity(-5); c.household("coercion", 2, "the night the concourse was cleared");
            return { text: `It takes forty minutes, and there's blood on the tiles in the morning for the cleaners to deal with. The protests stop, but a good deal of the concourse's business stops right along with them, and it's slow to come back.`, end: "you cleared the preacher's crowd by force" }; } },
        { id: "exile", label: "Put him on a boat to somewhere else",
          run: (c) => { c.npc("zealot").status = "gone"; c.crime(2);
            return { text: `He goes without a fight, and on the gangplank he turns round and blesses the arcology, with his hand raised and everything, and you honestly can't tell whether he's being sarcastic or not.`, end: "you exiled the preacher" }; } },
      ],
    },
  },
};

/* ── the collector ──────────────────────────────────────────────────────────────────────────── */

const collector: ArcDef = {
  id: "collector", title: "The Collector", kind: "deck",
  cast: ["collector"],
  when: (s) => ownedAdults(s).length >= 3,
  subject: (s) => mostValuable(s),
  start: "offer",
  beats: {
    offer: {
      title: (c) => `${c.n("collector")} wants ${c.sn}`,
      text: (c) => `${c.full("collector")} owns a Klimt, a Fabergé egg and the last working Concorde, and now ${c.he("collector")} has seen ${c.sn} on your concourse and would very much like to add her to the list.

"Three times what she's worth," ${c.he("collector")} says, and writes the number on a card for you, ${money(valuePerson(c.s, c.subj!) * 3)}, "and I don't haggle, and I don't ask twice."

${c.sn} is in the room, and she heard the number, and she's very carefully not looking at either of you.`,
      options: [
        { id: "sell", label: "Sell her", note: (c) => `+${money(valuePerson(c.s, c.subj!) * 3)}`,
          run: (c) => { const v = Math.round(valuePerson(c.s, c.subj!) * 3); if (c.subj) c.remove(c.subj, "sold", `sold to ${c.full("collector")} for three times her price`, v); c.like("collector", 20); c.hope(-4);
            return { text: `She goes on ${c.n("collector")}'s jet the next morning, wearing a dress ${c.he("collector")} brought along specially for her, and the money clears before the plane has even landed.`, end: "you sold her to the collector" }; } },
        { id: "no", label: "\"She's not for sale.\"",
          run: (c) => { c.like("collector", -15); c.treat(c.subj, "recognition", 7, "you refused three times her price for her");
            return { text: `"Everything is," ${c.n("collector")} says, and puts the card back in ${c.his("collector")} pocket without any sign of hurry. ${c.sn} is grateful that you kept her, more grateful than she can easily say, and that night she comes to your room without being told to.`, next: "theft", after: 5 }; } },
        { id: "read", label: (c) => `Read ${c.n("collector")}, and name a price ${c.he("collector")} won't pay`, need: skill("insight", 35),
          run: (c) => { c.like("collector", -5); c.treat(c.subj, "recognition", 6, "you saw the collector off without selling her"); c.set("coll_read", true);
            return { text: `You've watched ${c.n("collector")} for ten minutes and you know exactly what ${c.he("collector")} is, the sort who only wants things because other people won't let them have them, so you name a number ten times hers, smiling, and ${c.he("collector")} hears it for what it is. "Another time," ${c.he("collector")} says, and that's that. ${c.He("collector")} doesn't come back, and ${c.sn}, who watched the whole thing, has been looking at you differently ever since.`, end: "you saw the collector off" }; } },
        { id: "ask", label: "Ask her whether she wants to go",
          run: (c) => { const wants = c.subj ? read(c.subj).devotion < 10 : false; c.set("coll_asked", true);
            if (wants && c.subj) { const v = Math.round(valuePerson(c.s, c.subj) * 3); c.remove(c.subj, "sold", `chose to go to ${c.full("collector")}`, v); c.like("collector", 10);
              return { text: `She doesn't hesitate for a second, but says "Yes" straight out, and ${c.n("collector")} pays on the spot, before you've had time to say anything at all.`, end: "she chose the collector over you" }; }
            c.treat(c.subj, "recognition", 9, "you asked her if she wanted to go, and she stayed"); c.like("collector", -10);
            return { text: `"No," she says, and then, turning to face ${c.n("collector")}, "No, thank you," as politely as anybody could ask. ${c.n("collector")} is clearly annoyed with you rather than with her, and makes no effort at all to hide it.`, next: "theft", after: 5 }; } },
      ],
    },
    theft: {
      title: "Somebody tried the lock",
      text: (c) => `${c.sn}'s door was forced at four in the morning, and by pure luck she was sleeping somewhere else that night.

Your security units found a professional's tools on the floor and a cleaning cart with a false bottom big enough to hold a person, and the cart, when the AI runs its tags, belongs to a contractor ${c.n("collector")} uses.`,
      options: [
        { id: "confront", label: "Confront the collector", need: skill("trading", 30),
          run: (c) => { c.like("collector", -10); c.cash(20000);
            return { text: `You send the tools back to ${c.n("collector")} in a gift box, with a ribbon on it, and ${c.he("collector")} sends back a cheque for twenty thousand with a note that just says *For the door.* Neither of you ever mentions it again, which suits you both perfectly well.`, end: "the collector paid for the door" }; } },
        { id: "scare", label: (c) => `Make sure ${c.n("collector")} never tries again`, need: skill("intimidation", 35),
          run: (c) => { c.like("collector", -25); c.treat(c.subj, "recognition", 4, "you frightened off the man who tried to take her");
            return { text: `You go to see ${c.n("collector")} yourself, with two security units and the contractor's tools, and you don't say very much, because you find you don't need to. When you leave, ${c.he("collector")} is sitting very still, and the contractor has left the Free Cities altogether.`, end: "you frightened the collector off" }; } },
        { id: "guard", label: "Put security units on her door", note: "¤4,000", need: cash(4000),
          run: (c) => { c.cash(-4000); c.security(4); c.treat(c.subj, "kindness", 3, "you put security units on her door");
            return { text: `There's a security unit on her door now, day and night, and she complains about it to anyone who'll listen, but you can tell she's glad of it.`, end: "you kept her from the collector" }; } },
        { id: "sell", label: "Sell her before they try again", note: (c) => `+${money(valuePerson(c.s, c.subj!) * 2)}`,
          run: (c) => { if (c.subj) c.remove(c.subj, "sold", `sold to ${c.full("collector")} after the attempt`, Math.round(valuePerson(c.s, c.subj) * 2)); c.hope(-6);
            return { text: `The collector knows you're worried now, so the price is lower than it was the first time, but she goes all the same, and she doesn't look back at the building as the car pulls away.`, end: "you sold her after the break-in" }; } },
      ],
    },
  },
};

/* ── the sister at the gate ─────────────────────────────────────────────────────────────────── */

const sister: ArcDef = {
  id: "sister", title: "The Sister", kind: "deck",
  cast: ["sister"],
  when: (s) => ownedAdults(s).length >= 2 && s.arcology.week >= 5,
  subject: (s) => ownedAdults(s).filter((p) => p.origin.acquired_how !== "born to it").sort((a, b) => a.economics.weeks_owned - b.economics.weeks_owned)[0],
  start: "gate",
  beats: {
    gate: {
      title: "A woman at the gate",
      text: (c) => `The arcology's systems flag a woman at the landward gate who's been standing in the rain since six o'clock asking for ${c.sn} by her full name.

The gate unit has logged what she told it, which is that she's the sister, that she came from ${c.subj ? fromOf(undefined, c.subj).replace(/,.*$/, "") : "somewhere"} on a refugee boat, and that she has a photograph she keeps holding up to its sensors.

On the camera, ${c.n("sister")} holds the photograph up to the lens, and it's two girls on a beach, squinting into the sun, and one of them is ${c.sn}.`,
      options: [
        { id: "meet", label: "Let them meet, for an hour",
          run: (c) => { c.treat(c.subj, "kindness", 8, "you let her sister in"); c.set("sis_met", true);
            return { text: `They're in the small lounge for an hour, and you don't listen at the door, though you're tempted. When it opens again ${c.sn} has been crying and ${c.n("sister")} looks very determined indeed, and she comes straight over to you and asks, "How much?"`, next: "price", after: 0 }; } },
        { id: "away", label: "Send her away",
          run: (c) => { c.treat(c.subj, "cruelty", 4, "her sister was sent away from the gate"); if (c.subj && c.s.memory[c.subj.id]) c.set("sis_sent", true);
            return { text: `The gate unit walks her back to the bus stop, and she goes without a fight, but she leaves the photograph tucked into its housing, and it comes up to you in the morning with the day's logs. ${c.sn} finds out soon enough, the way slaves always do find these things out, and she's devastated.`, end: "you sent the sister away" }; } },
        { id: "take", label: "Take her too", need: secure(35),
          run: (c) => { const p = c.addSlave({ seed: "sister", name: `${c.full("sister")}`, age: Math.max(18, (c.subj?.age ?? 24) + 2), nation: c.subj?.origin.nationality, quality: 0.3, how: `came to the gate looking for her sister, and was taken`, hostile: true }); c.npc("sister").status = "owned"; c.npc("sister").person = p.id; c.crime(2); c.treat(c.subj, "cruelty", 6, "her sister was taken at the gate");
            if (c.subj) { c.s.edges.push({ from: c.subj.id, to: p.id, warmth: 80, trust: 70, attraction: 0, power: 0, roles: ["sister"], weeks_known: 1000 }); c.s.edges.push({ from: p.id, to: c.subj.id, warmth: 85, trust: 75, attraction: 0, power: 0, roles: ["sister"], weeks_known: 1000 }); }
            return { text: `She's brought in out of the rain and doesn't understand what's happening until the collar's actually on, and then she understands all at once. They share a dormitory now, the two of them, and they both hate you with very much the same face.`, end: "you took the sister too" }; } },
      ],
    },
    price: {
      title: "\"How much?\"",
      text: (c) => `${c.n("sister")} has eleven thousand in a money belt, and she's sold a flat, a car and a wedding ring to get it together. ${c.sn} is worth ${money(valuePerson(c.s, c.subj!))} by the market's reckoning, and everybody in the room knows it.

They're both looking at you, and neither of them seems to be breathing very much.`,
      options: [
        { id: "sell", label: "Take what she has", note: "+¤11,000; she leaves with her sister",
          run: (c) => { c.cash(11000); if (c.subj) c.remove(c.subj, "free", "bought free by her sister"); c.hope(10); c.standing(1);
            return { text: `You count it, and it comes to eleven thousand and forty, so you give her back the forty. They walk out of the front of the building holding hands, and your whole household watches them go from the windows.`, end: "the sister bought her free" }; } },
        { id: "full", label: "Demand full price", note: "she can't pay it",
          run: (c) => { c.treat(c.subj, "cruelty", 5, "you wouldn't take what her sister had");
            return { text: `${c.n("sister")} goes white, and then red, and then she puts the money belt down on the table, "a deposit," she says, and walks out. She promises she'll be back with the rest, and from the way she says it you rather believe her.`, next: "back", after: 8 }; } },
        { id: "stay", label: "Offer the sister a job in the building instead",
          run: (c) => { c.set("sis_citizen", true); c.treat(c.subj, "kindness", 6, "her sister lives in the building now"); c.prosperity(1);
            return { text: `She takes a job in the laundry and a room on the ninth floor, and she visits every Sunday, and ${c.sn} is much happier for it, happier than you've ever seen her.`, end: "the sister stayed as a citizen" }; } },
      ],
    },
    back: {
      title: "The sister comes back",
      text: (c) => `${c.n("sister")} is back at the gate with twice as much money, a lawyer from Kestrel and, worst of all, a camera crew, who are already filming the gate and anyone who walks through it.`,
      options: [
        { id: "sell", label: "Sell her the freedom, on camera", run: (c) => { c.cash(22000); if (c.subj) c.remove(c.subj, "free", "bought free by her sister"); c.standing(1); c.hope(8);
          return { text: `You shake the sister's hand for the camera, and you look very generous on the evening news, and you're eleven thousand richer for it, which is the part you actually care about.`, end: "the sister bought her free, the second time" }; } },
        { id: "no", label: "Refuse, on camera", run: (c) => { c.rep(-300); c.standing(-2); c.treat(c.subj, "cruelty", 6, "you refused her sister twice");
          return { text: `It plays on every screen in the region by nightfall, and from now on everyone knows you as the owner who wouldn't sell a slave back to her own sister.`, end: "you refused the sister twice" }; } },
      ],
    },
  },
};

/* ── the plague ship ────────────────────────────────────────────────────────────────────────── */

const plague: ArcDef = {
  id: "plague", title: "The Plague Ship", kind: "deck",
  cast: ["doctor"],
  when: (s) => s.arcology.week >= 8,
  start: "dock",
  beats: {
    dock: {
      title: "A freighter asks to dock",
      text: (c) => `The *Marisol* has been refused at three ports already, and now she's asking for your berth. She has forty women in the hold bound for Doha, and some of them are sick with a fever and a cough, and nobody aboard seems at all sure what it is.

The ship's doctor, ${c.full("doctor")}, is on the radio. "I've got curatives for a week," ${c.he("doctor")} says, "and then I've got nothing. The captain wants to sell them cheap and go home, and I want somebody to let me treat them first."`,
      options: [
        { id: "buy", label: "Buy four of them cheap, as they are", note: "¤4,000; they may be sick", need: cash(4000),
          run: (c) => { c.cash(-4000);
            for (let i = 0; i < 4; i++) { const p = c.addSlave({ seed: `marisol${i}`, age: 19 + i * 3, quality: 0.2, how: "bought sick off the Marisol" }); p.health.illness = 2; p.health.health = -30; }
            c.set("plague_in", true);
            return { text: `They come up the gangway wrapped in blankets, and only two of them can walk on their own. You have four new slaves, and whatever it is they're sick with is now inside your arcology along with them.`, next: "spread", after: 2 }; } },
        { id: "berth", label: "Give the doctor a berth and a clinic", note: "¤6,000", need: cash(6000),
          run: (c) => { c.cash(-6000); c.like("doctor", 30); c.standing(1);
            return { text: `${c.n("doctor")} works three days straight without sleeping, and two of them die and thirty-eight don't, and when it's over ${c.he("doctor")} comes up to the penthouse still in ${c.his("doctor")} gloves and asks if you happen to need a doctor.`, next: "doctor", after: 0 }; } },
        { id: "refuse", label: "Refuse the berth",
          run: (c) => { c.standing(-1);
            return { text: `The *Marisol* turns south, and you can see her lights for an hour before they're gone. A month later you read that she was found drifting off Socotra with nobody left alive in the hold.`, end: "you turned the plague ship away" }; } },
      ],
    },
    spread: {
      title: "The cough",
      text: (c) => `Three of the household have the cough now, and the spa is full of them. The girls from the *Marisol* are recovering, all four of them, but the fever is doing to your own women exactly what it did to the others down in the hold.`,
      options: [
        { id: "treat", label: "Buy curatives for everyone", note: "¤8,000", need: cash(8000),
          run: (c) => { c.cash(-8000); for (const p of c.owned()) { p.health.illness = 0; p.health.health = clamp(p.health.health + 10, -100, 100); } c.household("kindness", 2, "you paid to treat everyone");
            return { text: `It's expensive, but within two weeks nobody in the building is coughing, and your slaves are grateful, in their way, that you paid to treat every one of them and not just the valuable ones.`, end: "you treated the whole house" }; } },
        { id: "quarantine", label: "Lock the sick ones in the cellblock",
          run: (c) => { for (const p of c.owned().slice(0, 3)) { p.health.health = clamp(p.health.health - 15, -100, 100); p.health.illness = 0; } c.household("cruelty", 2, "the sick were locked in the cells");
            return { text: `It works, eventually, though two of them never fully recover from it, and the rest resent the weeks they spent in the cells and say so to each other when they think you can't hear.`, end: "you quarantined the sick in the cells" }; } },
      ],
    },
    doctor: {
      title: (c) => `${c.n("doctor")}`,
      text: (c) => `"I'm done with ships," ${c.n("doctor")} says, "and I'd work for you, the clinic, rounds, whatever you've got. I want a salary, and I want you not to ask me to do anything I'd have to lie about afterwards, and honestly that's all."`,
      options: [
        { id: "hire", label: "Hire them", note: "−¤1,000 a week, and your people stay healthier",
          run: (c) => { c.npc("doctor").status = "ally"; c.set("has_doctor", true); for (const p of c.owned()) p.health.health = clamp(p.health.health + 12, -100, 100); c.s.player.skills.medicine = Math.min(100, (c.s.player.skills.medicine ?? 0) + 20); c.out.push("+20 medicine");
            return { text: `${c.He("doctor")} starts on Monday, and by Friday the clinic is cleaner than it's been since the building opened, and ${c.he("doctor")}'s already had an argument with your Madam and won it.`, end: "the ship's doctor works for you now" }; } },
        { id: "no", label: "\"I'll call you if I need you.\"",
          run: (c) => ({ text: `${c.n("doctor")} nods and leaves a card on the desk on the way out, and it has nothing on it but a phone number.`, end: "you let the doctor go" }) },
      ],
    },
  },
};

/* ── the fixer ──────────────────────────────────────────────────────────────────────────────── */

const fixer: ArcDef = {
  id: "fixer", title: "Crates", kind: "deck",
  cast: ["fixer"],
  when: (s) => s.arcology.week >= 5,
  start: "offer",
  beats: {
    offer: {
      title: "An offer for your warehouse space",
      text: (c) => `${c.full("fixer")} wears expensive shoes and cheap cologne, and wants to rent the empty half of your industrial level for cash, weekly, with no questions asked, though ${c.he("fixer")} won't say what's going to be in the crates.

"Machine parts," ${c.he("fixer")} says, and smiles in a way that makes quite sure you know ${c.he("fixer")}'s lying.`,
      options: [
        { id: "yes", label: "Take the money", note: "+¤6,000 now",
          run: (c) => { c.cash(6000); c.set("fixer_in", true); c.like("fixer", 10);
            return { text: `The crates come in at night on unmarked trucks, and the money comes on Mondays, in a gym bag, as regular as anything.`, next: "raid", after: 6 }; } },
        { id: "look", label: "Take it — and look in the crates", need: skill("hacking", 20),
          run: (c) => { c.cash(6000); c.set("fixer_in", true); c.set("fixer_knows", true);
            return { text: `It's guns, not many of them and none of them new, but guns all the same, with the serial numbers ground off and a delivery manifest for Ardent tucked in with them, so now at least you know what you're storing.`, next: "raid", after: 6 }; } },
        { id: "no", label: "Turn it down",
          run: (c) => ({ text: `${c.n("fixer")} shrugs and rents space in Kestrel instead, and every now and then you see ${c.his("fixer")} trucks going along the causeway.`, end: "you turned down the fixer" }) },
      ],
    },
    raid: {
      title: "Somebody's asking about the crates",
      text: (c) => `Ardent's owner has an envoy call on a Sunday, which is never a good sign. Someone has been arming dissidents on their lower levels, and the weapons came from your side of the water, so they'd like to inspect your industrial level, politely, and this week.`,
      options: [
        { id: "give", label: "Give them the fixer", run: (c) => { c.npc("fixer").status = "gone"; c.like("fixer", -60); c.rep(200); c.cash(-6000);
          return { text: `You hand over ${c.n("fixer")}'s name and the trucks' plates and the gym bags, and Ardent is very grateful. ${c.n("fixer")} disappears, and a few nights later somebody spray-paints RAT across your freight doors, which you suppose was to be expected.`, end: "you gave the fixer up" }; } },
        { id: "hide", label: "Move the crates before they come", need: skill("engineering", 25),
          run: (c) => { c.like("fixer", 20); c.cash(10000);
            return { text: `By the time Ardent's envoy comes round with her inspection drones the warehouse is full of genuine machine parts, and they go away disappointed. ${c.n("fixer")} sends you a crate of good wine and doubles the rent without being asked.`, end: "you kept the fixer's secret" }; } },
        { id: "sell", label: "Sell the guns to Ardent yourself", show: (c) => !!c.flag("fixer_knows"),
          run: (c) => { c.cash(25000); c.like("fixer", -80); c.npc("fixer").status = "gone";
            return { text: `Ardent pays well for the guns, and even better for the fixer's client list, and ${c.n("fixer")} learns about it from a newspaper like everybody else. You'd probably better watch your back for a while after that.`, end: "you sold the fixer's guns out from under them" }; } },
        { id: "refuse", label: "Refuse the inspection",
          run: (c) => { c.s.arcology.neighbours.forEach((n) => { if (n.name === "Ardent") n.attitude = clamp(n.attitude - 25, -100, 100); }); c.cash(6000);
            return { text: `Ardent's attitude to you drops off a cliff, and you'll be hearing about it at Association dinners for some time, but the money keeps coming on Mondays all the same.`, end: "you refused Ardent's inspectors" }; } },
      ],
    },
  },
};

/* ── the blackout ───────────────────────────────────────────────────────────────────────────── */

const blackout: ArcDef = {
  id: "blackout", title: "Blackout", kind: "deck",
  when: (s) => s.arcology.week >= 7 && ownedAdults(s).some((p) => p.bond.resentment > 30),
  subject: (s) => mostResentful(s),
  start: "dark",
  beats: {
    dark: {
      title: "The lights go out",
      text: (c) => `At eleven at night the whole building goes dark, every floor of it at once. The generators are supposed to catch in ninety seconds, but they don't, and the seconds just keep going.

In the dark the doors on the household floors all unlock, because that's what the fire code says they have to do when the power fails.

Then the arcology's systems flag movement on the service stairs, one person heading down, and a moment later a second alert comes up from the penthouse level, for somebody in the corridor right outside your room.`,
      options: [
        { id: "stairs", label: "Go after whoever's on the stairs",
          run: (c) => { c.set("bo_went", "stairs");
            return { text: `You take a torch and go down, and on the fourteenth-floor landing you find ${c.sn}, barefoot, with a stolen keycard and a bag she must have packed weeks ago. She doesn't try to run, and she doesn't seem to have anything left over to be frightened with.`, next: "caught", after: 0 }; } },
        { id: "corridor", label: "Stay and see who's in your corridor",
          run: (c) => { const who = closest(c.s); c.set("bo_went", "corridor"); if (who) c.set("bo_who", who.id);
            return { text: `It's ${who?.name ?? "one of them"}, sitting on the floor outside your door with her back against it. "I didn't want you to be on your own when it went dark," she says, a little embarrassed to have been found there. In the morning the stairwell sensors report a door propped open on the fourth floor, and ${c.sn} is gone.`, next: "gone", after: 0 }; } },
        { id: "lock", label: "Order the doors locked manually", need: secure(40),
          run: (c) => { c.security(2); c.household("coercion", 2, "locked in during the blackout");
            return { text: `Your security units go floor to floor with keys, and it takes them an hour, and the generators finally catch at half past midnight with every door in the house locked. On the fourteenth-floor landing they find a packed bag that nobody will admit to owning.`, end: "you locked the house down in the blackout" }; } },
      ],
    },
    caught: {
      title: (c) => `${c.sn} on the stairs`,
      text: (c) => `"I wasn't going to hurt anybody," she says, sitting on the step with the bag in her lap, "I was just going to go, that's all, I was only ever going to go."`,
      options: [
        { id: "let", label: "Step aside",
          run: (c) => { if (c.subj) c.remove(c.subj, "gone", "you let her go in the blackout"); c.hope(10); c.rumor("the owner let one of them walk out in the blackout", 1);
            return { text: `She doesn't believe you at first, and just stares. Then she runs down the stairs, and you hear the fire door at the bottom bang open, and that's the last you ever see of her, though your slaves talk about it for months.`, end: "you let her go" }; } },
        { id: "talk", label: "Talk her round, there on the stairs", need: skill("charisma", 40),
          run: (c) => { c.treat(c.subj, "promise_kept", 6, "talked round on the stairs in the blackout"); if (c.subj) c.subj.bond.hope = clamp(c.subj.bond.hope + 10, 0, 100);
            return { text: `You sit down on the step below her in the dark and talk, and you don't threaten her, you just talk about what she'd be running to and what you'd change if she stayed. It takes an hour, and at the end of it she walks back up beside you, and she isn't afraid of you any more, which you hadn't expected at all.`, end: "you talked her round on the stairs" }; } },
        { id: "back", label: "Take her back upstairs without a word",
          run: (c) => { c.treat(c.subj, "kindness", 3, "brought back without punishment");
            return { text: `You walk her back up fourteen floors in the dark, and neither of you says a word the whole way. She's at work the next morning as if nothing happened, and neither of you ever brings it up again.`, end: "you brought her back and said nothing" }; } },
        { id: "punish", label: "Make an example of her",
          run: (c) => { if (c.subj) { resolveAct(c.s, c.subj, "discipline"); c.subj.assignment = "be confined in the cellblock"; } c.treat(c.subj, "cruelty", 8, "caught running in the blackout"); c.household("coercion", 4, "saw what happened to the one who ran");
            return { text: `She's in the cellblock by morning, and you have your other slaves walk past her cell on the way to breakfast, every one of them, so that nobody misses the point.`, end: "you made an example of the one who ran" }; } },
      ],
    },
    gone: {
      title: (c) => `${c.sn} is gone`,
      text: (c) => `She got out through the fourth floor and onto a fishing boat, the harbourmaster thinks. The AI reports that she can be found, but it'll cost, and it has already put the sums on your screen.`,
      options: [
        { id: "hunt", label: "Hunt her down", note: "¤5,000", need: cash(5000),
          run: (c) => { c.cash(-5000); if (c.subj) c.subj.assignment = "be confined in the cellblock"; c.treat(c.subj, "cruelty", 7, "hunted down and brought back"); c.hope(-10);
            return { text: `They find her in a flat in Kestrel four days later and bring her back in the boot of a car, and all your slaves see her dragged back in through the front.`, end: "you hunted her down" }; } },
        { id: "let", label: "Let her go",
          run: (c) => { if (c.subj) c.remove(c.subj, "gone", "escaped in the blackout"); c.hope(6);
            const w = c.s.people[String(c.flag("bo_who"))]; c.treat(w, "recognition", 6, "she stayed outside your door in the dark");
            return { text: `You tell your security units to leave it be and let her go. ${w?.name ?? "The one who sat outside your door"} brings you coffee the next morning, and stays to drink it with you, and doesn't say anything about any of it.`, end: "you let the runaway go" }; } },
      ],
    },
  },
};

/* ── the auction ────────────────────────────────────────────────────────────────────────────── */

const auction: ArcDef = {
  id: "auction", title: "The Grand Exchange", kind: "deck",
  cast: ["auctioneer", "rival_owner"],
  when: (s) => s.arcology.week >= 10 && s.arcology.cash > 30000,
  start: "catalogue",
  beats: {
    catalogue: {
      title: "A lot in the catalogue",
      text: (c) => `The Grand Exchange's spring catalogue comes on real paper, which tells you what kind of buyers it expects. Lot one is a woman the catalogue doesn't bother to describe past her name, because everybody already knows it: she's a former prima ballerina of the Mariinsky, twenty-six, sold off by a bankrupt oligarch's estate.

${c.full("auctioneer")} calls you personally, which is a courtesy. "Reserve is forty thousand, and ${c.full("rival_owner")}'s bidding, so I thought you'd want to know."`,
      options: [
        { id: "go", label: "Go to the auction", run: () => ({ text: `You book a table near the front.`, next: "bid", after: 1 }) },
        { id: "private", label: "Try to buy her before the auction", note: "¤70,000", need: (c) => cash(70000)(c) ?? skill("trading", 45)(c),
          run: (c) => { c.cash(-70000); const p = c.addSlave({ seed: "ballerina", age: 26, quality: 1, nation: "Russian", how: "a former prima ballerina, bought privately before the Exchange" }); p.skills.entertainment = 95; p.fame.prestige = 2; p.fame.why = "danced at the Mariinsky"; c.like("auctioneer", 10); c.like("rival_owner", -15); c.rep(400);
            return { text: `The estate takes your offer the night before the sale, and ${p.name} arrives with two suitcases of practice clothes and asks, before anything else, where she can warm up.`, end: "you bought the ballerina before the auction" }; } },
        { id: "skip", label: "Not this year", run: () => ({ text: `You put the catalogue in a drawer.`, end: "you skipped the auction" }) },
      ],
    },
    bid: {
      title: "Lot one",
      text: (c) => `The room is full, and she's brought out in a plain grey leotard and stands perfectly still on the auction block, the way only a dancer can stand still.

It's at sixty thousand within a minute, and then it's just you and ${c.n("rival_owner")}, and ${c.he("rival_owner")} raises ${c.his("rival_owner")} paddle each time without once looking over at you.`,
      options: [
        { id: "win", label: "Keep bidding", note: "¤85,000", need: cash(85000),
          run: (c) => { c.cash(-85000); const p = c.addSlave({ seed: "ballerina", age: 26, quality: 1, nation: "Russian", how: "a former prima ballerina, won at the Grand Exchange" }); p.skills.entertainment = 95; p.fame.prestige = 2; p.fame.why = "danced at the Mariinsky"; c.like("rival_owner", -25); c.rep(800);
            return { text: `It goes at eighty-five thousand, and ${c.n("rival_owner")} puts ${c.his("rival_owner")} paddle down and gives you a slow, sarcastic round of applause that half the room ends up joining in with.`, end: "you won the ballerina at auction" }; } },
        { id: "drive", label: "Drive the price up and drop out", need: skill("trading", 35),
          run: (c) => { c.like("rival_owner", -20);
            return { text: `You take it to ninety and stop dead, and ${c.n("rival_owner")} pays ninety-five for her, and ${c.he("rival_owner")} knows exactly what you did, and knows that you know it too.`, end: "you made your rival overpay" }; } },
        { id: "let", label: "Let them have her",
          run: (c) => { c.like("rival_owner", 5);
            return { text: `${c.n("rival_owner")} wins her at seventy, and ${c.he("rival_owner")} smugly raises a glass to you across the room as she's led away, and you raise yours back, because there's not much else to be done.`, end: "your rival bought the ballerina" }; } },
      ],
    },
  },
};

/* ── the old flame ──────────────────────────────────────────────────────────────────────────── */

const flame: ArcDef = {
  id: "flame", title: "Someone From Before", kind: "deck",
  cast: ["flame"],
  when: (s) => s.arcology.week >= 12,
  start: "arrive",
  beats: {
    arrive: {
      title: (c) => `${c.n("flame")} is in the lobby`,
      text: (c) => `It's ${c.full("flame")}, of all people, and you haven't seen ${c.him("flame")} in eleven years. ${c.He("flame")}'s standing in your lobby gawking up at the atrium, with one small suitcase and a coat that's gone thin at the elbows.

"I heard you owned a city now," ${c.he("flame")} says, "and I didn't believe it, so I came to see for myself."`,
      options: [
        { id: "up", label: "Bring them up to the penthouse",
          run: (c) => { c.like("flame", 15);
            return { text: `${c.n("flame")} walks round the penthouse touching things, the way people do when they're working themselves up to something. "I'm in trouble," ${c.he("flame")} finally says, not quite looking at you. "Money, the kind with men attached to it, and I didn't know who else to come to."`, next: "trouble", after: 0 }; } },
        { id: "coffee", label: "Buy them coffee on the concourse and keep it short",
          run: (c) => ({ text: `You talk for twenty minutes, and ${c.n("flame")} laughs in the right places and doesn't ask for anything, and only afterwards do you realise ${c.he("flame")} came all this way to ask for something and lost ${c.his("flame")} nerve.`, end: "you kept your old flame at arm's length" }) },
      ],
    },
    trouble: {
      title: "Debts",
      text: (c) => `It's thirty thousand, owed to people in Kestrel who've started leaving notes under ${c.his("flame")} door. ${c.n("flame")} tells you the whole story, and you believe about two-thirds of it, which is roughly what you'd have expected.`,
      options: [
        { id: "pay", label: "Pay it", note: "¤30,000", need: cash(30000),
          run: (c) => { c.cash(-30000); c.like("flame", 40); c.npc("flame").status = "ally";
            return { text: `${c.n("flame")} cries, and then asks if ${c.he("flame")} can stay a few days. ${c.He("flame")} stays three weeks in the end, and leaves a grateful letter on your pillow on the way out.`, end: "you paid your old flame's debts" }; } },
        { id: "stay", label: "Offer them a room and a job instead",
          run: (c) => { c.like("flame", 20); c.npc("flame").status = "ally"; c.prosperity(1);
            return { text: `${c.He("flame")} takes the room, and the job turns out to be something ${c.he("flame")}'s actually good at, so by the end of the month ${c.he("flame")} is running your front of house, and the men from Kestrel never quite work up the nerve to come into your building.`, end: "your old flame works for you now" }; } },
        { id: "collar", label: "Buy the debt, and them with it", show: (c) => c.he("flame") === "she", need: cash(30000),
          run: (c) => { c.cash(-30000); const p = c.addSlave({ seed: "flame", name: c.full("flame"), age: 36, quality: 0.5, how: "an old flame, whose debt you bought, and her with it" }); c.npc("flame").status = "owned"; c.npc("flame").person = p.id; p.bond = { ...p.bond, bond: 20, resentment: 40 };
            return { text: `You buy the paper from the men in Kestrel and put it down in front of her, and she reads it twice before she understands what it means. "You were always like this," she says quietly, "and I just never had anything you wanted before."`, end: "your old flame wears your collar" }; } },
        { id: "no", label: "Send them away", run: (c) => { c.like("flame", -30);
          return { text: `${c.He("flame")} picks up the suitcase and leaves without arguing. A month later you hear that ${c.he("flame")} was found dead in the water near the Kestrel causeway, and nobody seems very interested in how.`, end: "you sent your old flame away" }; } },
      ],
    },
  },
};

export const DECK_ARCS: ArcDef[] = [journalist, zealot, collector, sister, plague, fixer, blackout, auction, flame];
