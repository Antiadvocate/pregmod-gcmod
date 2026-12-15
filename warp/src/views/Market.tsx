/** THE MARKET — five different populations, five different lies.
 *
 *  What a seller says is on the card. What they are not saying costs 3% of the asking price to
 *  find out, and you will not always find all of it. Buying is a judgement, not a shopping trip. */
import { bodyNow } from "../engine/makeup";
import RarityChips from "./Rarity";
import { useMemo, useState } from "react";
import { useGame } from "../lib/game";
import { fromOf } from "../engine/origins";
import { useHand } from "../lib/hand";
import { Button, Card, Chip, Empty, Field, Meter, Money, Section, Sheet } from "../lib/ui";
import {
  AGE_CEILING, AGE_FLOOR, BREASTS, BUILDS, HAIR_COLOURS, HEIGHTS, HOWS, ORDERABLE_CAREERS, ORDERABLE_FETISHES, SKIN_TONES, TEMPERAMENTS,
  cancelOrder, cleanSpec, constraintCount, describeSpec, orderPlaces, orderPrice, placeOrder,
} from "../engine/customorders";
import { MARKETS, askingPrice, buy, inspect } from "../engine/market";
import { read } from "../engine/obedience";
import { band } from "../engine/psyche";
import { societyScore } from "../engine/society";
import type { MarketOffer } from "../engine/types";
import SlaveArt, { SlaveBust } from "./SlaveArt";
import MenialsPanel from "./Menials";
import SubTabs from "./SubTabs";

export default function Market() {
  const { save } = useGame();
  const mutate = useHand("money");
  const [open, setOpen] = useState<MarketOffer | null>(null);
  const [found, setFound] = useState<Record<string, string[]>>({});

  return (
    <>
      {/* Menials are bought here in bulk too, the same panel as on the People screen. */}
      <SubTabs id="market" tabs={[
        { id: "named", label: "Slaves for sale", render: () => (<>
      {MARKETS.map((m) => {
        const offers = save.market.offers[m.id] ?? [];
        const locked = save.arcology.rep < m.needs_rep;
        return (
          <Section key={m.id} title={m.name} right={<span className="text-[12px] dim">{m.blurb}</span>}>
            {locked ? (
              <Empty>They will not deal with you at {Math.round(save.arcology.rep)} reputation. They want {m.needs_rep.toLocaleString()}.</Empty>
            ) : offers.length ? (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {offers.map((o) => {
                  const p = o.person;
                  const fit = societyScore(save, p).total;
                  return (
                    <Card key={o.id} onClick={() => setOpen(o)}>
                      <div className="float-right ml-3" style={{ width: 70 }}><SlaveBust person={p} height={130} /></div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-[15px]">{p.name}</span>
                        <span className="text-[12px] dim font-mono">{p.age} · {fromOf(undefined, p).replace(/,.*$/, "")}</span>
                        <span className="ml-auto font-mono text-[14px] acc">¤{askingPrice(save, o).toLocaleString()}</span>
                      </div>
                      {o.person.hero ? <span className="chip good !text-[12px] mt-1.5">one of a kind</span> : null}
                      <div className="font-prose text-[14px] mid mt-1.5">&ldquo;{o.pitch}&rdquo;</div>
                      <div className="text-[12px] dim mt-1.5">{bodyNow(p)}</div>
                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        <RarityChips p={p} />
                        <Chip>{band(p.psyche)}</Chip>
                        <Chip>{p.origin.career}</Chip>
                        {Math.abs(fit) > 0.15 ? <Chip tone={fit > 0 ? "good" : "bad"}>doctrine {fit > 0 ? "+" : ""}{fit.toFixed(2)}</Chip> : null}
                        {found[o.id]?.length ? <Chip tone="bad">{found[o.id].length} problems found</Chip> : null}
                      </div>
                    </Card>
                  );
                })}
              </div>
            ) : <Empty>Nothing this week.</Empty>}
          </Section>
        );
      })}

      {save.market.offers["recruit"]?.length ? (
        <Section title="Your recruiter brought somebody back">
          {save.market.offers["recruit"].map((o) => (
            <Card key={o.id} onClick={() => setOpen(o)}>
              <div className="flex items-baseline gap-2">
                <span className="text-[15px]">{o.person.name}</span>
                <span className="ml-auto font-mono acc">¤{o.price.toLocaleString()}</span>
              </div>
              <div className="font-prose text-[14px] mid mt-1">{o.pitch}</div>
            </Card>
          ))}
        </Section>
      ) : null}

        </>) },
        { id: "order", label: "Order to your preferences", render: () => <OrderPanel /> },
        { id: "menials", label: "Menials in bulk", render: () => <MenialsPanel /> },
      ]} />
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.person.name ?? ""} wide>
        {open ? (
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="card-2 shrink-0 px-2" style={{ width: 130 }}><SlaveArt person={open.person} height={290} /></div>
              <Card className="flex-1">
                <p className="font-prose text-[15px] leading-relaxed">{bodyNow(open.person)}</p>
                <p className="text-[13px] dim mt-2">{open.person.origin.background}</p>
              </Card>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Meter value={open.person.health.health} range={[-100, 100]} label="health" />
              <Meter value={read(open.person).devotion} range={[-100, 100]} label="devotion" />
              <Meter value={read(open.person).trust} range={[-100, 100]} label="trust" />
              <Meter value={open.person.body.face} label="face" />
            </div>
            <div className="text-[13px] mid space-y-1">
              <div>Was a {open.person.origin.career}. {open.person.persona.attachment.style} attachment. Under threat she {open.person.persona.attachment.under_threat}.</div>
              <div>Traits: {open.person.persona.core_traits.join(" · ")}</div>
            </div>

            <Card>
              <div className="flex items-center gap-3">
                <div className="flex-1 text-[13px]">
                  {found[open.id]
                    ? found[open.id].length
                      ? <ul className="space-y-1">{found[open.id].map((f, i) => <li key={i} className="bad">· {f}</li>)}</ul>
                      : <span className="dim">Turned up nothing.</span>
                    : <span className="dim">A doctor's inspection, for 3% of the price.</span>}
                </div>
                {!found[open.id] ? (
                  <Button size="sm" onClick={() => {
                    const res = inspect(save, open);
                    mutate((s) => { s.arcology.cash -= res.cost; });
                    setFound((f) => ({ ...f, [open.id]: res.found }));
                  }}>inspect · ¤{Math.round(open.price * 0.03)}</Button>
                ) : null}
              </div>
            </Card>

            <div className="flex items-center gap-3">
              <span className="font-mono text-[16px] acc">¤{askingPrice(save, open).toLocaleString()}</span>
              {askingPrice(save, open) < open.price ? <span className="text-[12px] dim">asking ¤{open.price.toLocaleString()}; you talked them down</span> : null}
              <Button kind="primary" disabled={save.arcology.cash < askingPrice(save, open)}
                onClick={() => { mutate((s) => { buy(s, open); }); setOpen(null); }}>
                buy her
              </Button>
              <span className="text-[12px] dim">you have <Money n={save.arcology.cash} /></span>
            </div>
          </div>
        ) : null}
      </Sheet>
    </>
  );
}

/** ORDER A WOMAN — tell the brokers what you want, pay up front, and she turns up in a week or two.
 *  Where she's from is offered as an Old World region or a neighbouring Free City, never a country. */
function OrderPanel() {
  const { save } = useGame();
  const mutate = useHand("money");
  const [spec, setSpec] = useState<Record<string, string | number>>({});
  const [note, setNote] = useState("");
  const set = (k: string, v: string | number) => setSpec((x) => ({ ...x, [k]: v }));
  const clean = useMemo(() => cleanSpec(spec), [spec]);
  const price = useMemo(() => orderPrice(save, clean), [save, clean]);
  const asks = constraintCount(clean);
  const orders = save.market.orders ?? [];
  const pick = (k: string, label: string, opts: readonly string[] | { value: string; label: string }[], anyLabel = "any") => (
    <Field label={label}>
      <select value={String(spec[k] ?? "any")} onChange={(e) => set(k, e.target.value)}>
        <option value="any">{anyLabel}</option>
        {opts.map((o) => typeof o === "string"
          ? <option key={o} value={o}>{o}</option>
          : <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );
  const ages = Array.from({ length: AGE_CEILING - AGE_FLOOR + 1 }, (_, i) => AGE_FLOOR + i);

  return (
    <>
      <Section title="Order a woman to your preferences" right={<span className="text-[12px] dim">The brokers find her, you pay up front, and she arrives in a week or two.</span>}>
        <Card>
          <div className="grid gap-x-4 sm:grid-cols-3">
            <Field label="Age">
              <div className="flex items-center gap-2">
                <select value={String(spec.age_min ?? AGE_FLOOR)} onChange={(e) => set("age_min", Number(e.target.value))}>
                  {ages.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
                <span className="dim">to</span>
                <select value={String(spec.age_max ?? AGE_CEILING)} onChange={(e) => set("age_max", Number(e.target.value))}>
                  {ages.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
            </Field>
            {pick("from", "Where she's from", orderPlaces(save), "anywhere")}
            {pick("how", "How she came", HOWS.map((h) => ({ value: h, label: { war: "taken in a war", escapee: "caught running", refugee: "off a refugee boat" }[h] })), "however")}
            {pick("height", "Height", HEIGHTS)}
            {pick("build", "Build", BUILDS)}
            {pick("breasts", "Breasts", BREASTS)}
            {pick("hair", "Hair", HAIR_COLOURS)}
            {pick("skin", "Skin", SKIN_TONES)}
            {pick("temperament", "Temperament", TEMPERAMENTS)}
            {pick("career", "What she did before", ORDERABLE_CAREERS, "anything")}
            {pick("fetish", "Into", ORDERABLE_FETISHES.map((f) => ({ value: f.id, label: f.name })), "whatever she's into")}
          </div>
          <div className="text-[13px] mid mt-1">{describeSpec(save, clean)}.</div>
          <div className="flex items-center gap-3 mt-3">
            <span className="font-mono text-[16px] acc">¤{price.toLocaleString()}</span>
            <span className="text-[12px] dim">{asks ? `${asks} thing${asks === 1 ? "" : "s"} asked for` : "nothing in particular"} · {asks <= 1 ? "about a week" : "about two weeks"}</span>
            <Button kind="primary" disabled={save.arcology.cash < price}
              onClick={() => {
                let why = "";
                mutate((s) => { const r = placeOrder(s, clean); if (!r.ok) why = r.why ?? ""; });
                setNote(why ? `The brokers won't take it: ${why}.` : "Ordered. The brokers have started looking.");
              }}>
              order her
            </Button>
            <Button kind="ghost" size="sm" onClick={() => { setSpec({}); setNote(""); }}>clear</Button>
            <span className="text-[12px] dim">you have <Money n={save.arcology.cash} /></span>
          </div>
          {note ? <div className="text-[13px] dim mt-2">{note}</div> : null}
        </Card>
      </Section>

      <Section title="On order">
        {orders.length ? (
          <div className="space-y-2">
            {orders.map((o) => (
              <Card key={o.id}>
                <div className="flex items-center gap-3">
                  <div className="flex-1 text-[13px]">{describeSpec(save, o.spec)}</div>
                  <span className="text-[12px] dim">{o.weeks_left <= 1 ? "due next week" : `${o.weeks_left} weeks off`}</span>
                  <span className="font-mono text-[13px]">¤{o.price.toLocaleString()}</span>
                  <Button size="sm" kind="danger" onClick={() => {
                    let line = "";
                    mutate((s) => { line = cancelOrder(s, o.id); });
                    setNote(line);
                  }}>cancel · half back</Button>
                </div>
              </Card>
            ))}
          </div>
        ) : <Empty>Nothing on order.</Empty>}
      </Section>
    </>
  );
}
