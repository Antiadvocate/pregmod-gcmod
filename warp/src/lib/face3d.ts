/**
 * THE GAME'S FACES ON THE 3D HEAD. lib/face describes a mood as brows, eyes and a mouth (the drawn
 * portrait's own numbers); this turns those numbers into MakeHuman's face pose units (brow up, lid
 * closed, mouth corner pulled up, jaw dropped …), so the 3D face shows the same mood the drawn one
 * would, eases between moods the same way, and blinks and talks on the same clock.
 *
 * Unit names are MakeHuman's (data/poseunits/face-poseunits.json): Left and Right are hers.
 */
import type { FaceParams } from "./face";
import type { RigFrame } from "./rig";

export type FaceUnits = Record<string, number>;

const pos = (x: number) => Math.max(0, x);
const add = (u: FaceUnits, k: string, w: number) => { if (w > 0.002) u[k] = Math.min(1, (u[k] ?? 0) + w); };

export function faceUnits(f: FaceParams): FaceUnits {
  const u: FaceUnits = {};
  // Brows. The drawn face's left is as you look at her, which is her right.
  for (const [side, b] of [["Right", f.brows.left], ["Left", f.brows.right]] as const) {
    const up = pos(-b.dy) / 3.2, down = pos(b.dy) / 1.5;
    add(u, `${side}OuterBrowUp`, up * 0.8 + pos(-b.tilt) / 9 * 0.35);
    add(u, `${side}InnerBrowUp`, up * 0.55 + pos(b.tilt) / 8 * 0.85);
    add(u, `${side}BrowDown`, down * 0.55 + pos(-b.tilt) / 9 * 0.75);
  }
  // Eyes: lids, and where she's looking.
  const shut = pos(1 - f.eyes.open), wide = pos(f.eyes.open - 1);
  for (const side of ["Left", "Right"]) {
    add(u, `${side}UpperLidClosed`, shut * 1.05);
    add(u, `${side}LowerLidUp`, shut * 0.35);
    add(u, `${side}UpperLidOpen`, wide * 3);
    // gazeX is + to your right as you look at her, which is her left.
    add(u, `${side}EyeturnLeft`, pos(f.eyes.gazeX) / 1.3 * 0.55);
    add(u, `${side}EyeturnRight`, pos(-f.eyes.gazeX) / 1.3 * 0.55);
    add(u, `${side}EyeDown`, pos(f.eyes.gazeY) / 1.4 * 0.5);
    add(u, `${side}EyeUp`, pos(-f.eyes.gazeY) / 1.4 * 0.5);
  }
  // Mouth. A smile pulls the corners up and lifts the cheeks; a frown pulls them down.
  const m = f.mouth;
  const smileL = pos(m.curve) * 0.55 + pos(-m.skew) * 0.45, smileR = pos(m.curve) * 0.55 + pos(m.skew) * 0.45;
  add(u, "MouthLeftPullUp", smileL); add(u, "MouthRightPullUp", smileR);
  add(u, "LeftCheekUp", smileL * 0.6); add(u, "RightCheekUp", smileR * 0.6);
  add(u, "MouthLeftPullDown", pos(-m.curve) * 0.55); add(u, "MouthRightPullDown", pos(-m.curve) * 0.55);
  // Open, but not so far the inside of the mouth becomes the picture.
  add(u, "JawDrop", m.open * 0.38);
  add(u, "lowerLipDown", m.open * 0.25);
  add(u, "MouthLeftPullSide", pos(m.width - 1) * 2.5); add(u, "MouthRightPullSide", pos(m.width - 1) * 2.5);
  add(u, "LipsKiss", pos(1 - m.width) * 2.5);
  return u;
}

/** A blink and a talking mouth on top of a face, from the rig's frame and the clock. */
export function liveFace(base: FaceUnits, frame: RigFrame | undefined, ms: number, speaking: boolean): FaceUnits {
  const u = { ...base };
  if (frame && frame.eyelid < 1) for (const side of ["Left", "Right"]) u[`${side}UpperLidClosed`] = Math.max(u[`${side}UpperLidClosed`] ?? 0, 1 - frame.eyelid);
  if (speaking) {
    // Syllables: two beats that drift in and out of step, so it never looks like a metronome.
    const t = ms / 1000;
    const s = Math.max(0, Math.sin(t * 11) * 0.6 + Math.sin(t * 6.7 + 1) * 0.4);
    u.JawDrop = Math.max(u.JawDrop ?? 0, s * 0.22);
    u.lowerLipDown = Math.max(u.lowerLipDown ?? 0, s * 0.18);
  }
  return u;
}

/** Ease one face toward another: each unit moves a share of the way per frame. */
export function easeFace(from: FaceUnits, to: FaceUnits, k: number): FaceUnits {
  const out: FaceUnits = {};
  for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) {
    const v = (from[key] ?? 0) + ((to[key] ?? 0) - (from[key] ?? 0)) * k;
    if (v > 0.002) out[key] = v;
  }
  return out;
}
