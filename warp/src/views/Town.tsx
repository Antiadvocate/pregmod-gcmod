/**
 * THE STREETS.
 *
 * Where you are standing, who is there, what has happened there, and where you can go. Everything
 * shown is asked of the town layer on each render; the only state kept here is which row is open,
 * the last walk's one-line note, and the scene you stopped to open.
 */
import { useEffect, useMemo, useState } from "react";
import { useGame } from "../lib/game";
import { Button, Card, Fold, Section } from "../lib/ui";
import { cityOf } from "../engine/city";
import { DISTRICT_BY_KIND, RINGS, type DistrictKind } from "../data/districts";
import type { Spot, TownEvent } from "../engine/town/types";
import { spotById, spotsIn, minutesBetween } from "../engine/town/spots";
import { findWho, findable, hereSpot, lookAround, moveTo, waitHere } from "../engine/town/presence";
import { startTownScene } from "../engine/town/brief";
import { seedTown } from "../engine/town/incidents";
import { eventsAbout, knownBy } from "../engine/town/ledger";
import { clockOf } from "../engine/town/schedule";
import { folkPeek, nameOf, residentById, tiesOf } from "../engine/town/residents";
import MomentCard from "./MomentCard";

const USE_WORD: Record<string, string> = {
  street: "street", home: "homes", work: "work", leisure: "leisure", market: "market",
  civic: "civic", care: "care", lockup: "lockup", worship: "worship",
};
const TIE_WORD: Record<string, string> = {
  kin: "family", spouse: "spouse", lover: "lover", friend: "friend", rival: "rival",
  owes: "owes money", workmate: "workmate", neighbour: "neighbour",
};

const districtName = (s: Parameters<typeof cityOf>[0], spot: Spot) => {
  if (spot.district === "d-core") return "Your tower";
  const d = cityOf(s).districts.find((x) => x.id === spot.district);
  const def = DISTRICT_BY_KIND[spot.district_kind as DistrictKind];
  return def ? `${def.name}${d ? ` · ${RINGS[d.ring].name}` : ""}` : "The city";
};

const clockHM = (time: string) => /(\d{2}):(\d{2})/.exec(time)?.slice(1, 3).join(":") ?? "";

export default function Town() {
  const { save, mutate, rev } = useGame();
  // A city nothing has happened in yet gets a little recent history the first time you go down to it.
  useEffect(() => { if (!save.town?.events.length) mutate((s) => { seedTown(s); }); }, []);
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [scene, setScene] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const key = [rev, save.scene.time, save.scene.location, save.turn].join("|");
  const around = useMemo(() => lookAround(save), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const clock = useMemo(() => clockOf(save), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const heard = useMemo(() => knownBy(save, "you", 8), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const folks = useMemo(() => findable(save), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const found = useMemo(() => (pick ? findWho(save, pick) : null), [key, pick]); // eslint-disable-line react-hooks/exhaustive-deps

  const ago = (e: TownEvent) => {
    const w = clock.week - e.week;
    return w <= 0 ? "this week" : w === 1 ? "last week" : `${w} weeks ago`;
  };
  const spotName = (id: string) => spotById(save, id)?.name ?? id;

  const go = (id: string) => mutate((s) => {
    const r = moveTo(s, id);
    const there = hereSpot(s);
    setNote(r.why ? { text: r.why, bad: true } : { text: `You walk to ${there?.name ?? spotName(id)} (${r.minutes} minutes).` });
    setOpen(null);
  });
  const stop = (withId?: string) => {
    let id: string | null = null;
    mutate((s) => { id = startTownScene(s, withId); });
    if (id) setScene(id); else setNote({ text: "They've moved on.", bad: true });
  };

  if (!around) return <Card className="text-[14px] dim">You aren't anywhere the map knows.</Card>;
  const { spot } = around;
  const shut = around.state.shut;
  const hm = clockHM(save.scene.time);
  const later = (f: NonNullable<typeof found>) => f.later;

  return (
    <div>
      <Section title="Where you are">
        <Card>
          <div className="text-[17px] font-medium">{spot.name}</div>
          <div className="text-[13px] dim mb-2">{districtName(save, spot)} · {around.when}{hm ? ` · ${hm}` : ""}</div>
          <p className="font-prose text-[15px] leading-relaxed">{spot.look}</p>
          {around.mood ? <p className="font-prose text-[14px] leading-relaxed mt-1.5 mid">{around.mood}</p> : null}
          {shut ? <p className="text-[13px] mt-2" style={{ color: "var(--danger)" }}>Shut: {shut.why}.</p> : null}
          <div className="flex flex-wrap gap-2 mt-3">
            <Button kind="primary" onClick={() => mutate((s) => { waitHere(s); setNote(null); })}>Wait</Button>
            <Button onClick={() => stop()}>Stop and look around</Button>
          </div>
          <div className="text-[12px] dim mt-1.5">Waiting takes you to the next stretch of the day.</div>
        </Card>
        {note ? <div className="card-2 px-3 py-2 mt-2 text-[13px]" style={{ color: note.bad ? "var(--danger)" : "var(--good)" }}>{note.text}</div> : null}
        {scene ? <div className="mt-2"><MomentCard id={scene} onClose={() => setScene(null)} /></div> : null}
      </Section>

      <Section title="Who's here">
        {around.here.length ? (
          <div className="grid gap-1.5">
            {around.here.map((p) => {
              const r = residentById(save, p.id);
              const isOpen = open === p.id;
              const label = p.household ? p.name : r ? (p.known ? `${p.name}, ${r.job}` : `${p.look ?? r.look}, ${r.job}`) : p.name;
              const met = p.known && !p.household;
              const about = r ? eventsAbout(save, p.id, 12).filter((e) => e.who.includes("you") || e.seen.includes("you") || e.heard.includes("you")).slice(0, 3) : [];
              const ties = r && met ? tiesOf(save, p.id) : [];
              return (
                <div key={p.id} className="card-2">
                  <button className="w-full text-left px-3 py-3 min-h-[48px]" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.id)}>
                    <span className="text-[14px] block">{label}</span>
                    <span className="text-[13px] dim block">{p.doing}</span>
                  </button>
                  {isOpen ? (
                    <div className="px-3 pb-3 space-y-1.5 text-[13px]">
                      {r ? (
                        <>
                          <div className="dim">Age {r.age} · {r.job}</div>
                          {met ? <div className="dim">Lives at {spotName(r.home)}. Works at {spotName(r.work)}.</div> : <div className="dim">You haven't spoken to {r.sex === "man" ? "him" : "her"}.</div>}
                          {ties.length ? <div className="dim">{ties.slice(0, 6).map((t) => `${nameOf(save, t.to)} (${TIE_WORD[t.kind] ?? t.kind})`).join(", ")}</div> : null}
                          {about.map((e) => <div key={e.id} className="font-prose text-[14px]">{e.text} <span className="dim">{ago(e)}</span></div>)}
                          <div className="pt-1"><Button kind="primary" onClick={() => stop(p.id)}>Talk</Button></div>
                        </>
                      ) : <div className="dim">{p.name} is {p.doing}.</div>}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : <Card className="text-[14px] dim">Nobody is here.</Card>}
      </Section>

      {around.recent.length ? (
        <Section title="What's happened here">
          <div className="space-y-1.5">
            {around.recent.map((e) => (
              <div key={e.id} className="card-2 px-3 py-2.5">
                <div className="font-prose text-[14px] leading-snug">{e.text}</div>
                <div className="text-[12px] dim">{ago(e)}</div>
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      <Section title="Where you can go">
        <div className="grid gap-1.5">
          {around.ways.map((w) => (
            <button key={w.spot.id} className="actbtn text-left flex items-center gap-3 min-h-[48px]" style={w.shut ? { opacity: 0.55 } : undefined} onClick={() => go(w.spot.id)}>
              <span className="flex-1 min-w-0">
                <span className="text-[14px] block">{w.spot.name}</span>
                <span className="text-[12px] dim block">{w.shut ? `Shut: ${w.shut}` : USE_WORD[w.spot.use] ?? w.spot.use}</span>
              </span>
              <span className="font-mono text-[12px] shrink-0">{w.minutes} min</span>
            </button>
          ))}
        </div>
        <div className="mt-3">
          <Fold id="town-further" title="Go further" defaultOpen={false}>
            <Further save={save} here={spot.id} go={go} />
          </Fold>
        </div>
      </Section>

      <Fold id="town-find" title="Find someone" defaultOpen={false} count={folks.length}>
        <div className="space-y-2 mt-1">
          {folks.length > 8 ? <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Type a name" /> : null}
          {folks.length ? (
            <div className="flex flex-wrap gap-1.5">
              {folks.filter((f) => !filter || f.name.toLowerCase().includes(filter.toLowerCase())).map((f) => (
                <button key={f.id} className={`chip ${pick === f.id ? "on" : ""}`} onClick={() => setPick(pick === f.id ? null : f.id)}>{f.name}</button>
              ))}
            </div>
          ) : <div className="text-[13px] dim">There's nobody to look for yet.</div>}
          {pick && found ? (
            <Card className="text-[14px] space-y-1.5">
              <div className="font-medium">{nameOf(save, pick)}</div>
              {found.now ? (
                <>
                  <div>Now: {found.now.doing}, at {found.now.spot.name}.</div>
                  {later(found).length ? <div className="dim text-[13px]">Later: {later(found).map((l) => `${l.when}, ${l.doing} at ${l.spot.name}`).join("; ")}.</div> : null}
                  {found.route.length ? <div className="dim text-[13px]">{found.route.join(" → ")}</div> : null}
                  <div className="dim text-[13px]">{found.minutes} minutes from here.</div>
                  <Button kind="primary" onClick={() => go(found.now!.spot.id)}>Go there</Button>
                </>
              ) : (
                <>
                  <div>You can't find {nameOf(save, pick)} right now.</div>
                  {later(found).length ? <div className="dim text-[13px]">Later: {later(found).map((l) => `${l.when}, ${l.doing} at ${l.spot.name}`).join("; ")}.</div> : null}
                </>
              )}
            </Card>
          ) : null}
        </div>
      </Fold>

      {heard.length ? (
        <Section title="What you've heard" className="mt-4">
          <div className="space-y-1.5">
            {heard.map((e) => (
              <div key={e.id} className="card-2 px-3 py-2.5">
                <div className="font-prose text-[14px] leading-snug">{e.text}</div>
                <div className="text-[12px] dim">{spotName(e.spot)} · {ago(e)}</div>
              </div>
            ))}
          </div>
        </Section>
      ) : null}
    </div>
  );
}

function Further({ save, here, go }: { save: Parameters<typeof cityOf>[0]; here: string; go: (id: string) => void }) {
  const groups = useMemo(() => {
    const out: { id: string; name: string; spots: Spot[] }[] = [];
    const seen = new Set<string>();
    const core = spotsIn(save, "d-core");
    if (core.length) { out.push({ id: "d-core", name: "Your tower", spots: core }); seen.add("d-core"); }
    for (const d of cityOf(save).districts) {
      if (d.kind === "vacant" || seen.has(d.id)) continue;
      const spots = spotsIn(save, d.id);
      if (!spots.length) continue;
      seen.add(d.id);
      out.push({ id: d.id, name: `${DISTRICT_BY_KIND[d.kind as DistrictKind]?.name ?? "District"} · ${RINGS[d.ring].name}`, spots });
    }
    return out;
  }, [save, here]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-3 mt-2">
      {groups.map((g) => (
        <div key={g.id}>
          <div className="text-[12px] font-medium dim mb-1">{g.name}</div>
          <div className="grid gap-1.5">
            {g.spots.filter((sp) => sp.id !== here).map((sp) => (
              <button key={sp.id} className="actbtn text-left flex items-center gap-3 min-h-[44px]" onClick={() => go(sp.id)}>
                <span className="flex-1 min-w-0 text-[14px] truncate">{sp.name}</span>
                <span className="font-mono text-[12px] shrink-0">{minutesBetween(save, here, sp.id)} min</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
