import type { Person, SaveState } from "./types";
import { playerBody } from "./you";
import { erection } from "./genitals";

export type Direction = "receive" | "ride" | "strap";

export function actDirection(id: string): Direction | undefined {
  switch (id) {
    case "ride her": return "ride";
    case "penetrative": case "breed her back": return "receive";
    case "peg you": return "strap";
  }
}

// Only direct requests in a two-person scene. Never infer direction from gender or rank.
export function requestedDirection(text: string, prior?: Direction): Direction | undefined {
  const t = text.toLowerCase().replace(/[’]/g, "'").replace(/[*.!?,“”"]/g, " ").replace(/\s+/g, " ").trim();
  if (/^(?:please )?(?:keep going|continue|go on|again|more|don't stop|faster|slower|harder)(?: please)?$/.test(t)) return prior;
  if (/\b(?:fuck me (?:over|up|sideways)|he|him|them|someone|nobody|wouldn\x27t|didn\x27t|doesn\x27t|stop|never|no|not|don't|won't|can't|if|instead|fuck her|penetrate her|i fuck you|i penetrate you)\b/.test(t)) return;
  if (/\b(?:ride (?:her|your) (?:cock|dick|penis)|i ride her)\b/.test(t)) return "ride";
  if (/\b(?:peg me|she pegs me)\b/.test(t)) return "strap";
  if (/\b(?:(?:fuck|breed|penetrate) me|she (?:fucks|breeds|penetrates) me|(?:her|your) (?:cock|penis|dick) (?:in|inside|into) (?:me|my (?:ass|anus|vagina|pussy)))\b/.test(t)) return "receive";
}

export function directionLine(s: SaveState, p: Person, d?: Direction): string {
  if (!d || p.age < 18) return "";
  const via = d === "strap" ? "a strap-on" : "her own penis";
  const blocked = d !== "strap" && ["none", "soft"].includes(erection(p));
  const anatomy = playerBody(s).vagina === null ? " The player has no vagina. For intercourse the receiving route is anal." : "";
  return 'WHO DOES WHAT. In narration "you" means the PLAYER. ' + p.name + " is the penetrating partner using " + via + ". The PLAYER receives throughout." + anatomy
    + (d === "ride" ? " The player controls movement while receiving." : "")
    + (blocked ? " Her current physical state prevents this. Keep it a request only." : "")
    + " Preserve these roles regardless of pronouns, anatomy of the other partner, status or prior scenes. A request does not establish consent or completion.";
}

// Check narration only. Dialogue reverses the meaning of "you".
export function reversed(text: string, d?: Direction): boolean {
  if (!d) return false;
  const narration = text.replace(/["“][^"”]*["”]/g, " ");
  return /\b(?:you (?:fuck|penetrate|enter|breed|slide into|push into|thrust into|sink into) her|you(?:'re| are) (?:fucking|penetrating|inside) her|she rides (?:you|your (?:cock|dick|penis))|she (?:takes|guides|slides) your (?:cock|dick|penis) (?:into|inside) her(?:self)?|you (?:drive|push|thrust|slide) (?:yourself |deep )?into her|your (?:cock|dick|penis) (?:is |slides |pushes |sinks |goes )?(?:inside|into|in) her|you (?:slide|push|thrust|sink|put) your (?:cock|dick|penis) (?:inside|into|in) her)\b/i.test(narration);
}
