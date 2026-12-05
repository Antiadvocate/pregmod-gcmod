/**
 * THE GAME'S POSES AND IDLE ON THE 3D BODY. lib/rig names what she's doing (braced, waiting, at
 * attention, kneeling …) and breathes, sways and blinks her by her state. Here each of those poses
 * is a CC0 MakeHuman pose (packed by tools/makehuman/rig.mjs), and the idle frame becomes small turns
 * of her spine, shoulders and head, so the 3D figure reads her the way the drawn one did.
 */
import type { Pose, RigFrame } from "./rig";
import type { Quat, RigData } from "./mhrig";

/** The game's pose id → the 3D pose that plays it. */
export const POSE3D: Record<string, string> = {
  braced: "braced",
  waiting: "waiting",
  attention: "attention",
  easy: "easy",
  presenting: "presenting",
  offered: "offered",
  kneeling: "kneeling",
  reaching: "reaching",
  defiant: "defiant",
  dismissive: "dismissive",
  spent: "spent",
  curled: "curled",
};

const D = Math.PI / 180;
/** A turn about one axis, in degrees: x pitches forward, y turns to her left, z leans to her right. */
function turn(axis: 0 | 1 | 2, deg: number): Quat {
  const s = Math.sin((deg * D) / 2), q: Quat = [0, 0, 0, Math.cos((deg * D) / 2)];
  q[axis] = s;
  return q;
}
const mul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];

/**
 * The idle part of a rig frame (what moves, not where the pose holds her) as bone turns. The drawn
 * rig's angles are degrees on screen, + to her left; its breath is a scale of the chest.
 */
export function idleTurns(rig: RigData, f: RigFrame, pose: Pose): Map<number, Quat> {
  const out = new Map<number, Quat>();
  const put = (bone: string, q: Quat) => { const i = rig.byName.get(bone); if (i !== undefined) out.set(i, out.has(i) ? mul(q, out.get(i)!) : q); };
  const sway = f.hips.rot - pose.hips;
  const chest = f.chest.rot - pose.chest;
  const neck = f.neck.rot - pose.neck;
  const nod = f.neck.dy - pose.chin;
  const breath = (f.chest.scale - 1) * 260; // about ±2° at rest, more when she's frightened or aroused

  put("spine04", turn(2, -sway * 0.6));
  put("spine02", mul(turn(2, -chest * 0.8), turn(0, -breath * 0.45)));
  put("spine01", turn(0, -breath * 0.25));
  put("clavicle.L", turn(2, breath * 0.5));
  put("clavicle.R", turn(2, -breath * 0.5));
  put("neck01", turn(2, -neck * 0.5));
  put("head", mul(turn(2, -neck * 0.5), mul(turn(0, nod * 0.9), turn(1, neck * 0.4))));
  return out;
}
