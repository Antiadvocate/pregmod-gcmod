/**
 * WORLD ARCS — crises the simulation starts when the world has gone far enough.
 *
 * Unlike the deck, nothing here is drawn at random. The weather, the climate, your pollution, the
 * economy and the regions your docks trade with decide when each of these begins (engine/world.ts
 * checks `when` every week). Choices set flags that later arcs and the world itself read: a sea wall
 * you built blunts the next storm, refugees you enslaved turn up in the Daughters of Liberty.
 */
import type { ArcDef, Ctx } from "../../engine/story";
import { ownedAdults } from "../../engine/story";
import { worldOf, worstRegion, seasonOf } from "../../engine/world";
import { resolveAct } from "../../engine/intimacy";
import { read } from "../../engine/obedience";
import { clamp } from "../../engine/psyche";

const money = (n: number) => `¤${Math.round(n).toLocaleString()}`;
const cash = (n: number) => (c: Ctx) => (c.s.arcology.cash >= n ? null : `needs ${money(n)}`);
const secure = (n: number) => (c: Ctx) => (c.s.arcology.security >= n ? null : `needs security ${n}`);
const pop = (c: Ctx, n: number) => {
  c.s.arcology.population = Math.max(200, Math.round(c.s.arcology.population + n));
  c.out.push(`${n >= 0 ? "+" : "−"}${Math.abs(Math.round(n)).toLocaleString()} citizens`);
};
const project = (c: Ctx, flag: string, what: string) => { c.set(flag, true); c.out.push(what); };
/** The region the crisis is about, remembered on the arc so every beat names the same place. */
const regionName = (c: Ctx, key: string) => String(c.flag(key) ?? "the Old World");
const household = (c: Ctx) => ownedAdults(c.s);

/* ── the storm ──────────────────────────────────────────────────────────────────────────────── */

const storm: ArcDef = {
  id: "w_storm", title: "Storm Season", kind: "world", repeat: 26,
  when: (s) => {
    const w = worldOf(s);
    const season = seasonOf(s.arcology.week);
    return w.forecast.some((f) => f.kind === "superstorm") || ((season === "autumn" || season === "summer") && w.strain > 30 && w.forecast.some((f) => f.kind === "storm"));
  },
  start: "warning",
  beats: {
    warning: {
      title: "A storm is coming",
      text: (c) => `The weather service has upgraded the system off the coast to a superstorm, and it's going to make landfall within two weeks with ${c.arcology} sitting squarely in its path.

Your engineers bring you the numbers, and the short of it is that the spire itself will stand, because it was built for exactly this, but the outer rings are another matter entirely. The housing blocks and the shops and the docks out there were all put up cheap and fast, and a direct hit will tear the cladding off them and flood the lower levels, and the citizens who live in them are watching the forecast and waiting to see what you're going to do about it.

${c.flag("sea_wall") ? "Your sea wall will take the worst of the surge, which is a comfort, and you're glad now of every penny it cost." : "There's no sea wall to speak of, so when the surge comes it'll come straight in."}${c.flag("shutters") ? " The storm shutters you had fitted last time are still up and waiting for it." : ""}`,
      options: [
        { id: "shutters", label: "Pay to shutter and brace the outer rings", note: "costs ¤15,000, and means much less damage", need: cash(15000), show: (c) => !c.flag("shutters"),
          run: (c) => { c.cash(-15000); project(c, "shutters", "the outer rings are storm-proofed for good"); c.standing(1);
            return { text: `Crews work round the clock fitting steel shutters over every window on the outer rings and bracing the dock cranes, and your citizens watch it going on outside their windows and feel a great deal better about living in your arcology.

The shutters stay up after the storm has passed, too, so that whenever the next one comes it'll find them already in place and waiting for it.`, next: "landfall", after: 1 }; } },
        { id: "slaves", label: "Put your slaves to work sandbagging the docks", note: "free, but hard on them",
          run: (c) => { for (const p of household(c)) { p.health.energy = clamp(p.health.energy - 25, 0, 100); } c.household("coercion", 2, "made to sandbag the docks before the storm"); c.set("storm_sandbags", true);
            return { text: `You turn out the whole household to fill and stack sandbags along the dock walls, and they work three days straight in the wind and the rain, soaked through and exhausted, while the citizens watch them from behind their windows.

By the end of it the walls are about as ready as they're ever going to be, and your slaves are so tired they're falling asleep wherever they happen to sit down.`, next: "landfall", after: 1 }; } },
        { id: "evacuate", label: "Evacuate the outer rings into the spire", note: "nobody minds, but it costs you rent and space",
          run: (c) => { c.cash(-4000); c.set("storm_evac", true); c.standing(2); c.hope(3);
            return { text: `You open up the spire's lower floors and tell the outer rings to come in, and thousands of citizens file into your atriums and corridors with their bags and their children and their pets and camp there, which costs you a week's rents and a great deal of cleaning afterwards.

But nobody on the outer rings is going to die in this storm, and every one of them knows exactly whom they have to thank for it.`, next: "landfall", after: 1 }; } },
        { id: "nothing", label: "Do nothing, because the spire will stand",
          run: (c) => { c.set("storm_nothing", true);
            return { text: `You tell your engineers that the spire will stand and the rest of it is insured, and word gets round the outer rings soon enough that you're not going to lift a finger, so the people who can afford to leave start packing.`, next: "landfall", after: 1 }; } },
      ],
    },
    landfall: {
      title: "Landfall",
      text: (c) => {
        const prepared = c.flag("shutters") || c.flag("sea_wall");
        return `The storm hits at night, and the wind is so loud even inside the spire that nobody sleeps, and by morning the outer rings look like a war zone. ${prepared ? "The shutters held on most of the blocks, though, and most of the damage is only cosmetic." : c.flag("storm_sandbags") ? "The sandbags kept the docks dry, but the housing blocks took a terrible beating." : "Whole walls of cladding have been torn off the housing blocks, the docks are flooded, and the shops on the commercial row are full of seawater."}

At dawn the arcology's systems flag two emergencies at once, because a section of the outer ring has collapsed with people trapped under it, and at the same time the docks are flooding and the warehouse holding this month's imports is going under.

Your crews and your security units can only be in one of those places, and the AI is waiting on you to say which one it's going to be.`;
      },
      options: [
        { id: "people", label: "Send everyone to dig out the trapped citizens",
          run: (c) => { const loss = c.flag("shutters") ? 3000 : 12000; c.cash(-loss); c.standing(3); c.rep(400); pop(c, -20);
            return { text: `Your crews dig for eleven hours and pull out forty-one people alive and nine dead, and the footage of your security units carrying children out of the rubble plays on every screen in the region.

Meanwhile the warehouse floods to the rafters, and ${money(loss)} of imports are ruined by the time anyone gets round to it.`, next: "aftermath", after: 1 }; } },
        { id: "cargo", label: "Save the warehouse, and let the trapped citizens wait",
          run: (c) => { c.standing(-3); c.rep(-300); pop(c, -60); c.rumor("the owner saved the cargo and left people to drown", -1);
            return { text: `Your crews save the imports, and by the time anyone gets round to the collapsed section it's far too late for most of the people under it, and sixty of them are dead.

The cargo is perfectly fine, and nobody in the outer rings is ever going to forget which of the two you chose.`, next: "aftermath", after: 1 }; } },
        { id: "slave_rescue", label: "Send your slaves into the rubble instead of your crews",
          pick: { label: "Who leads the rescue", filter: (p) => p.health.health > -10 },
          run: (c, p) => { if (!p) return { text: "" }; const brave = read(p).devotion > 30 || p.skills.combat > 30; c.cash(-3000);
            if (brave) { c.treat(p, "recognition", 9, "led the rescue after the storm"); p.fame.prestige = Math.max(p.fame.prestige, 1) as 1; p.fame.why = "dug citizens out of the rubble after the superstorm"; c.standing(3); c.rep(600);
              return { text: `${p.name} leads a team of your slaves into the collapsed section with shovels and their bare hands, and they work all day and pull thirty-eight people out alive, while your crews are busy saving the warehouse.

By evening ${p.name} is a hero on the outer rings, and citizens stop her in the corridors to thank her and press things into her hands, and it does wonders for her in a way nothing you've ever given her quite has.`, next: "aftermath", after: 1 }; }
            p.health.health = clamp(p.health.health - 30, -100, 100); p.health.injuries.push({ what: "crushed in the rubble after the storm", severity: "notable", week: c.week }); c.treat(p, "cruelty", 7, "sent into the rubble after the storm"); c.standing(-1);
            return { text: `${p.name} is terrified and has no idea what she's doing, and part of the rubble shifts while she's under it, so that she has to be pulled out with a crushed leg, and with nobody there who knows the work the rescue goes badly from start to finish.

Your crews do save the warehouse, at least, so the imports come through it all intact.`, next: "aftermath", after: 1 }; } },
      ],
    },
    aftermath: {
      title: "After the storm",
      text: (c) => `The storm has moved on up the coast, and the outer rings are being cleaned up while the insurers argue among themselves about who's going to pay for what.

${c.full("rival_owner")}'s arcology across the strait took a direct hit and is in far worse shape than yours, with half its housing blocks fit for nobody to live in and its owner suddenly short of cash. ${c.He("rival_owner")} has let it be known, very quietly, that some of ${c.his("rival_owner")} blocks might be for sale, and cheap, to the right buyer.

In the meantime the families who lost their homes in your own outer ring are sleeping on the floor of the atrium, waiting to hear what's going to become of them.`,
      options: [
        { id: "buy", label: "Buy a share of the neighbor's arcology while it's cheap", note: "¤25,000", need: cash(25000),
          run: (c) => { c.cash(-25000); const n = c.s.arcology.neighbours[0]; if (n) { n.ownership = clamp(n.ownership + 12, 0, 100); n.attitude = clamp(n.attitude - 15, -100, 100); } c.like("rival_owner", -20);
            return { text: `You buy up twelve percent of the damaged arcology for a fraction of what it was worth a month ago, and ${c.n("rival_owner")} signs the papers with a very sour expression indeed, and so now you're a significant shareholder in your own neighbor, which is going to make the dinners interesting.`, end: "you bought into your neighbor after the storm" }; } },
        { id: "rebuild", label: "Rebuild the outer ring properly, with a sea wall", note: "costs ¤30,000, and the next storm will do far less", need: cash(30000), show: (c) => !c.flag("sea_wall"),
          run: (c) => { c.cash(-30000); project(c, "sea_wall", "a sea wall now protects the arcology"); c.prosperity(4); c.standing(2);
            return { text: `You hire engineers to rebuild the outer ring to a higher standard and throw up a proper sea wall along the waterfront, and it's expensive and takes months, but once it's done ${c.arcology} will be able to shrug off the kind of storm that would flatten its neighbors.`, end: "you built a sea wall after the storm" }; } },
        { id: "families", label: "Let the homeless families sell themselves into slavery", note: "cheap slaves, and a lot of bitterness",
          run: (c) => { for (let i = 0; i < 2; i++) c.addSlave({ seed: `stormfam${c.week}:${i}`, age: 20 + i * 7, quality: 0, how: "sold herself into slavery after the superstorm took her home", hostile: i === 1 }); c.standing(-2); c.rumor("the owner is buying storm victims for next to nothing", -1);
            return { text: `You set up a table in the atrium where anyone who lost everything can sign themselves over in exchange for food and a bed, and a great many people walk past it without stopping, but two young women sit down and sign.

The rest of the outer ring watches the whole thing, and they'll remember for a long time that this was what you had to offer them.`, end: "you bought storm victims as slaves" }; } },
        { id: "shelter", label: "House the families at your own expense until they're back on their feet", note: "¤8,000", need: cash(8000),
          run: (c) => { c.cash(-8000); c.standing(3); c.hope(4); pop(c, 40);
            return { text: `You put the families up in empty apartments in the spire and feed them until their blocks are repaired, and it costs you, but word gets around, and before long people in other arcologies are asking about moving to ${c.arcology}.`, end: "you sheltered the storm's homeless" }; } },
      ],
    },
  },
};

/* ── the drought ────────────────────────────────────────────────────────────────────────────── */

const drought: ArcDef = {
  id: "w_drought", title: "The Dry Summer", kind: "world", repeat: 40,
  when: (s) => { const w = worldOf(s); return seasonOf(s.arcology.week) === "summer" && w.strain > 28 && w.weather.kind === "heatwave" && !s.story?.flags["desal"]; },
  // The slave the riot beat is about: the one most likely to give the water away.
  subject: (s) => ownedAdults(s).sort((a, b) => b.persona.conscience - a.persona.conscience)[0],
  start: "rationing",
  beats: {
    rationing: {
      title: "The reservoirs are low",
      text: (c) => `The heatwave has gone on long enough that ${c.arcology}'s reservoirs are down to a third, and the water barges that would normally top them up are being fought over by every arcology on the coast, so the price has tripled and is still climbing.

Your engineers reckon you've enough for about five weeks at the current rate, and although the citizens use most of it, your household gets through a surprising amount as well, because the dairy and the spa and the clinic all run on water, and ${household(c).length} slaves need to drink and to wash.`,
      options: [
        { id: "barges", label: "Outbid everyone for water barges", note: "¤18,000", need: cash(18000),
          run: (c) => { c.cash(-18000); c.set("drought_bought", true); c.like("rival_owner", -10);
            return { text: `You pay whatever it takes, and three barges that were headed for your neighbor's arcology turn round in the strait and dock at yours instead, so your reservoirs are topped up and ${c.n("rival_owner")}'s aren't, and ${c.he("rival_owner")} knows exactly why.`, next: "riot", after: 2 }; } },
        { id: "slaves", label: "Cut the household's water to the bare minimum",
          run: (c) => { for (const p of household(c)) { p.health.health = clamp(p.health.health - 6, -100, 100); p.health.energy = clamp(p.health.energy - 10, 0, 100); } c.household("cruelty", 3, "made to go without water in the heatwave"); c.set("drought_slaves", true);
            return { text: `Your slaves get one cup of water with each meal and a bucket to wash in once a week, and the dairy cows are the only ones in the whole household who get as much as they need, so that within days everyone else is irritable and headachy and filthy.

The citizens don't notice any difference at all, which was rather the whole point of it.`, next: "riot", after: 2 }; } },
        { id: "citizens", label: "Ration the citizens", note: "the household is spared, but the city isn't",
          run: (c) => { c.standing(-2); c.prosperity(-3); c.set("drought_citizens", true);
            return { text: `You put the whole arcology on water rationing, so the taps run two hours a day in the residential blocks and the fountains on the concourse are shut off, and the citizens grumble about it, and some of them start to notice that the fountains up in the penthouse are still running.`, next: "riot", after: 2 }; } },
      ],
    },
    riot: {
      title: "At the pumps",
      text: (c) => c.flag("drought_bought")
        ? `The water barges saved you, but the heat still hasn't broken, and across the strait ${c.n("rival_owner")}'s citizens are rioting over water, and some of them have taken to rowing across to your docks to buy it on the black market, and your security units are waiting on your orders about what's to be done with them.

And in the middle of all that, one of your slaves, ${c.sn}, has been caught selling water out of the dairy tanks to the people in the boats.`
        : `A crowd has gathered at the public pumps on the lower levels, and it's turning ugly, because someone has been spreading the story that the penthouse uses more water than the whole outer ring put together, which, if you're honest, isn't very far from the truth.

And right in the middle of it, your security units catch one of your own slaves, ${c.sn}, carrying buckets of water out of the dairy to the families waiting at the pumps.`,
      options: [
        { id: "punish", label: "Punish her publicly for stealing water",
          run: (c) => { if (c.subj) { resolveAct(c.s, c.subj, "discipline"); c.treat(c.subj, "cruelty", 8, "punished in public for giving water away"); } c.household("coercion", 3, "saw her punished for the water"); c.standing(-1); c.crime(-3);
            return { text: `You have ${c.sn} whipped at the pumps in front of the crowd as a thief, and the crowd goes quiet and breaks up and drifts away, and by dinner your slaves have all heard about it, and every one of them understands exactly what it means for them.`, next: "fix", after: 2 }; } },
        { id: "reward", label: "Let her keep doing it, officially",
          run: (c) => { c.treat(c.subj, "recognition", 8, "allowed to carry water to the families at the pumps"); c.cash(-3000); c.standing(3); c.crime(-2);
            return { text: `You order your security units to let her go, and then you make it official, so that ${c.sn} and two others carry water from the penthouse reserve down to the pumps every morning, and although it costs you, the crowd at the pumps breaks up and people on the lower levels start talking about you rather differently.`, next: "fix", after: 2 }; } },
        { id: "police", label: "Break up the crowd", need: secure(40),
          run: (c) => { c.security(2); c.standing(-3); c.crime(4); c.treat(c.subj, "coercion", 4, "caught stealing water");
            return { text: `Your security units clear the pumps with batons, and nobody dies, but plenty of people get hurt and the footage goes all round the arcology, and ${c.sn} is taken back upstairs and locked in her room for a week to think about it.`, next: "fix", after: 2 }; } },
      ],
    },
    fix: {
      title: "Water for good",
      text: (c) => `The heat finally breaks in late summer, and the rain fills the reservoirs back up, though everyone knows perfectly well it'll happen again next year, and the year after that, and worse each time.

${c.full("engineer")}, an engineer who builds desalination plants for arcologies up and down the coast, has sent you a proposal for a plant on your docks that would turn seawater into drinking water, and enough of it that ${c.arcology} would never need to bid for a water barge again.`,
      options: [
        { id: "build", label: "Build the desalination plant", note: "costs ¤35,000, and ends the water crises", need: cash(35000),
          run: (c) => { c.cash(-35000); project(c, "desal", "a desalination plant supplies the arcology's water"); c.like("engineer", 25); c.prosperity(5);
            return { text: `${c.n("engineer")} builds it in four months, and it's ugly and loud and eats a great deal of power, but it works, and the next time a heatwave comes ${c.arcology}'s taps keep running while all the arcologies around you are rationing.`, end: "you built a desalination plant" }; } },
        { id: "sell", label: "Build it, and sell water to your neighbors", note: "costs ¤45,000, and pays for itself every heatwave", need: cash(45000),
          run: (c) => { c.cash(-45000); project(c, "desal", "a desalination plant supplies the arcology's water"); c.set("water_seller", true); c.like("engineer", 30); c.prosperity(6); for (const n of c.s.arcology.neighbours) n.attitude = clamp(n.attitude + 8, -100, 100);
            return { text: `You have ${c.n("engineer")} build it twice as big as you need, so that next summer your neighbors will be buying their water from you, and you expect they'll be a great deal more polite to you about it.`, end: "you became the coast's water seller" }; } },
        { id: "skip", label: "Not worth it",
          run: () => ({ text: `You file the proposal away somewhere, since the reservoirs are full for now and next summer feels a long way off.`, end: "you didn't fix the water supply" }) },
      ],
    },
  },
};

/* ── the boats ──────────────────────────────────────────────────────────────────────────────── */

const boats: ArcDef = {
  id: "w_boats", title: "The Boats", kind: "world", repeat: 30,
  when: (s) => !!worstRegion(s, ["collapse", "war"]) && s.arcology.week >= 6,
  start: "flotilla",
  beats: {
    flotilla: {
      title: "A flotilla offshore",
      text: (c) => {
        const reg = worstRegion(c.s, ["collapse", "war"]);
        if (reg && !c.flag("boats_region")) c.set("boats_region", reg.name);
        const where = regionName(c, "boats_region");
        return `At dawn your harbor master counts more than two hundred boats anchored off ${c.arcology}, fishing boats and ferries and yachts and anything else that floats, every one of them packed with people fleeing ${where}, and the Free Cities to the north have already turned them away.

A woman rows over to your docks under a white sheet and says her name is ${c.full("refugee")} and that she speaks for the flotilla, which is about three thousand people with no food left between them and some of the children already sick.

"We'll work," she says, "we'll do anything you want, only we need somewhere to land."`;
      },
      options: [
        { id: "citizens", label: "Take them in as citizens", note: "a lot more people, and more crime at first",
          run: (c) => { pop(c, 1400); c.crime(8); c.standing(2); c.like("refugee", 30); c.set("boats_citizens", true); c.cash(-6000);
            return { text: `You let them land, and it takes three days to process them all, with the AI logging every name and your security units stretched thin the whole time, and you house them in the emptiest blocks of the outer ring and put them to work.

The first few weeks are rough, with crime going up and the established citizens complaining about it in the bars, but three thousand people who owe you everything they have is not at all a bad thing to have about the place.`, next: "settling", after: 3 }; } },
        { id: "enslave", label: "Take them in as slaves", note: "the whole flotilla goes to the pens",
          run: (c) => { c.set("boats_enslaved", true); c.like("refugee", -60); c.rep(-200); c.cash(30000);
            for (let i = 0; i < 3; i++) c.addSlave({ seed: `boat${c.week}:${i}`, age: 19 + i * 6, quality: 0.1 + i * 0.1, how: `came on the refugee boats from ${regionName(c, "boats_region")} and was enslaved on the dock`, hostile: true });
            c.addSlave({ seed: `boatleader${c.week}`, name: c.full("refugee"), age: 34, quality: 0.3, how: "spoke for the refugee flotilla, and was enslaved with the rest of them", hostile: true }); c.npc("refugee").status = "owned";
            c.rumor("the owner enslaved the whole refugee flotilla", -1);
            return { text: `You let them land, and your security units collar every one of them right there on the dock, and most are processed and sold on through the market for ${money(30000)} all told, while you keep the best few for yourself, and ${c.n("refugee")} along with them.

She doesn't fight when they put the collar on her; she just looks at you the whole time they're doing it. Back in ${regionName(c, "boats_region")}, the story of what happens to people who land at ${c.arcology} is going to be told for years.`, next: "echo", after: 5 }; } },
        { id: "some", label: "Take only the young women, and send the rest on",
          run: (c) => { c.set("boats_some", true); c.like("refugee", -30); c.rep(-100); c.standing(-1);
            for (let i = 0; i < 2; i++) c.addSlave({ seed: `boatgirl${c.week}:${i}`, age: 19 + i * 3, quality: 0.3, how: "was taken off the refugee boats while her family was sent on", hostile: i === 0 });
            return { text: `Your security units go from boat to boat taking off the young women, and you tell the rest of them to go and find somewhere else, and there's screaming on the dock as the families are pulled apart.

${c.n("refugee")} is still standing on the dock when the flotilla turns north again, and she stays there watching it go and makes no move to get back into her boat.`, next: "echo", after: 5 }; } },
        { id: "refuse", label: "Turn them away",
          run: (c) => { c.set("boats_refused", true); c.like("refugee", -40); for (const n of c.s.arcology.neighbours) n.attitude = clamp(n.attitude - 5, -100, 100);
            return { text: `Your harbor drones escort the flotilla back out to sea, and by nightfall it's gone south toward ${c.s.arcology.neighbours[0]?.name ?? "the next arcology down the coast"}, which will now have to deal with it instead, and your neighbors are not going to thank you for that.`, end: "you turned the refugee boats away" }; } },
      ],
    },
    settling: {
      title: "The new citizens",
      text: (c) => `Three weeks on, the refugees from ${regionName(c, "boats_region")} are settling into the outer ring, opening food stalls and repair shops and working the jobs your citizens won't touch, and between them they're pushing the crime rate up and the wages down.

${c.n("refugee")} comes to see you with two requests, which are a school for the refugees' children, and, on behalf of a group of the young women, whether they might sign on as indentured servants in your household for a year in exchange for money to send home to their families.`,
      options: [
        { id: "school", label: "Build the school", note: "¤8,000", need: cash(8000),
          run: (c) => { c.cash(-8000); c.like("refugee", 20); c.prosperity(4); c.crime(-4);
            return { text: `The school opens a month later in an old warehouse, and the refugee children stop running wild around the concourse, and their parents start to trust you, and crime in the outer ring begins to fall.`, end: "the refugees became citizens" }; } },
        { id: "indenture", label: "Take the young women as indentured servants",
          run: (c) => { for (let i = 0; i < 2; i++) { const p = c.addSlave({ seed: `boatind${c.week}:${i}`, age: 19 + i * 2, quality: 0.3, how: "signed a year's indenture to send money to her family", devoted: i === 0 }); p.status = "indentured"; p.indenture_weeks = 52; } c.like("refugee", 5);
            return { text: `Two young women sign year-long indentures and move into your household, nervous as cats, but they're here because they chose to be, and it shows in how hard they work.`, end: "refugees joined your household as indentured servants" }; } },
        { id: "both", label: "Both", need: cash(8000),
          run: (c) => { c.cash(-8000); c.like("refugee", 25); c.prosperity(4); for (let i = 0; i < 2; i++) { const p = c.addSlave({ seed: `boatind${c.week}:${i}`, age: 19 + i * 2, quality: 0.3, how: "signed a year's indenture to send money to her family", devoted: true }); p.status = "indentured"; p.indenture_weeks = 52; }
            return { text: `You give them the school and the indentures both, and ${c.n("refugee")} holds onto your hand for a long time when she shakes it, and the refugee quarter goes on to become one of the most loyal parts of your whole arcology.`, end: "the refugees became some of your most loyal citizens" }; } },
      ],
    },
    echo: {
      title: "Someone came looking",
      text: (c) => `A man has come over to ${c.arcology} on the ferry from ${regionName(c, "boats_region")} and has been asking questions on the docks about the boats that landed here, and showing people photographs.

Your security units are holding him in a back room now, and he's harmless enough on his own, but he's been talking to people on the concourse, and at least one of your slaves from the boats, ${household(c).find((p) => /refugee|boats/.test(p.origin.acquired_how))?.name ?? "one of the women"}, has heard that her brother is in the arcology looking for her.`,
      options: [
        { id: "sell", label: "Sell her back to him", note: "whatever he can pay",
          run: (c) => { const p = household(c).find((x) => /refugee|boats/.test(x.origin.acquired_how)); if (p) c.remove(p, "free", "bought back by her brother", 4000); c.hope(5);
            return { text: `He has four thousand, which he raised by selling everything he owned, and you take it, and she walks out of the arcology with him while the other women from the boats stand and watch her go.`, end: "a brother bought one of the boat women back" }; } },
        { id: "take", label: "Have him taken too", need: secure(35),
          run: (c) => { c.crime(2); c.set("liberty_recruits", true); c.rumor("people who come looking for the boat women disappear", -1);
            return { text: `He disappears from the back room that night, and you don't ask where he goes, and his photographs end up in a drawer somewhere.

Back in ${regionName(c, "boats_region")} his family waits for word that never comes, and after a while someone there starts writing letters to the sort of people who fight against the Free Cities.`, end: "the man who came looking disappeared" }; } },
        { id: "away", label: "Put him back on the ferry",
          run: (c) => { c.set("liberty_recruits", true);
            return { text: `You have him put back on the ferry with a warning, and he shouts the whole way down the dock, and you're left with the feeling that this isn't going to be the last you hear of the boats.`, end: "you sent the man looking for the boat women away" }; } },
      ],
    },
  },
};

/* ── the Daughters of Liberty ───────────────────────────────────────────────────────────────── */

function libertyReady(s: import("../../engine/types").SaveState): boolean {
  if (s.arcology.week < 14) return false;
  // With the main plot running, the Daughters of Liberty come through its chapters instead.
  if (s.story?.plot) return false;
  const st = s.story;
  const house = ownedAdults(s);
  const resent = house.length ? house.reduce((n, p) => n + p.bond.resentment, 0) / house.length : 0;
  return !!st?.flags["liberty_recruits"] || !!st?.flags["boats_enslaved"] || resent > 40 || s.arcology.crime > 45 || s.arcology.public_standing < -4 || s.arcology.week >= 34;
}

const liberty: ArcDef = {
  id: "w_liberty", title: "The Daughters of Liberty", kind: "world",
  when: libertyReady,
  cast: ["insurgent"],
  start: "leaflets",
  beats: {
    leaflets: {
      title: "Leaflets",
      text: (c) => `The arcology's systems flag a leaflet that turned up in the servants' laundry, and the AI puts a scan of it on your screen, cheaply printed, with a crude drawing of a broken collar on it and the words "THE DAUGHTERS OF LIBERTY — NO MORE MASTERS."

The Daughters of Liberty are an anti-slavery group from the Old World who've bombed slave markets in three Free Cities already, and they do their recruiting among slaves and among the poor. ${c.flag("boats_enslaved") ? "The AI's records suggest the flotilla you enslaved was what set it off, because some of the new slaves had family who went on to end up with the Daughters." : "The AI's records suggest they've been sitting quietly in the arcology for months, waiting for their moment."}

There are more of the leaflets in the dormitories, too, which means somebody in your own household is passing them around.`,
      options: [
        { id: "search", label: "Search the household and find out who", note: "everyone is questioned",
          run: (c) => { c.household("coercion", 3, "questioned about the Daughters of Liberty"); c.set("lib_searched", true); c.security(3);
            return { text: `Your security units take the dormitories apart and question every slave in them, and nobody admits to anything, but they're all frightened half to death by the end of it, and the leaflets stop turning up.

The AI's assessment, though, is that whoever it is has only gone quiet for a while, and you know well enough yourself that quiet is not at all the same thing as gone.`, next: "bomb", after: 3 }; } },
        { id: "watch", label: "Leave them in place and watch who picks them up", need: (c) => (c.skill("hacking") >= 20 || c.s.arcology.security >= 40 ? null : "needs hacking 20 or security 40"),
          run: (c) => { c.set("lib_watched", true); c.security(2);
            return { text: `You have cameras put into the laundry and the dormitories and let the leaflets go on circulating as if nobody had noticed, and within a week you know exactly which slave is passing them around and who it is she's been meeting on the lower levels.`, next: "bomb", after: 3 }; } },
        { id: "better", label: "Treat the household better, and give the Daughters nothing to recruit with", note: "¤5,000 a month in comforts",
          run: (c) => { c.cash(-5000); c.household("kindness", 5, "better food, better beds, more rest"); c.hope(8); c.set("lib_soft", true);
            return { text: `You order better food and new mattresses and an extra rest day for the whole household, and the slaves have no idea why it's happening, but they notice, and the leaflets start ending up in the trash rather than tucked away under pillows.`, next: "bomb", after: 4 }; } },
      ],
    },
    bomb: {
      title: "The bomb",
      text: (c) => `At noon on a busy market day a bomb goes off in ${c.s.arcology.facilities["arcade"]?.level ? "the corridor outside the arcade" : "the slave market on the commercial level"}, and it isn't a big one, but the concourse is packed, so four citizens are dead and twenty more are hurt and the market is wrecked.

The Daughters of Liberty claim it within the hour in a message broadcast on every screen in the arcology, read out by a woman in a mask who calls herself ${c.n("insurgent")}. "Every master is a target," she says, "and every slave in ${c.arcology} has sisters outside, and we are coming for you."

${c.flag("lib_watched") ? "Your cameras caught the slave who planted it, so you know who she is and exactly where she is right now." : c.flag("lib_soft") ? "Your own household is badly shaken, and several of your slaves come to you of their own accord to tell you they had nothing to do with it." : "The arcology's systems, when you ask, have no record at all of who planted it."}`,
      options: [
        { id: "crackdown", label: "Lock down the arcology and hunt them", need: secure(45),
          run: (c) => { c.security(5); c.crime(-8); c.standing(-2); c.prosperity(-3); c.set("lib_crackdown", true);
            return { text: `You close the arcology for three days while your security units go through it floor by floor, searching citizens in the street and arresting anyone who argues, and by the end of it you have eleven suspects in the cellblock and a very frightened population.

${c.n("insurgent")} isn't among the eleven, though, and wherever she's gone to ground, your units haven't found it.`, next: "cell", after: 2 }; } },
        { id: "arrest_slave", label: "Arrest the slave who planted it", show: (c) => !!c.flag("lib_watched"),
          pick: { label: "Who did the cameras catch", filter: (p) => read(p).devotion < 30 },
          run: (c, p) => { if (!p) return { text: "" }; p.assignment = "be confined in the cellblock"; c.treat(p, "cruelty", 10, "arrested for the Daughters of Liberty bombing"); c.set("lib_informant", p.id); c.security(4);
            return { text: `${p.name} is dragged out of the laundry and down to the cellblock, and she doesn't bother denying any of it, and after two days she tells you that the cell meets in a disused pump room down on the lower levels.`, next: "cell", after: 1 }; } },
        { id: "reward", label: "Offer a huge reward for information", note: "¤20,000", need: cash(20000),
          run: (c) => { c.cash(-20000); c.set("lib_reward", true); c.standing(1);
            return { text: `You put up twenty thousand for information, and within a week three citizens and one of your own slaves have come forward with the same address, which is a disused pump room down on the lower levels.`, next: "cell", after: 1 }; } },
        { id: "memorial", label: "Hold a memorial for the dead and keep your nerve",
          run: (c) => { c.standing(3); c.rep(300); c.cash(-3000);
            return { text: `You pay for the funerals and speak at the memorial on the concourse, and you keep the arcology open and round nobody up, so that your citizens, though they're frightened, find they're a good deal angrier with the Daughters than they are with you.`, next: "cell", after: 3 }; } },
      ],
    },
    cell: {
      title: (c) => `${c.n("insurgent")}`,
      text: (c) => `${c.flag("lib_informant") || c.flag("lib_reward") ? "You know where they are now," : "The arcology's systems finally find them after weeks of searching,"} and the Daughters' cell in ${c.arcology} turns out to be five people living in a disused pump room on the lower levels, three escaped slaves and a citizen who used to work the docks and their leader, ${c.full("insurgent")}.

She's in her thirties, with a scar across her throat and a slave brand on her shoulder that somebody once tried to burn off, because she was a slave in a Free City herself, once, before she got away.

Your security units have the pump room surrounded, and they're holding there until you give the order.`,
      options: [
        { id: "storm", label: "Storm it", need: secure(40),
          run: (c) => { c.security(3); c.crime(-10);
            if (c.s.arcology.security >= 60) { const p = c.addSlave({ seed: "insurgent", name: c.full("insurgent"), age: 34, quality: 0.5, how: "led the Daughters of Liberty in your arcology, and was captured", hostile: true }); c.npc("insurgent").status = "owned"; c.npc("insurgent").person = p.id; p.skills.combat = 60;
              return { text: `Your security units go in with gas and stun batons, and two of the Daughters die fighting, but ${c.n("insurgent")} is taken alive, bleeding from the head, and brought up to your office in cuffs.

She spits at you, and the collar goes on her all the same, and so the most wanted woman in the region is now a slave in your household, which is going to do your reputation no harm at all among the other owners.`, end: "you captured the leader of the Daughters of Liberty" }; }
            c.npc("insurgent").status = "gone"; c.standing(-1);
            return { text: `Your security units go in and it goes badly, because the Daughters set off a charge in the pump room that wrecks two of your units and kills all five of the insurgents with them, or at least everyone assumes it was all five, since nobody can identify what's left of ${c.n("insurgent")}.`, end: "the Daughters' cell was destroyed" }; } },
        { id: "talk", label: "Go in alone and talk to her",
          run: (c) => { c.like("insurgent", 20); c.set("lib_talked", true);
            const kind = household(c).reduce((n, p) => n + read(p).devotion, 0) / Math.max(1, household(c).length) > 30;
            if (kind) { c.npc("insurgent").status = "gone"; c.standing(2);
              return { text: `You walk into the pump room with your hands open, and ${c.n("insurgent")} keeps a gun on you the whole time you're talking, and what you tell her is to go and ask your slaves for herself what their lives are like.

So she does, talking to three of them over two days right under your security units' sensors, and at the end of it she takes her people and leaves ${c.arcology} on the evening ferry. "There are worse places than yours," she tells you on her way out, "and I'll be busy with those for a good while yet."`, end: "the Daughters of Liberty left your arcology alone" }; }
            c.household("coercion", 2, "the Daughters' leader walked out free");
            return { text: `You walk into the pump room and talk, and ${c.n("insurgent")} hears you out and then tells you that she's spoken to your slaves already and knows exactly what your house is like, and she lets you walk out again unharmed before she and her people vanish back into the lower levels.

The AI's assessment is that they'll be back, and that when they come it'll be for you.`, next: "strike", after: 6 }; } },
        { id: "wait", label: "Leave them be, and double the units on the penthouse",
          run: (c) => { c.security(4); c.cash(-6000);
            return { text: `You leave the pump room alone and double the security units around the penthouse instead, and for a while it feels almost like a truce, though the AI's threat reports keep reminding you that the Daughters have never once in their history kept one.`, next: "strike", after: 5 }; } },
      ],
    },
    strike: {
      title: "They come for you",
      text: (c) => `At three in the morning the lights in the penthouse go out, and your security units report shooting on the service stairs, because the Daughters of Liberty are in the building and they're coming up.

Your household is awake and panicking in the dormitories, and some of them are going to be offered their freedom tonight by women with guns, and you honestly don't know which of them will take it.`,
      options: [
        { id: "fight", label: "Hold the penthouse", note: (c) => `your security is ${Math.round(c.s.arcology.security)}, and your slaves' loyalty matters`,
          run: (c) => { const loyal = household(c).filter((p) => read(p).devotion > 25).length; const strength = c.s.arcology.security + loyal * 6 + (c.s.arcology.mercenaries.hired ? 30 : 0);
            if (strength >= 80) { c.npc("insurgent").status = "dead"; c.standing(3); c.rep(500); c.hope(-2);
              return { text: `The attack breaks on the stairs, where your security units hold, and some of your own slaves pile furniture against the service doors and refuse to open them, and ${c.n("insurgent")} is killed on the fourteenth floor landing.

In the morning you walk past the dormitories to see who stayed, and it turns out that almost every one of them did.`, end: "you beat off the Daughters' attack" }; }
            const lost = household(c).filter((p) => read(p).devotion < 10).slice(0, 3); for (const p of lost) c.remove(p, "gone", "escaped with the Daughters of Liberty"); c.cash(-15000); c.standing(-2);
            return { text: `You hold the penthouse, though only just, and by dawn the Daughters are gone, and so are ${lost.length ? lost.map((p) => p.name).join(", ") : "none of your slaves, somehow"}, and the service levels are wrecked from top to bottom.

${c.n("insurgent")} leaves a message on your desk for you to find, and all it says is, "They chose."`, end: "the Daughters freed some of your slaves" }; } },
        { id: "run", label: "Get to the panic room and let your security units deal with it",
          run: (c) => { const lost = household(c).filter((p) => read(p).devotion < 25).slice(0, 4); for (const p of lost) c.remove(p, "gone", "left with the Daughters of Liberty"); c.standing(-3);
            return { text: `You spend the night behind a steel door, and by the time your security units clear the building the Daughters have gone and taken ${lost.length} of your slaves with them, and by lunchtime everybody in the arcology knows you hid.`, end: "you hid while the Daughters raided your household" }; } },
      ],
    },
  },
};

/* ── plague ─────────────────────────────────────────────────────────────────────────────────── */

const plague: ArcDef = {
  id: "w_plague", title: "Fever", kind: "world", repeat: 40,
  when: (s) => !!worstRegion(s, ["plague"]) && (s.city?.routes.length ?? 0) > 0,
  cast: ["doctor"],
  start: "ship",
  beats: {
    ship: {
      title: "A quarantine request",
      text: (c) => {
        const reg = worstRegion(c.s, ["plague"]);
        if (reg && !c.flag("plague_region")) c.set("plague_region", reg.name);
        return `The fever in ${regionName(c, "plague_region")} has reached the coast, and every Free City is quarantining ships from there, and your harbor master has three of them sitting outside your breakwater, two freighters with your own cargo aboard and a hospital ship.

The freighters' crews look healthy enough, but nobody can really be sure of that, and the hospital ship is run by ${c.full("doctor")}, who says ${c.he("doctor")} has a treatment that works if it's given early and needs a port with a clinic in order to make more of it.`;
      },
      options: [
        { id: "quarantine", label: "Keep everything out, including your own cargo", note: "safe, but expensive",
          run: (c) => { c.cash(-8000); c.set("plague_sealed", true); c.like("doctor", -10);
            return { text: `You close the port, and your cargo sits offshore for three weeks while a good deal of it spoils in the holds, and ${c.n("doctor")}'s ship gives up on you and moves on to try its luck somewhere else.`, next: "outbreak", after: 3 }; } },
        { id: "cargo", label: "Let the freighters in, and keep the hospital ship out",
          run: (c) => { c.set("plague_in", true);
            return { text: `The freighters dock and unload, and their crews go ashore on the lower levels for the first time in a month to drink and whore, as crews do, while ${c.n("doctor")}'s ship turns round and moves on down the coast.`, next: "outbreak", after: 2 }; } },
        { id: "doctor", label: "Let the hospital ship in and give the doctor your clinic", need: (c) => (c.s.arcology.facilities["clinic"]?.level ? null : "needs a clinic"),
          run: (c) => { c.set("plague_doctor", true); c.like("doctor", 30); c.cash(-5000);
            return { text: `${c.n("doctor")} moves into your clinic with two nurses and a crate of equipment and sets about making the treatment, and you let the freighters in as well, on the understanding that they'll be under ${c.his("doctor")} supervision while they're here.`, next: "outbreak", after: 2 }; } },
      ],
    },
    outbreak: {
      title: "It's in the arcology",
      text: (c) => `${c.flag("plague_sealed") ? "For all your quarantine, the fever gets in anyway, most likely on some fishing boat," : "The fever is in the arcology now,"} and the first cases are down on the lower levels, and then before you know it it's in your own household, and ${household(c).slice(0, 2).map((p) => p.name).join(" and ") || "one of your slaves"} ${household(c).length > 1 ? "are" : "is"} burning up in the dormitory.

${c.flag("plague_doctor") ? `${c.n("doctor")} has enough treatment for about half the people who need it, and ${c.he("doctor")} wants you to tell ${c.him("doctor")} who gets it first.` : "Without any treatment, all anyone can do is shut the sick away from everyone else and hope for the best."}`,
      options: [
        { id: "household", label: "Your household first", show: (c) => !!c.flag("plague_doctor"),
          run: (c) => { for (const p of household(c)) p.health.illness = 0; c.household("kindness", 4, "treated for the fever before the citizens"); c.standing(-3); pop(c, -80);
            return { text: `Your slaves get the treatment first, and every one of them recovers, while the citizens on the lower levels hear all about it and eighty of them die waiting for their turn.`, next: "after", after: 3 }; } },
        { id: "citizens", label: "The citizens first", show: (c) => !!c.flag("plague_doctor"),
          run: (c) => { for (const p of household(c).slice(0, 2)) { p.health.illness = 3; p.health.health = clamp(p.health.health - 25, -100, 100); } c.standing(4); c.rep(400); pop(c, -15);
            return { text: `The treatment goes to the lower levels first, and the epidemic there is stopped within two weeks, and although two of your own slaves get very sick indeed waiting for their turn, they both pull through in the end.`, next: "after", after: 3 }; } },
        { id: "isolate", label: "Lock the sick slaves in the cellblock and seal the dormitory",
          run: (c) => { for (const p of household(c).slice(0, 2)) { p.health.health = clamp(p.health.health - 20, -100, 100); p.assignment = "be confined in the cellblock"; } c.household("cruelty", 3, "the sick were locked up during the fever"); pop(c, -120);
            return { text: `The sick are locked away and the rest of the household is sealed into the dormitory for two weeks, and the fever burns itself out eventually, though the lower levels, with nobody to seal them in, lose a hundred and twenty people before it does.`, next: "after", after: 3 }; } },
        { id: "buy_cure", label: "Buy treatment from an Old World pharmaceutical company", note: "¤20,000", need: cash(20000), show: (c) => !c.flag("plague_doctor"),
          run: (c) => { c.cash(-20000); for (const p of household(c)) p.health.illness = 0; c.standing(1); pop(c, -40);
            return { text: `You pay an Old World pharmaceutical company a fortune for a shipment of treatment, and it arrives by air and it works, so your household recovers and most of the citizens do too.`, next: "after", after: 3 }; } },
      ],
    },
    after: {
      title: "After the fever",
      text: (c) => `The fever has burned itself out in ${c.arcology} at last. ${c.flag("plague_doctor") ? `${c.n("doctor")} is packing up the clinic, though ${c.he("doctor")} mentions, a little too casually, that ${c.he("doctor")}'d be willing to stay on for a salary if you ever wanted a proper doctor about the place.` : "The dead have all been cremated and the lower levels have been scrubbed and disinfected from end to end."}

Your trade partners, meanwhile, are watching very carefully to see whether ${c.arcology} is safe to deal with again.`,
      options: [
        { id: "hire", label: "Hire the doctor", show: (c) => !!c.flag("plague_doctor"),
          run: (c) => { c.npc("doctor").status = "ally"; c.set("has_doctor", true); for (const p of household(c)) p.health.health = clamp(p.health.health + 10, -100, 100); c.s.player.skills.medicine = Math.min(100, (c.s.player.skills.medicine ?? 0) + 15); c.out.push("+15 medicine");
            return { text: `${c.n("doctor")} stays on, and within a month you can see the difference in your household, who are healthier and sleep better and complain a good deal less.`, end: "the fever doctor stayed on" }; } },
        { id: "reopen", label: "Reopen the port with a big trade fair", note: "¤6,000", need: cash(6000),
          run: (c) => { c.cash(-6000); c.prosperity(5); c.rep(300);
            return { text: `You throw a trade fair on the docks to show everyone that ${c.arcology} is open for business again, and it works, and the ships start coming back within the week.`, end: "you reopened the port after the fever" }; } },
        { id: "move_on", label: "Get back to business",
          run: () => ({ text: `You put the fever behind you and get on with things, and trade picks back up again, slowly, as people stop being afraid of your docks.`, end: "the fever passed" }) },
      ],
    },
  },
};

/* ── the crash ──────────────────────────────────────────────────────────────────────────────── */

const crash: ArcDef = {
  id: "w_crash", title: "The Crash", kind: "world", repeat: 40,
  when: (s) => worldOf(s).economy.phase === "crash",
  start: "panic",
  beats: {
    panic: {
      title: "The markets crash",
      text: (c) => `The Free Cities markets have crashed, because a big bank in one of the northern arcologies has failed and everyone is calling in their loans at once, so that credit has dried up overnight.

In ${c.arcology} you feel it straight away, with shops on the commercial row closing their shutters and citizens who lost their savings falling behind on their rent. ${c.s.arcology.loans.length ? "Your own lenders have written to warn you that they may call in your loans early, which is a letter nobody likes to get." : "You don't owe anybody a thing, which right now makes you one of the richest people on the coast."}`,
      options: [
        { id: "hoard", label: "Hold onto your cash and wait",
          run: (c) => { c.set("crash_hoard", true); c.prosperity(-4);
            return { text: `You sit on your cash and let the crash run its course, and the commercial row gets a little quieter every week while you wait to see who's left standing.`, next: "bargains", after: 2 }; } },
        { id: "rents", label: "Freeze rents for three months", note: "costs income, but buys loyalty",
          run: (c) => { c.cash(-10000); c.standing(3); c.hope(2); c.prosperity(2);
            return { text: `You freeze rents across the arcology, and it costs you, but the shops stay open and nobody gets evicted, and your citizens know perfectly well who it was that kept a roof over their heads.`, next: "bargains", after: 2 }; } },
        { id: "evict", label: "Evict anyone who can't pay",
          run: (c) => { c.cash(6000); c.standing(-3); pop(c, -300); c.crime(5); c.set("crash_evicted", true);
            return { text: `Your bailiffs clear out every tenant who's behind, and three hundred people are put out on the concourse with their belongings piled around them, and some of them leave the arcology, while the ones who stay on are very angry about it.`, next: "bargains", after: 2 }; } },
      ],
    },
    bargains: {
      title: "Everything is for sale",
      text: (c) => `Two weeks into the crash, everything in the Free Cities is up for sale at a fraction of what it's worth, and a bankrupt arcology owner up the coast is selling off his household at auction, and ${c.flag("crash_evicted") ? "some of the citizens you evicted are " : "some of your poorer citizens are "}offering to sign themselves into slavery to clear their debts, and on top of all that, shares in your own arcology are going cheap because the investors holding them need the cash.`,
      options: [
        { id: "shares", label: "Buy back your own arcology's shares", note: "¤30,000", need: cash(30000),
          run: (c) => { c.cash(-30000); c.s.arcology.ownership = clamp(c.s.arcology.ownership + 12, 0, 100); c.out.push("+12% ownership");
            return { text: `You buy up every share that comes onto the market, so that by the time the crash is over you own a much bigger piece of ${c.arcology} than you did when it started.`, next: "recovery", after: 4 }; } },
        { id: "auction", label: "Buy the bankrupt owner's best slaves", note: "¤18,000", need: cash(18000),
          run: (c) => { c.cash(-18000); for (let i = 0; i < 3; i++) { const p = c.addSlave({ seed: `crash${c.week}:${i}`, age: 21 + i * 4, quality: 0.7, how: "bought cheap at a bankruptcy auction during the crash" }); p.skills.whoring = 50 + i * 5; p.skills.entertainment = 45; }
            return { text: `You pick up three well-trained slaves for less than one of them would have cost you a month ago, while their old owner stands at the back of the room watching them go.`, next: "recovery", after: 4 }; } },
        { id: "debtors", label: "Take the debtors as indentured servants",
          run: (c) => { for (let i = 0; i < 2; i++) { const p = c.addSlave({ seed: `debtor${c.week}:${i}`, age: 24 + i * 9, quality: 0.2, how: "signed herself into indenture to pay her debts during the crash" }); p.status = "indentured"; p.indenture_weeks = 104; } c.standing(-1); pop(c, -2);
            return { text: `Two of your citizens sign two-year indentures to clear their debts, and they move out of their apartments and into your household that same afternoon, still dressed in the clothes they wore to work that morning.`, next: "recovery", after: 4 }; } },
      ],
    },
    recovery: {
      title: "The recovery",
      text: (c) => `The crash is easing at last, with credit flowing again and the shops on the commercial row opening back up, and the only real question left is who's going to come out of it stronger than they went in.`,
      options: [
        { id: "invest", label: "Invest in new businesses on the commercial row", note: "¤12,000", need: cash(12000),
          run: (c) => { c.cash(-12000); c.prosperity(8);
            return { text: `You put money into the businesses that survived, and by spring the commercial row is busier than it ever was before the crash.`, end: "you came out of the crash stronger" }; } },
        { id: "done", label: "Take stock and carry on",
          run: () => ({ text: `You weathered it, which is more than a good many owners up and down the coast can say.`, end: "you weathered the crash" }) },
      ],
    },
  },
};

/* ── war ────────────────────────────────────────────────────────────────────────────────────── */

const war: ArcDef = {
  id: "w_war", title: "The War", kind: "world", repeat: 36,
  when: (s) => !!worstRegion(s, ["war"]) && s.arcology.week >= 8,
  cast: ["general"],
  start: "captives",
  beats: {
    captives: {
      title: "Prisoners of war",
      text: (c) => {
        const reg = worstRegion(c.s, ["war"]);
        if (reg && !c.flag("war_region")) c.set("war_region", reg.name);
        return `The war in ${regionName(c, "war_region")} is filling up the slave markets, and a broker has come to ${c.arcology} with a whole shipload of prisoners of war, soldiers and officers' wives and a few nurses, sold off by whichever side won their last battle.

Quite separately, a general on one side of the war, ${c.full("general")}, has sent an envoy, because ${c.he("general")} wants to buy weapons and lease combat machines, and ${c.he("general")}'s paying in gold.`;
      },
      options: [
        { id: "buy", label: "Buy some of the captives", note: "costs ¤12,000 for strong, hostile slaves", need: cash(12000),
          run: (c) => { c.cash(-12000); for (let i = 0; i < 2; i++) { const p = c.addSlave({ seed: `pow${c.week}:${i}`, age: 22 + i * 5, quality: 0.3, how: `taken prisoner in the war in ${regionName(c, "war_region")} and sold`, hostile: true }); p.skills.combat = 45 + i * 10; p.body.muscle = 40; }
            return { text: `You pick out two women from the captives, a soldier and a sergeant, both of them strong and both of them furious, and they'll take a great deal of breaking, but once they're broken they'll make fine guards or pit fighters.`, next: "general", after: 2 }; } },
        { id: "arms", label: "Sell the general weapons", note: "brings in ¤25,000, but makes enemies", need: (c) => (c.s.arcology.policies["arms_trade"] || c.s.arcology.mercenaries.hired ? null : "needs the arms trade policy or leased combat machines"),
          run: (c) => { c.cash(25000); c.like("general", 25); c.set("war_armed", true); c.rep(-200);
            return { text: `You sell ${c.n("general")} two containers of rifles and ammunition through a middleman, and the gold arrives that same day, and sooner or later the other side of the war is going to find out who armed their enemy.`, next: "general", after: 2 }; } },
        { id: "neutral", label: "Stay out of it",
          run: () => ({ text: `You send the broker and the envoy away, because the war is a long way off and you'd very much like it to stay that way.`, next: "general", after: 3 }) },
      ],
    },
    general: {
      title: (c) => `${c.n("general")} wants more`,
      text: (c) => c.flag("war_armed")
        ? `${c.n("general")} won the battle your weapons were meant for, and now ${c.he("general")} wants more, which means another shipment and your leased combat machines on loan for a month, and in exchange ${c.he("general")}'s offering you the pick of the prisoners from the city ${c.he("general")} has just taken, the old governor's daughters among them.`
        : `${c.n("general")} has lost a battle and is on the run, and has turned up at your docks with a fortune in gold and a dozen bodyguards, asking you for asylum, while the other side is already demanding that you hand ${c.him("general")} over to them.`,
      options: [
        { id: "deal", label: "Take the deal", show: (c) => !!c.flag("war_armed"),
          run: (c) => { c.cash(20000); c.s.arcology.mercenaries.loyalty = clamp(c.s.arcology.mercenaries.loyalty - 10, 0, 100); for (let i = 0; i < 2; i++) c.addSlave({ seed: `governor${c.week}:${i}`, age: 19 + i * 2, quality: 0.8, how: `a governor's daughter, taken when ${regionName(c, "war_region")}'s capital fell`, hostile: true }); c.rep(-300);
            return { text: `The weapons ship out and two terrified young women ship in, the governor's daughters, well educated and very pretty and not in the least prepared for what's going to happen to them now.`, end: "you armed a warlord and took his prizes" }; } },
        { id: "no_more", label: "Refuse, because one shipment was enough", show: (c) => !!c.flag("war_armed"),
          run: (c) => { c.like("general", -20);
            return { text: `You tell ${c.n("general")} you're out, and ${c.he("general")} isn't at all happy about it, but ${c.he("general")} has a war to fight and can't spare the time or the men to do much about it.`, end: "you got out of the war trade" }; } },
        { id: "asylum", label: "Give the general asylum, and keep the gold", show: (c) => !c.flag("war_armed"),
          run: (c) => { c.cash(40000); c.like("general", 40); c.npc("general").status = "ally"; c.security(-5); c.rep(-100);
            return { text: `You take ${c.n("general")}'s gold and give ${c.him("general")} an apartment in the spire, and the other side sends threats, but they're far too busy fighting to do anything about them, so now you have a very rich and very grateful exile living in your building.`, end: "you gave a fallen general asylum" }; } },
        { id: "hand_over", label: "Hand the general over", show: (c) => !c.flag("war_armed"),
          run: (c) => { c.cash(15000); c.npc("general").status = "dead"; c.rep(200);
            return { text: `You hand ${c.n("general")} over to the other side's envoys at the docks and take their reward for it, and a week later ${c.he("general")} is shot, and the gold ${c.he("general")} brought with ${c.him("general")} somehow finds its way into your vaults without anyone ever asking after it.`, end: "you handed over a fallen general" }; } },
      ],
    },
  },
};

/* ── the rising water ───────────────────────────────────────────────────────────────────────── */

const flood: ArcDef = {
  id: "w_flood", title: "Rising Water", kind: "world",
  when: (s) => { const w = worldOf(s); return w.strain > 55 && ["storm", "superstorm"].includes(w.weather.kind) && !s.story?.flags["sea_wall"]; },
  cast: ["engineer"],
  start: "seep",
  beats: {
    seep: {
      title: "Seawater on the lower levels",
      text: (c) => `After the last storm the seawater never quite drained away, and there's a permanent inch of it on the lowest service level now, and your engineers tell you the sea has risen far enough that it's only going to get worse, so that within a couple of years the lower levels of the outer ring will be underwater at every high tide.

${c.full("engineer")}, who's been hired by half the arcologies on the coast, can build you a proper sea wall and pumping station, though it would be the biggest construction project ${c.arcology} has ever taken on.`,
      options: [
        { id: "wall", label: "Build the sea wall", note: "¤40,000", need: cash(40000),
          run: (c) => { c.cash(-40000); project(c, "sea_wall", "a sea wall now protects the arcology"); c.like("engineer", 30); c.prosperity(4);
            return { text: `${c.n("engineer")} starts work the next week, and it takes six months, and you'll be paying for it a good deal longer than that, but once it's done ${c.arcology} will stay dry while the arcologies around it are flooding.`, end: "you built a sea wall against the rising water" }; } },
        { id: "slaves", label: "Build it with slave labor", note: "costs ¤15,000, and your household does the work", need: cash(15000),
          run: (c) => { c.cash(-15000); project(c, "sea_wall", "a sea wall now protects the arcology"); for (const p of household(c)) { p.health.health = clamp(p.health.health - 12, -100, 100); p.health.energy = 10; } c.household("cruelty", 4, "made to build the sea wall"); c.like("engineer", 5);
            return { text: `${c.n("engineer")} designs it and your household builds it, hauling concrete for months in the wind and the cold, and by the end of it your slaves are exhausted and bruised all over, but the wall they built is as solid as any on the coast.`, end: "your slaves built the sea wall" }; } },
        { id: "abandon", label: "Abandon the lowest levels to the sea",
          run: (c) => { pop(c, -250); c.prosperity(-5); c.standing(-2);
            return { text: `You seal off the lowest levels of the outer ring and let the sea have them, and two hundred and fifty people have to find somewhere else to live, and most of them end up leaving the arcology altogether.`, end: "you let the sea have the lower levels" }; } },
      ],
    },
  },
};

/* ── the air ────────────────────────────────────────────────────────────────────────────────── */

const smog: ArcDef = {
  id: "w_smog", title: "The Air", kind: "world", repeat: 30,
  when: (s) => worldOf(s).pollution > 45 && !s.story?.flags["scrubbers"],
  start: "protest",
  beats: {
    protest: {
      title: "Citizens march on the Works",
      text: (c) => `The smog from your industrial blocks has been hanging over the lower levels for weeks, with the children coughing and the clinic full of asthma cases, and today a few hundred citizens are marching on the Works in masks, carrying signs they've made themselves.

Your foremen want to know whether they ought to shut the gates, and the AI has already put up a figure beside the request, showing you how much money the Works bring in.`,
      options: [
        { id: "scrubbers", label: "Fit air scrubbers to the Works", note: "costs ¤22,000, and pollution falls for good", need: cash(22000),
          run: (c) => { c.cash(-22000); project(c, "scrubbers", "air scrubbers cut your pollution"); const w = worldOf(c.s); w.pollution = Math.max(0, w.pollution - 25); c.standing(3);
            return { text: `You go out to the gates yourself and tell the marchers that scrubbers are going in, and they're installed within the month, and the air on the lower levels starts to clear.`, end: "you cleaned up the air" }; } },
        { id: "cut", label: "Cut production at the Works", note: "less income, but cleaner air",
          run: (c) => { const w = worldOf(c.s); w.pollution = Math.max(0, w.pollution - 20); c.prosperity(-3); c.standing(2); c.cash(-4000);
            return { text: `You cut the Works to half shifts, and the smog thins out and the marchers go home, and your industrial income drops by about as much as the AI's projections warned you it would.`, end: "you cut production at the Works" }; } },
        { id: "disperse", label: "Disperse the march", need: secure(35),
          run: (c) => { c.standing(-3); c.crime(3); c.security(2);
            return { text: `Your security units break up the march with batons and pepper spray, and the Works keep running, and the citizens keep coughing, only now they're angry as well.`, end: "you broke up the smog protest" }; } },
        { id: "masks", label: "Hand out free masks and change nothing", note: "¤2,000", need: cash(2000),
          run: (c) => { c.cash(-2000); c.standing(-1);
            return { text: `You hand out ten thousand masks, and the marchers take them, and they understand perfectly well what you're telling them by it.`, end: "you handed out masks" }; } },
      ],
    },
  },
};

export const WORLD_ARCS: ArcDef[] = [storm, drought, boats, liberty, plague, crash, war, flood, smog];

