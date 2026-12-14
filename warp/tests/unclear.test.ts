import { check } from "./harness";
import { unclearSlips, speakersOf, unnamedRefs, freeAddress } from "../src/engine/unclear";

// From a week-3 save: four citizens on a stairwell, all answering at once about things the owner
// had never heard of.
const stair = `Amélie takes her boots off the railing. "The revolt, Master. Up the coast. It was on the Switchboard feed this morning."

Bohdan stops the rebar. "It's just talk, sir. When the border shuts, the scrap stops coming in."

Nadia doesn't turn around. "Twelve hours on the pumps and the taps are a dribble, and the new ring's drawing off the mains."

Gabriel has stopped wiping. "They'll come for the slaves up the coast, Master."`;
check("everyone who speaks is counted", speakersOf(stair).join(",") === "Amélie,Bohdan,Nadia,Gabriel", speakersOf(stair));
check("things nobody has named are found", ["the Switchboard", "the border", "the pumps", "the taps", "the new ring", "the mains"].every((x) => unnamedRefs(stair, "").includes(x)), unnamedRefs(stair, ""));
const slips = unclearSlips(stair, "");
check("four at once goes back to be written again", slips.some((x) => /all answer at once/.test(x)));
check("and so does talk the owner can't follow, with the things named", slips.some((x) => /the pumps/.test(x) && /as if the owner already knew/.test(x)));
check("something already named in the scene needs no introduction", !unnamedRefs(`"The pumps are the mains below the fifth floor."`, "The water pumps under the new ring run the mains for the whole block.").length);
check("single quotes used for speech count as speech", unnamedRefs(`'They said it was a revolt, proper, up the coast,' Amélie says. 'Been on the pumps twelve hours and the new ring's got no water pressure.'`, "").includes("the pumps"));

// A woman talking to the owner about the two of them is left alone.
const chloe = `She clasps her hands behind her back. "Police officer, Master. In France, before. It doesn't count for much now, I know."`;
check("a plain reply about herself is left alone", unclearSlips(chloe, "Tell me your background please", 1).length === 0);
check("two people answering is fine", unclearSlips(`Ana looks up. "Yes, Master."\n\nBea nods. "Me too, Master."`, "", 2).length === 0);

// Citizens don't call him Master.
const free = freeAddress(stair, "Master", "he/him", ["Chloé"]);
check("on the street, Master becomes sir in what people say", !/Master/.test(free) && /"The revolt, sir\./.test(free) && /coast, sir\./.test(free), free);
check("but not when one of his own is speaking", freeAddress(`Chloé looks up. "Yes, Master."`, "Master", "he/him", ["Chloé"]).includes("Master"));

// Made up: pumps nobody has, on a stairwell where nothing said there were any.
{
  const given = "## THE CITY\nHalcyon, week 3. The border is closed and 893 people were turned away. The Osier Flats are flats in the residential district.";
  const pumps = `Nadia turns round. "Twelve hours on the pumps, and the taps are a dribble."`;
  check("something the writer wasn't given is called made up", unclearSlips(pumps, "", 1, given).some((x) => /Nothing in this arcology is the pumps/.test(x)), unclearSlips(pumps, "", 1, given));
  check("something it was given isn't", !unclearSlips(`Bohdan looks up. "The border's shut, sir, so nobody's getting in."`, "", 1, given).some((x) => /Nothing in this arcology/.test(x)));
}

// Naked is naked.
{
  const { newGame } = await import("../src/engine/state");
  const { continuitySlips } = await import("../src/engine/continuity");
  const s = newGame({ seed: "naked", starting_slaves: 1 } as never);
  const p = Object.values(s.people)[0];
  p.clothes = "no clothing" as never;
  const first = p.name.split(" ")[0];
  check("a naked woman in a blouse goes back to be written naked", continuitySlips(s, `"At the office they look at me, and I stand there in this washed-out blouse," she says.`, [p]).some((x) => /is naked/.test(x) && /blouse/.test(x)));
  check("and buttoning her blouse wrong is caught", continuitySlips(s, `She comes in with her blouse buttoned wrong.`, [p]).some((x) => /is naked/.test(x)));
  check("naked and written naked is fine", !continuitySlips(s, `${first} stands there naked with her arms folded.`, [p]).some((x) => /is naked/.test(x)));
  check("the owner's shirt isn't hers", !continuitySlips(s, `She takes your shirt off the chair.`, [p]).some((x) => /is naked/.test(x)));
  p.clothes = "a slave uniform" as never;
  check("dressed, her clothes are fine", !continuitySlips(s, `She smooths her skirt.`, [p]).some((x) => /is naked/.test(x)));
}
