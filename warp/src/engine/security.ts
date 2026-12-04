/**
 * SECURITY — crime, the neighbours, and the week the arcology stops being yours.
 *
 * Two pressures, kept separate because they have different cures. CRIME is the citizens: it rises
 * with poverty and falls with watch, and it costs you money and prosperity. UNREST is your own
 * household: it rises with resentment and with people who have nothing left to lose. Watch doesn't
 * change how they feel, so only treatment brings the number down. But it changes what they dare:
 * with a devoted bodyguard, full surveillance and real security, the angriest slave in the house
 * keeps her head down, and the one who runs is brought back. Unrest at 100 under a full lid is a
 * house that hates you and does nothing about it. Take the lid off and it all comes out at once.
 */
import { skill } from "./player";
import type { Person, ReportLine, SaveState } from "./types";
import { clamp, shove } from "./psyche";
import { read } from "./obedience";
import { guardStrength } from "./managers";
import { startRumor } from "./social";
import { rng } from "./rng";

export interface SecurityWeek { lines: ReportLine[]; cash: number }

/** 0–100. What your own household is carrying that you have not answered. */
export function unrest(s: SaveState): number {
  const household = Object.values(s.people).filter((p) => p.status === "owned" || p.status === "indentured");
  if (!household.length) return 0;
  let n = 0;
  for (const p of household) {
    const r = read(p, s.memory[p.id]);
    n += p.bond.resentment * 0.6 + r.flight_risk * 40 - p.bond.hope * 0.25 - Math.max(0, r.devotion) * 0.15;
  }
  return clamp(n / household.length, 0, 100);
}

/** How hard the house is held down: the security level, a devoted bodyguard, mercenaries, and
 *  cameras in every corridor. */
export function control(s: SaveState): number {
  const arc = s.arcology;
  return arc.security / 50 + guardStrength(s) + (arc.mercenaries.hired ? arc.mercenaries.strength / 40 : 0) + (arc.policies?.["surveillance"] ? 1 : 0);
}

/** How much of the unrest that would come out, force and fear keep in: 0 to 1. At 0.9 or more it's
 *  a full lid, and nobody dares. Maximum security with cameras is about that, and so is a devoted
 *  armed bodyguard with cameras. So is a household that's terrified of you: a woman at fear 100 who
 *  watched you shoot a man for touching her doesn't run, whatever she thinks of you, and the game
 *  used to count only the guards and treat her as a riot waiting to happen. */
export function heldDown(s: SaveState): number {
  const mine = Object.values(s.people).filter((p) => p.status === "owned" || p.status === "indentured");
  const dread = mine.length ? mine.reduce((n, p) => n + clamp((p.bond.fear - 40) / 60, 0, 1), 0) / mine.length : 0;
  return clamp(control(s) / 3 + dread * 0.6, 0, 1);
}

/** For the report: the unrest, and what's keeping it from coming out, or not. */
export function unrestLine(s: SaveState, u = unrest(s)): string {
  const held = heldDown(s);
  if (held >= 0.9) return `Unrest in the household is sitting at ${Math.round(u)}, which is a polite way of saying they hate it here, and it doesn't much matter, because between the guards, the cameras and how frightened of you they all are, nobody is going to do a thing about it except carry it around with them, and it only comes out if you ever let go of the leash.`;
  if (held >= 0.45) return `Unrest in the household is at ${Math.round(u)}, and you're holding most of it down but not quite all of it, so somebody might yet try something; more guards, cameras in the corridors, a bodyguard who'd die for you or simply more reason to be afraid of you would close the gap, and so would less reason to hate you, if you happened to care which.`;
  return `Unrest in the household is at ${Math.round(u)}, and there isn't much standing between that and somebody doing something about it, whether that's running, refusing you in front of the others or something worse, so either hold it down with force and fear or take the heat out of it by treating them better, whichever suits you.`;
}

export function tickSecurity(s: SaveState): SecurityWeek {
  const arc = s.arcology;
  const r = rng(`security:${arc.week}`);
  const lines: ReportLine[] = [];
  let cash = 0;

  const defence = control(s);
  const held = heldDown(s);

  /* ── crime ─────────────────────────────────────────────────────────────────────────────────── */
  if (arc.crime > 45 && r.chance(clamp((arc.crime - 45) / 90, 0, 0.5))) {
    const loss = Math.round((arc.crime * 60) / Math.max(0.4, defence));
    cash -= loss;
    lines.push({ tone: "bad", weight: 8, text: `Thieves hit the industrial level and took ¤${loss.toLocaleString()}. ${defence < 1 ? "There was nobody there to stop them." : "Your security got most of it back."}` });
    arc.prosperity = clamp(arc.prosperity - 2, 0, 200);
  }

  /* ── unrest, which is a different problem ──────────────────────────────────────────────────── */
  const u = unrest(s);
  if (u > 55) {
    const household = Object.values(s.people).filter((p) => p.status === "owned");
    // The angriest person in the house does something about it.
    const worst = household
      .map((p) => ({ p, r: read(p, s.memory[p.id]) }))
      .sort((a, b) => b.p.bond.resentment - a.p.bond.resentment)[0];
    // Watch doesn't change how she feels, but it changes whether she dares.
    if (worst && held < 0.9 && r.chance(clamp((u - 55) / 70, 0, 0.55) * (1 - held))) {
      if (worst.r.flight_risk > 0.5 && r.chance(0.5)) {
        const caught = r.chance(clamp(0.35 + defence * 0.2, 0, 0.9));
        if (caught) {
          worst.p.bond.fear = clamp(worst.p.bond.fear + 25, 0, 100);
          shove(worst.p.psyche, -2.5, { hard: true });
          lines.push({ person: worst.p.id, tone: "warning", weight: 9, text: `${worst.p.name} ran away, and was caught and brought back on Thursday.` });
          startRumor(s, `${worst.p.name} ran and they caught her`, { about: worst.p.id, salience: 8 });
        } else {
          worst.p.status = "free";
          worst.p.exit_week = arc.week;
          worst.p.exit_note = "escaped";
          lines.push({ person: worst.p.id, tone: "bad", weight: 10, text: `${worst.p.name} has escaped. None of your slaves will say anything about it, and a couple of them look pleased.` });
          startRumor(s, `${worst.p.name} got out`, { salience: 9 });
          for (const p of household) if (p.id !== worst.p.id) p.bond.hope = clamp(p.bond.hope + 8, 0, 100);
        }
      } else {
        lines.push({ person: worst.p.id, tone: "warning", weight: 8, text: `${worst.p.name} refused an order in front of the other slaves. They're all waiting to see what you do.` });
        for (const p of household) p.bond.hope = clamp(p.bond.hope + 3, 0, 100);
      }
    }
  }
  if (u > 75) lines.push({ tone: held >= 0.9 ? "warning" : "bad", weight: 9, text: unrestLine(s, u) });

  /* ── the neighbours ───────────────────────────────────────────────────────────────────────── */
  for (const n of arc.neighbours) {
    if (n.scheme) {
      n.scheme.progress += (8 + Math.max(0, -n.attitude) / 12) * (n.scheme.kind === "cyber" || n.scheme.kind === "influence" ? skill.counterIntel(s) : 1);
      if (n.scheme.progress >= 100) {
        switch (n.scheme.kind) {
          case "embargo":
            arc.prosperity = clamp(arc.prosperity - 12, 0, 200);
            lines.push({ tone: "bad", weight: 10, text: `${n.name}'s embargo hit. Prosperity is down twelve, and you've lost suppliers.` });
            break;
          case "influence":
            arc.ownership = clamp(arc.ownership - 4, 0, 100);
            lines.push({ tone: "bad", weight: 9, text: `${n.name} has bought four percent of your arcology out from under you.` });
            break;
          case "cyber":
            cash -= 14000;
            lines.push({ tone: "bad", weight: 9, text: `${n.name} hacked your systems and stole ¤14,000.` });
            break;
          case "raid": {
            const held = defence > 1.4;
            if (held) lines.push({ tone: "good", weight: 10, text: `${n.name} sent raiders in. Your security stopped them at the freight doors.` });
            else {
              arc.security = clamp(arc.security - 20, 0, 100);
              cash -= 22000;
              const taken = Object.values(s.people).filter((p) => p.status === "owned").sort(() => r() - 0.5)[0];
              if (taken) { taken.status = "sold"; taken.exit_week = arc.week; taken.exit_note = `taken in ${n.name}'s raid`; lines.push({ person: taken.id, tone: "bad", weight: 10, text: `They took ${taken.name} with them.` }); }
              lines.push({ tone: "bad", weight: 10, text: `${n.name}'s raiders came in through the freight level, and your security failed to stop them.` });
            }
            break;
          }
        }
        delete n.scheme;
        n.attitude = clamp(n.attitude + 20, -100, 100);   // they got what they came for
      }
    } else if (n.attitude < -50 && r.chance(0.12)) {
      const kind = r.pick(["embargo", "influence", "cyber", "raid"] as const);
      n.scheme = { kind, progress: 10 };
      lines.push({ tone: "warning", weight: 9, text: `${n.name} is preparing ${kind === "raid" ? "a raid" : `a ${kind}`} against you. You have a few weeks.` });
    }
  }

  if (arc.mercenaries.hired) {
    arc.mercenaries.loyalty = clamp(arc.mercenaries.loyalty + (arc.cash > 0 ? 1 : -6), 0, 100);
    if (arc.mercenaries.loyalty < 20) {
      lines.push({ tone: "warning", weight: 9, text: `Your mercenaries haven't been paid properly, and they're complaining openly.` });
      if (arc.mercenaries.loyalty <= 0) {
        arc.mercenaries.hired = false;
        arc.security = clamp(arc.security - 25, 0, 100);
        lines.push({ tone: "bad", weight: 10, text: `The mercenaries have quit, and taken the armory with them.` });
      }
    }
  }

  return { lines, cash };
}

export function hireMercenaries(s: SaveState): { ok: boolean; why?: string } {
  if (s.arcology.mercenaries.hired) return { ok: false, why: "you already have a company" };
  const price = 30000;
  if (s.arcology.cash < price) return { ok: false, why: "the retainer is ¤30,000 up front" };
  s.arcology.cash -= price;
  s.arcology.mercenaries = { hired: true, strength: 45, loyalty: 70, upkeep: 3500 };
  s.arcology.security = clamp(s.arcology.security + 18, 0, 100);
  return { ok: true };
}

export function dismissMercenaries(s: SaveState): void {
  s.arcology.mercenaries = { hired: false, strength: 0, loyalty: 0, upkeep: 0 };
  s.arcology.security = clamp(s.arcology.security - 18, 0, 100);
}
