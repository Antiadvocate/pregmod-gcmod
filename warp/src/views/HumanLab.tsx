/**
 * THE BODY LAB — open the game with #mhlab on the end of the address.
 *
 * A test bench for the MakeHuman figure before it replaces the paper doll: one woman, every slider
 * Warp would drive, a random button, and the numbers that decide whether a phone can carry it
 * (download, reshape time, frames a second). Nothing here touches a save.
 */
import { useEffect, useMemo, useState } from "react";
import { loadPoses } from "../lib/mhrig";
import { MOODS, type Mood } from "../lib/face";
import { faceUnits } from "../lib/face3d";
import { DEFAULT_SHAPE, type HumanShape } from "../lib/mh";
import { FACE, randomFace, type FaceKey } from "../lib/beauty";
import HumanView, { type Look, type Posture, type Stats } from "./HumanView";
import { cx } from "../lib/ui";

const HAIR = ["long01", "bob01", "bob02", "ponytail01", "braid01", "afro01", "short01", "short02", "short03", "short04"];
const EYES = ["brown", "brownlight", "green", "bluegreen", "blue", "lightblue", "deepblue", "grey"];
const HAIR_COLORS: [string, string][] = [["black", "#1b1512"], ["dark brown", "#3b2a20"], ["brown", "#6b4a30"], ["auburn", "#7a3a22"], ["red", "#a4472a"], ["blonde", "#c9a46a"], ["platinum", "#e0d6c2"], ["grey", "#9a948c"]];

type Key = keyof HumanShape;
const GROUPS: { title: string; rows: [Key, string, number, number, number][] }[] = [
  { title: "Body", rows: [
    ["age", "Age", 18, 75, 1], ["height", "Height (cm)", 145, 195, 1], ["weight", "Weight", 0, 1, 0.01], ["muscle", "Muscle", 0, 1, 0.01],
    ["breastSize", "Breasts", 0, 1, 0.01], ["breastFirmness", "Firmness", 0, 1, 0.01], ["hips", "Hips", -1, 1, 0.01], ["waist", "Waist", -1, 1, 0.01],
    ["butt", "Ass", -1, 1, 0.01], ["stomachTone", "Stomach", -1, 1, 0.01], ["pregnant", "Pregnant", 0, 1, 0.01],
  ] },
  { title: "Ancestry", rows: [["caucasian", "European", 0, 1, 0.01], ["african", "African", 0, 1, 0.01], ["asian", "Asian", 0, 1, 0.01]] },
  { title: "Face", rows: [
    ["headRound", "Round face", 0, 1, 0.01], ["headOval", "Oval face", 0, 1, 0.01], ["headSquare", "Square face", 0, 1, 0.01], ["headHeart", "Heart face", 0, 1, 0.01],
  ] },
  { title: "Sex", rows: [["gender", "Woman → man", 0, 1, 0.01], ["penisLength", "Cock length", -1, 1, 0.01], ["penisGirth", "Cock girth", -1, 1, 0.01], ["balls", "Balls", -1, 1, 0.01], ["erection", "Hard", 0, 1, 0.01]] },
];

const VULVA = ["short", "medium", "long"] as const;

/** A cock takes the body made with one; otherwise the body with a cleft, and the lips on it. */
function genitalLook(v: (typeof VULVA)[number] | undefined, cock: boolean): Pick<Look, "body" | "genitals"> {
  if (cock) return { body: "body-cock", genitals: [] };
  return v ? { body: "body-vulva", genitals: [`genitals-labia-${v}`] } : { body: undefined, genitals: [] };
}

function GenitalPicker({ look, setLook }: { look: Look; setLook: (f: (l: Look) => Look) => void }) {
  const g = look.genitals ?? [];
  const vulva = VULVA.find((v) => g.includes(`genitals-labia-${v}`));
  const cock = look.body === "body-cock";
  const put = (v: (typeof VULVA)[number] | undefined, c: boolean) => setLook((l) => ({ ...l, ...genitalLook(v, c) }));
  return (
    <div className="space-y-2 pt-1">
      <div className="text-[13px] mid">Pussy lips</div>
      <div className="flex flex-wrap gap-1.5">
        {VULVA.map((v) => <button key={v} className={cx("chip !text-[13px]", vulva === v && "on")} onClick={() => put(v, cock)}>{v}</button>)}
        <button className={cx("chip !text-[13px]", !vulva && "on")} onClick={() => put(undefined, cock)}>none</button>
      </div>
      <div className="text-[13px] mid pt-1">Cock</div>
      <div className="flex flex-wrap gap-1.5">
        <button className={cx("chip !text-[13px]", cock && "on")} onClick={() => put(vulva, true)}>yes</button>
        <button className={cx("chip !text-[13px]", !cock && "on")} onClick={() => put(vulva, false)}>no</button>
      </div>
    </div>
  );
}

const r = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

function randomWoman(): { shape: HumanShape; look: Look } {
  const eth = [Math.random(), Math.random() * 0.6, Math.random() * 0.6];
  const lead = Math.floor(Math.random() * 3);
  eth[lead] += 1.2;
  return {
    shape: {
      ...DEFAULT_SHAPE,
      age: Math.round(r(19, 48)), height: Math.round(r(152, 182)), weight: r(0.3, 0.75), muscle: r(0.3, 0.65),
      breastSize: r(0.2, 1), breastFirmness: r(0.3, 0.9), hips: r(-0.4, 0.7), waist: r(-0.3, 0.5), butt: r(-0.3, 0.8), stomachTone: r(-0.3, 0.5),
      caucasian: eth[0], african: eth[1], asian: eth[2],
      face: randomFace(), beauty: r(-0.4, 0.9), headRound: r(0, 0.5), headOval: r(0, 0.7), headSquare: r(0, 0.3), headHeart: r(0, 0.5),
    },
    look: { hair: `hair-${pick(HAIR)}`, hairColor: pick(HAIR_COLORS)[1], eyes: pick(EYES), eyebrows: `eyebrows-eyebrow00${1 + Math.floor(Math.random() * 9)}`, eyelashes: "eyelashes-eyelashes01", ...genitalLook(pick([...VULVA]), false) },
  };
}

export default function HumanLab() {
  const first = useMemo(randomWoman, []);
  const [shape, setShape] = useState<HumanShape>(first.shape);
  const [look, setLook] = useState<Look>(first.look);
  const [framing, setFraming] = useState<"face" | "hips" | "full">("face");
  const [group, setGroup] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [posture, setPosture] = useState<Posture>({});
  const [mood, setMood] = useState<Mood | "">("");
  const [lib, setLib] = useState<{ poses: string[]; expressions: string[] }>({ poses: [], expressions: [] });
  useEffect(() => { void loadPoses().then((l) => setLib({ poses: Object.keys(l.poses).sort(), expressions: Object.keys(l.expressions).sort() })); }, []);
  // For scripted contact sheets: window.__lab.posture({ pose }) and friends.
  useEffect(() => { (window as unknown as { __lab: unknown }).__lab = { posture: setPosture, framing: setFraming, shape: setShape, look: setLook }; }, []);
  const set = (k: Key, v: number) => setShape((s) => ({ ...s, [k]: v }));
  const setFace = (k: FaceKey, v: number) => setShape((s) => ({ ...s, face: { ...s.face, [k]: v } }));
  const row = (key: string, label: string, value: number, min: number, max: number, step: number, on: (v: number) => void, big = false) => (
    <label key={key} className="block">
      <div className={cx("flex justify-between mb-0.5", big ? "text-[15px]" : "text-[13px]")}><span className={big ? "" : "mid"}>{label}</span><span className="dim font-mono">{value.toFixed(step >= 1 ? 0 : 2)}</span></div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => on(+e.target.value)} />
    </label>
  );

  return (
    <div className="h-[100dvh] flex flex-col md:flex-row" style={{ background: "radial-gradient(120% 80% at 50% 0%, #1f1a16, var(--ink-0) 70%)" }}>
      <div className="relative h-[58dvh] md:h-full md:flex-1 shrink-0">
        <div className="absolute inset-0"><HumanView shape={shape} look={look} posture={posture} framing={framing} orbit onStats={setStats} /></div>
        <div className="absolute top-3 left-3 right-3 flex items-center gap-2 pointer-events-none">
          <div className="segmented pointer-events-auto">
            <button className={cx("seg", framing === "face" && "on")} onClick={() => setFraming("face")}>Face</button>
            <button className={cx("seg", framing === "hips" && "on")} onClick={() => setFraming("hips")}>Hips</button>
            <button className={cx("seg", framing === "full" && "on")} onClick={() => setFraming("full")}>Full</button>
          </div>
          <button className="btn btn-sm btn-primary ml-auto pointer-events-auto" onClick={() => { const n = randomWoman(); setShape(n.shape); setLook(n.look); }}>Someone else</button>
        </div>
        {stats ? <div className="absolute bottom-2 left-3 text-[12px] dim font-mono">loaded {stats.loadMs} ms · reshape {stats.shapeMs} ms · {stats.fps} fps</div> : null}
      </div>

      <div className="flex-1 min-h-0 md:w-[400px] md:flex-none overflow-y-auto border-t md:border-t-0 md:border-l" style={{ borderColor: "var(--line)", background: "var(--ink-1)" }}>
        <div className="px-4 pt-3 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar sticky top-0 z-10" style={{ background: "var(--ink-1)" }}>
          {[...GROUPS.map((g) => g.title), "Hair", "Pose"].map((t, i) => (
            <button key={t} className={cx("chip shrink-0 !text-[13px] !py-1 !px-3", group === i && "on")} onClick={() => setGroup(i)}>{t}</button>
          ))}
        </div>
        <div className="px-4 pb-8 pt-1 space-y-3">
          {group < GROUPS.length ? <>
            {GROUPS[group].title === "Face" ? <>
              {row("beauty", "Beauty", shape.beauty, -1, 1, 0.01, (v) => set("beauty", v), true)}
              <div className="text-[13px] dim pb-1">Her own face is the sliders below; beauty pulls it toward what people find attractive, or away.</div>
              {FACE.map((f) => row(f.key, f.label, shape.face[f.key] ?? 0, -1, 1, 0.01, (v) => setFace(f.key, v)))}
            </> : null}
            {GROUPS[group].rows.map(([k, label, min, max, step]) => row(k, label, Number(shape[k]), min, max, step, (v) => set(k, v)))}{GROUPS[group].title === "Sex" ? <GenitalPicker look={look} setLook={setLook} /> : null}</> : group === GROUPS.length ? (
            <>
              <div className="text-[13px] mid">Style</div>
              <div className="flex flex-wrap gap-1.5">
                {HAIR.map((h) => <button key={h} className={cx("chip !text-[13px]", look.hair === `hair-${h}` && "on")} onClick={() => setLook((l) => ({ ...l, hair: `hair-${h}` }))}>{h.replace(/0(\d)$/, " $1")}</button>)}
                <button className={cx("chip !text-[13px]", !look.hair && "on")} onClick={() => setLook((l) => ({ ...l, hair: undefined }))}>shaved</button>
              </div>
              <div className="text-[13px] mid pt-2">Colour</div>
              <div className="flex flex-wrap gap-2">
                {HAIR_COLORS.map(([name, c]) => (
                  <button key={c} title={name} aria-label={name} onClick={() => setLook((l) => ({ ...l, hairColor: c }))}
                    className="w-8 h-8 rounded-full" style={{ background: c, outline: look.hairColor === c ? "2px solid var(--accent)" : "1px solid var(--line-strong)", outlineOffset: 2 }} />
                ))}
              </div>
              <div className="text-[13px] mid pt-2">Brows</div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: 12 }, (_, i) => `eyebrows-eyebrow${String(i + 1).padStart(3, "0")}`).map((b, i) => (
                  <button key={b} className={cx("chip !text-[13px]", look.eyebrows === b && "on")} onClick={() => setLook((l) => ({ ...l, eyebrows: b }))}>{i + 1}</button>
                ))}
              </div>
            </>
          ) : null}
          {group === GROUPS.length + 1 ? <>
            <label className="block text-[13px] mid">Pose
              <select className="input w-full mt-1" value={posture.pose ?? ""} onChange={(e) => setPosture((p) => ({ ...p, pose: e.target.value || undefined }))}>
                <option value="">rest (A-pose)</option>
                {lib.poses.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label className="block text-[13px] mid">Mood
              <select className="input w-full mt-1" value={mood} onChange={(e) => { const m = e.target.value as Mood | ""; setMood(m); setPosture((p) => ({ ...p, expression: m ? faceUnits(MOODS[m]) : undefined })); }}>
                <option value="">neutral</option>
                {(Object.keys(MOODS) as Mood[]).map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
            {lib.expressions.length ? <label className="block text-[13px] mid">Expression
              <select className="input w-full mt-1" value={typeof posture.expression === "string" ? posture.expression : ""} onChange={(e) => setPosture((p) => ({ ...p, expression: e.target.value || undefined }))}>
                <option value="">none</option>
                {lib.expressions.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label> : null}
          </> : null}
        </div>
      </div>
    </div>
  );
}
