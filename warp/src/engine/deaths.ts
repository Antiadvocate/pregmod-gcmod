/**
 * DEATHS — whoever a scene, an event or an order killed is dead. See deathsFrom.
 */
import type { SaveState } from "./types";
import { killHer } from "./execute";
import { sameName, settle } from "./fates";
import { isOwnerName } from "./you";
import { remember } from "./memory";

/**
 * SOMEBODY DIED IN THE SCENE. A shot fired in an event or a scene was written, summed up and put in
 * the record, and the servant it hit went on working, because only the button on her page could
 * kill one of yours, and an outsider was only settled if the scene happened to be closed through
 * the right reader. Now whoever the prose killed is dead, from wherever it was read: one of yours
 * goes off the roster the way killHer does it (in front of the others when they saw it), and
 * anybody else is settled as dead everywhere they're kept (engine/fates). Returns what happened, a
 * line each, for the record.
 */
export function deathsFrom(s: SaveState, dead: { who: string; how?: string }[], o: { seen?: boolean; why?: string } = {}): string[] {
  const out: string[] = [];
  for (const d of dead.slice(0, 6)) {
    const who = String(d?.who ?? "").trim();
    if (!who || isOwnerName(s, who)) continue;
    const how = String(d.how ?? o.why ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
    const mine = s.people[who] ?? Object.values(s.people).find((p) => sameName(`${p.name} ${p.surname ?? ""}`, who));
    if (mine) {
      if (mine.status === "dead") continue;
      if (mine.status !== "owned" && mine.status !== "indentured") {
        // Someone who was yours once and isn't now: dead all the same.
        mine.status = "dead"; mine.exit_week = s.arcology.week; mine.exit_note = how || "killed";
        out.push(`${mine.name} is dead`);
        continue;
      }
      const r = killHer(s, mine.id, o.seen ? "public" : "private", how || undefined);
      if (r.ok) {
        for (const h of Object.values(s.people)) if (h.id !== mine.id && (h.status === "owned" || h.status === "indentured") && s.memory[h.id])
          remember(s.memory[h.id], { content: `${mine.name} is dead: ${how || "the owner killed her"}`.replace(/\byou\b/gi, "the owner"), week: s.arcology.week, importance: 9, charge: "sharp" });
        out.push(`${mine.name} is dead`);
      }
      continue;
    }
    out.push(...settle(s, who, "dead", how || "killed in a scene").slice(0, 1));
  }
  return out;
}
