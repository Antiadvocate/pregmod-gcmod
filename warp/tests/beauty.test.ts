/**
 * BEAUTY AS SHAPES — beauty pulls her own face toward the attractive end of each feature and
 * plainness pushes it away, without making every beauty the same woman.
 */
import { check, near } from "./harness.ts";
import { FACE, beautifyFace, beautyBody, randomFace } from "../src/lib/beauty.ts";

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const a = randomFace(rnd), b = randomFace(rnd);

const dist = (x: Record<string, number>, y: Record<string, number>) => Math.hypot(...FACE.map((f) => (x[f.key] ?? 0) - (y[f.key] ?? 0)));
const ideal = Object.fromEntries(FACE.map((f) => [f.key, f.ideal[0]]));

check("beauty 0 leaves her face exactly as it is", FACE.every((f) => near(beautifyFace(a, 0, 0)[f.key], a[f.key] ?? 0)));
check("a beauty is nearer the ideal than she was", dist(beautifyFace(a, 1, 0), ideal) < dist(a, ideal) * 0.3);
check("a plain woman is further from it", dist(beautifyFace(a, -1, 0), ideal) > dist(a, ideal));
check("two beauties are still two faces", dist(beautifyFace(a, 1, 0), beautifyFace(b, 1, 0)) > 0.1);
check("two plain women differ more than they did", dist(beautifyFace(a, -1, 0), beautifyFace(b, -1, 0)) > dist(a, b) * 0.8);
check("beauty in a woman means a bigger eye and a smaller nose", beautifyFace({}, 1, 0).eyeSize > 0 && beautifyFace({}, 1, 0).noseWidth < 0);
check("beauty in a man means a stronger jaw, in a woman a finer one", beautifyFace({}, 1, 1).jaw > 0 && beautifyFace({}, 1, 0).jaw < 0);
check("every value stays in range", [-1, -0.5, 0.5, 1].every((k) => Object.values(beautifyFace(a, k, 0)).every((v) => v >= -1 && v <= 1)));
check("beauty narrows the waist and fills the hips", beautyBody(1, 0).waist < 0 && beautyBody(1, 0).hips > 0);
