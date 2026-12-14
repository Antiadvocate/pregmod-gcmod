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
