import { check } from "./harness";
import { newGame } from "../src/engine/state";
import { placeOrder, cancelOrder, tickOrders, orderPrice, orderPlaces, describeSpec, HAIR_COLOURS, SKIN_TONES } from "../src/engine/customorders";
import { NATIONS } from "../src/data/people";
import type { SaveState } from "../src/engine/types";

function game(): SaveState {
  const s = newGame({ seed: "orders", starting_slaves: 2 } as never);
  s.arcology.cash = 200000;
  return s;
}
const nationIn = (t: string) => NATIONS.find((n) => t.includes(n.name))?.name;

{
  const s = game();
  const spec = { age_min: 20, age_max: 24, from: "region:steppe", how: "war", fetish: "masochist", breasts: "huge", height: "tall", hair: "red" };
  const price = orderPrice(s, spec);
  const cash = s.arcology.cash;
  const r = placeOrder(s, spec);
  check("placing an order charges the quoted price", r.ok && s.arcology.cash === cash - price && price > 0, { r, price, cash: s.arcology.cash });
  check("and queues it for two weeks", s.market.orders.length === 1 && s.market.orders[0].weeks_left === 2 && s.market.orders[0].id === r.id);
  const before = Object.keys(s.people).length;
  const first = tickOrders(s);
  check("nothing arrives after one week", first.length === 0 && Object.keys(s.people).length === before && s.market.orders[0].weeks_left === 1);
  s.arcology.week += 1;
  const lines = tickOrders(s);
  const fresh = Object.values(s.people).filter((p) => p.origin.acquired_how === "ordered to the owner's preferences");
  const p = fresh[0];
  check("she arrives when it's due, and the order is gone", lines.length === 1 && fresh.length === 1 && s.market.orders.length === 0, lines);
  check("owned, and added like a bought woman", p.status === "owned" && !!s.memory[p.id] && p.origin.acquired_week === s.arcology.week && p.economics.price_paid === price);
  check("in the age range", p.age >= 20 && p.age <= 24, p.age);
  check("from the region asked for, the way asked", p.origin.from === "the Steppe, in the Old World" && p.origin.how === "war", p.origin);
  check("with the fetish at 70 or more", p.persona.fetishes.some((f) => f.name === "masochist" && f.strength >= 70), p.persona.fetishes);
  check("and the body asked for", p.body.boobs > 1000 && p.body.height_cm > 170 && p.body.hair_color === "red", [p.body.boobs, p.body.height_cm, p.body.hair_color]);
  check("a woman", p.body.vagina !== null && p.body.dick === null);
  check("the report line names no country", /^The woman you ordered has arrived: .+, \d+, from the Steppe, in the Old World\.$/.test(lines[0]) && !nationIn(lines[0]), lines[0]);
}
{
  const s = game();
  const city = s.arcology.neighbours[0];
  if (city) {
    placeOrder(s, { from: `city:${city.id}`, age_min: 18, age_max: 18 });
    tickOrders(s); tickOrders(s);
    const p = Object.values(s.people).find((x) => x.origin.acquired_how === "ordered to the owner's preferences")!;
    check("a Free City order comes from that city, and is 18", p.origin.from === `${city.name}, a Free City` && p.age === 18 && p.origin.how !== "refugee", p.origin);
  }
}
{
  const s = game();
  placeOrder(s, {});
  check("an empty order is quick", s.market.orders[0].weeks_left === 1);
  const got = tickOrders(s);
  const p = Object.values(s.people).find((x) => x.origin.acquired_how === "ordered to the owner's preferences")!;
  check("and still delivers a grown woman from somewhere real", got.length === 1 && p.age >= 18 && !!p.origin.from && !nationIn(p.origin.from), p?.origin);
}
{
  const s = game();
  s.arcology.cash = 10;
  const r = placeOrder(s, { breasts: "huge" });
  check("refused when you're broke", !r.ok && s.arcology.cash === 10 && s.market.orders.length === 0, r);
}
{
  const s = game();
  const r = placeOrder(s, { build: "curvy", skin: "dark" });
  const price = s.market.orders[0].price;
  const cash = s.arcology.cash;
  const line = cancelOrder(s, r.id!);
  check("cancelling refunds half", s.arcology.cash === cash + Math.round(price / 2) && s.market.orders.length === 0, line);
}
{
  const s = game();
  const offered = [...orderPlaces(s).map((x) => x.label), ...HAIR_COLOURS, ...SKIN_TONES,
    describeSpec(s, { from: "region:delta", how: "refugee", hair: "blonde", skin: "pale", career: "nurse", fetish: "boobs" })].join(" | ");
  check("the order form never offers a country", !nationIn(offered), nationIn(offered));
  let bad = "";
  for (let i = 0; i < 6; i++) {
    placeOrder(s, { skin: SKIN_TONES[i % SKIN_TONES.length] });
    for (const l of tickOrders(s)) if (nationIn(l)) bad = l;
  }
  for (const p of Object.values(s.people)) if (p.origin.from && nationIn(p.origin.from)) bad = p.origin.from;
  check("no delivered woman is from a country", bad === "", bad);
}
