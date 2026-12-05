/**
 * THE 3D BODY'S POSES AND FACES — every pose the game can ask for has a 3D pose packed for it, and
 * the game's moods come out as the face movements they name.
 */
import { check } from "./harness.ts";
import { POSES } from "../src/lib/rig.ts";
import { POSE3D } from "../src/lib/motion3d.ts";
import { MOODS } from "../src/lib/face.ts";
import { faceUnits, liveFace } from "../src/lib/face3d.ts";

import poses from "../public/mh/poses.json";

const packed = poses as unknown as { poses: Record<string, unknown[]>; units: Record<string, unknown[]> };
check("every game pose has a 3D pose, and it's packed", POSES.every((p) => POSE3D[p.id] && packed.poses[POSE3D[p.id]]?.length));
check("a standing pose is packed for anyone with none", !!packed.poses.standing?.length);
check("every face unit the moods use is packed", Object.values(MOODS).every((m) => Object.keys(faceUnits(m)).every((u) => packed.units[u])));
check("neutral is a still face", Object.keys(faceUnits(MOODS.neutral)).length === 0);
check("happy pulls the mouth up, angry brings the brows down", (faceUnits(MOODS.happy).MouthLeftPullUp ?? 0) > 0.3 && (faceUnits(MOODS.angry).LeftBrowDown ?? 0) > 0.4);
check("surprised opens the eyes wide and the jaw", (faceUnits(MOODS.surprised).LeftUpperLidOpen ?? 0) > 0.5 && (faceUnits(MOODS.surprised).JawDrop ?? 0) > 0.2);
check("weights stay between 0 and 1", Object.values(MOODS).every((m) => Object.values(faceUnits(m)).every((w) => w > 0 && w <= 1)));
check("talking moves the jaw at some point in a second", Array.from({ length: 20 }, (_, i) => liveFace({}, undefined, i * 50, true).JawDrop ?? 0).some((w) => w > 0.1));
