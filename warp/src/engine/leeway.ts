/**
 * HOW FAR SHE'S LEARNT SHE CAN GO WITH YOU.
 *
 * You own her, and you're also one of the people her nature reaches for. Her feet end up in your
 * lap, a lipstick turns up by your sink, a hand settles on your throat. Nobody asks. She tries a
 * little and watches what you do. Let it pass and she starts further in next time. Stop it and she
 * pulls back, and comes at it again later, smaller and slower.
 *
 * `ground` is what she's learnt from that, −40 … 100. It moves when a scene shows her pushing and
 * you answering (the bookkeeper's `pressed`), and it shrinks when you punish her for anything, because
 * a punished woman stops testing for a while. It fades a little every week whichever way it points,
 * so a woman you checked a month ago starts trying again, and one you let run has to find out
 * whether she still can.
 */
import type { Person } from "./types";

export type PushAnswer = "let" | "joined" | "checked" | "punished";

const BY: Record<PushAnswer, number> = { let: 8, joined: 15, checked: -14, punished: -28 };
const clampG = (n: number) => Math.max(-40, Math.min(100, +n.toFixed(1)));

export const groundOf = (p: Person): number => p.leeway?.ground ?? 0;

/** She pushed something of hers onto you, and this is how you answered. */
export function pressed(p: Person, how: PushAnswer, week: number): void {
  if (!(how in BY)) return;
  p.leeway = { ground: clampG(groundOf(p) + BY[how]), last: how, week };
}

/** Punished for anything: she gets careful with you. `wanted` (0…1) is how much she wanted it hurt,
 *  and a woman who provoked you for exactly this has learnt nothing to be careful about. */
export function cowed(p: Person, size: number, wanted = 0): void {
  if (!p.leeway && size <= 0) return;
  p.leeway = { ...(p.leeway ?? { ground: 0 }), ground: clampG(groundOf(p) - size * 1.5 * (1 - 0.7 * wanted)) };
}

/** The weekly fade. */
export function fadeLeeway(p: Person): void {
  if (!p.leeway) return;
  p.leeway.ground = clampG(p.leeway.ground * 0.92);
}
