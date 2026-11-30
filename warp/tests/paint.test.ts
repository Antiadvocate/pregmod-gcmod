/**
 * THE PICTURE — the people in the action and nobody else, you in it when you're in it, and an
 * action the sampler can draw.
 */
import { check } from "./harness.ts";
import { newGame } from "../src/engine/state.ts";
import { thirdPerson, framePrompt, actLine, ownerSignature } from "../src/engine/portrait.ts";
import { guessFrame } from "../src/engine/paint.ts";

const s = newGame({ seed: "paint", starting_slaves: 3 });
s.player.pronouns = "he/him";
const [irina, thao, madison] = Object.values(s.people).filter((p) => p.status === "owned");
irina.name = "Irina"; thao.name = "Thao"; madison.name = "Madison";
s.scene.present = [madison.id, thao.id, irina.id];
s.scene.location = "the penthouse";

check("'you' becomes a person, verbs and all", thirdPerson("you soak her feet and rub lotion into your palms", s) === "the man soaks her feet and rubs lotion into his palms", thirdPerson("you soak her feet and rub lotion into your palms", s));
check("and the object 'you' too", /him/.test(thirdPerson("she presses her soles against you", s)));
check("an act reads as somebody doing it to her", /^The man soaks Irina's feet/.test(actLine(s, "pedicure", irina)), actLine(s, "pedicure", irina));

{
  const f = guessFrame(s, { prose: "", people: [irina.id], act: "pedicure", focus: irina.id });
  const sp = framePrompt(s, f);
  check("an act on her puts you and her in the frame, nobody else", f.you && f.people.length === 1 && f.people[0] === irina.id, f);
  check("the prompt describes you", /the man is a \d+-year-old/.test(sp.prompt), sp.prompt.slice(0, 300));
  check("and says how many people", /Exactly 2 people/.test(sp.prompt));
  check("and bars a crowd", /crowd/.test(sp.negative));
}

{
  const prose = `Irina's sitting on the low couch with her knees drawn up, and when you crouch and take her ankle she goes still. You pull her foot to your mouth and take her big toe in and suck it.\n\n"Oh. Fuck." Her toes curl against your tongue.`;
  const f = guessFrame(s, { prose, people: s.scene.present, focus: irina.id });
  check("a typed turn frames who it's about, not the whole room", f.people.length === 1 && f.people[0] === irina.id, f.people.map((id) => s.people[id].name));
  check("and you, when you're the one doing it", f.you);
  const sp = framePrompt(s, f);
  check("the others in the room stay out of the picture", !/Thao|Madison/.test(sp.prompt), sp.prompt);
}

{
  const prose = `Thao and Madison are on the couch, laughing at something on a phone. Neither of them looks up.`;
  const f = guessFrame(s, { prose, people: s.scene.present });
  check("when you're not in it, you're not drawn", !f.you && f.people.length === 2, f);
}

{
  s.player.pronouns = "she/her";
  check("a woman owner is drawn as a woman", /the woman/.test(ownerSignature(s, "natural").clause));
  s.player.pronouns = "he/him";
}

{
  // A woman with a cock is drawn with one, attached to her.
  const ana = Object.values(s.people).find((p) => p.status === "owned")!;
  ana.name = "Anastasia"; ana.pronouns = "she/her"; ana.body.dick = 4; ana.body.balls = 3;
  const sp = framePrompt(s, { people: [ana.id], you: true, action: "She sits back on the couch; the man kneels between her knees and licks her penis." });
  check("a futa slave's picture says she has a penis of her own", /futanari/.test(sp.prompt) && /penis/.test(sp.prompt), sp.prompt);
  ana.body.dick = 0; ana.body.balls = 0;
  check("and a woman without one isn't given one", !/penis|futanari/.test(framePrompt(s, { people: [ana.id], you: false, action: "She stretches." }).prompt));
}

{
  // What the scene did to her clothes wins over the outfit she was given.
  const her = Object.values(s.people).find((p) => p.status === "owned")!;
  her.clothes = "boyshorts";
  const before = framePrompt(s, { people: [her.id], you: false, action: "She sits back." }).prompt;
  const after = framePrompt(s, { people: [her.id], you: true, action: "She sits back.", wearing: { [her.id]: "boyshorts pulled down to her knees, otherwise naked", you: "combat trousers open, cock out, jacket still on" } }).prompt;
  check("her outfit is the default", /wearing boyshorts/.test(before));
  check("but what the scene did to it wins", /boyshorts pulled down to her knees/.test(after) && !/wearing boyshorts\b(?! pulled)/.test(after), after);
  check("and yours too, with what that bares", /combat trousers open/.test(after) && /penis/.test(after), after);
}

{
  const her = Object.values(s.people).find((p) => p.status === "owned")!;
  her.pronouns = "she/her"; her.body.dick = 4; her.body.balls = 3; her.clothes = "no clothing";
  const { shownAnatomy } = await import("../src/engine/portrait.ts");
  check("make her real says what she has between her legs", /futanari/.test(shownAnatomy(her, "natural")) && /penis/.test(shownAnatomy(her, "natural")));
  her.body.dick = 0; her.body.balls = 0;
  check("and says nothing extra for a woman without one", !/penis/.test(shownAnatomy(her, "natural")));
}

{
  const { anatomyClause } = await import("../src/engine/portrait.ts");
  const a = anatomyClause({ dick: 4, balls: 3, vagina: 1 }, true, "natural", true);
  check("her size is said in real numbers, with her balls", /20 cm \(8 inches\)/.test(a) && /balls/.test(a) && /erect/.test(a), a);
  check("and soft, it hangs", /hanging down/.test(anatomyClause({ dick: 4, balls: 3, vagina: 1 }, true, "natural", false)));
}
