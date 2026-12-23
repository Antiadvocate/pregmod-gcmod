/**
 * KINKS — every fetish turns up, fitted to who she is, and a woman with several gets all of them.
 */
import { check } from "./harness.ts";
import { generatePerson } from "../src/engine/generate.ts";
import { newGame } from "../src/engine/state.ts";
import { fit, tickAwakening, leaningOf, FETISH_BASE, preferenceLine, preferencePair } from "../src/engine/kinks.ts";
import { FETISHES } from "../src/data/intimacy.ts";
import { DOMINANT } from "../src/engine/nature.ts";
import { desireLines } from "../src/engine/sexlife.ts";

{
  const seen = new Set<string>();
  for (let i = 0; i < 3000; i++) for (const f of generatePerson({ seed: `k-${i}` }).persona.fetishes) seen.add(f.name);
  const missing = FETISHES.filter((f) => f.id !== "none" && !seen.has(f.id)).map((f) => f.id);
  check("every fetish turns up in the population", missing.length === 0, missing);
  check("and every one has odds", FETISHES.every((f) => f.id === "none" || FETISH_BASE[f.id]), FETISHES.filter((f) => f.id !== "none" && !FETISH_BASE[f.id]).map((f) => f.id));
}

{
  const dominant = (career: string) => {
    let n = 0;
    for (let i = 0; i < 1500; i++) n += generatePerson({ seed: `${career}-${i}`, career }).persona.fetishes.filter((f) => DOMINANT.has(f.name)).length;
    return n;
  };
  const dom = dominant("dominatrix"), nun = dominant("nun");
  check("a dominatrix is far likelier to be into being on top than a nun", dom > nun * 1.7, { dom, nun });
  const base = { career: "office worker", traits: [], conscience: 0.6, education: 40, intelligence: "average", attachment: "secure", attracted_to: "men", gregariousness: 0.5 };
  check("a fastidious woman is almost never into scat", fit("scat", { ...base, flaw: "fastidious" }) < 0.1);
  check("a perverted one is", fit("scat", { ...base, quirk: "perverted" }) > 2);
  check("a shamefast one doesn't want the window", fit("exhibitionism", { ...base, flaw: "shamefast" }) < 0.2);
}

{
  // A house of women with nothing in particular finds things, and different things.
  const s = newGame({ seed: "awaken", starting_slaves: 8 });
  const house = Object.values(s.people).filter((p) => p.status === "owned");
  for (const p of house) p.persona.fetishes = [{ name: "none", strength: 0, known: false }];
  for (let w = 0; w < 160; w++) { s.arcology.week++; tickAwakening(s); }
  const kinds = new Set(house.flatMap((p) => p.persona.fetishes.map((f) => f.name)).filter((x) => x !== "none"));
  check("women find tastes they didn't arrive with", house.filter((p) => p.persona.fetishes.some((f) => f.name !== "none")).length >= 6, house.map((p) => p.persona.fetishes.length));
  check("and the house doesn't all find the same one", kinds.size >= 8, [...kinds]);
}

{
  const p = generatePerson({ seed: "lean" });
  p.persona.fetishes = [{ name: "buttslut", strength: 80, known: true }, { name: "bondage", strength: 50, known: true }];
  p.acts = { anal: 12 };
  check("a scene leans to the taste that's had least done about it", leaningOf(p, 0) === "bondage", leaningOf(p, 0));
  check("and the card says she's into more than one thing", /MORE THAN ONE THING.*bondage/.test(preferenceLine(p)));
  p.persona.fetishes.push({name:"footworship",strength:1,known:false},{name:"goddess",strength:30,known:true});
  const {matchesTaste}=await import("../src/engine/preferenceList.ts");
  const {ACT_BY_ID}=await import("../src/data/intimacy.ts");
  check("ordinary grooming alone cannot fulfill foot worship",!matchesTaste("footworship",ACT_BY_ID["pedicure"]) && matchesTaste("footworship",ACT_BY_ID["worship feet"]));
  check("nursing alone does not establish a dominance relationship",!matchesTaste("mommydom",ACT_BY_ID["suckle"]) && matchesTaste("mommydom",ACT_BY_ID["mothered"]));
  const first = preferencePair(p,0,"worship feet");
  check("act cues order the entire profile, even at low strength",first.length===4 && first[0].name==="goddess" && first[1].name==="footworship",first);
  p.persona.fetishes.reverse();
  check("neither turns nor editor order rotate preferences",first.every((f,i)=>preferencePair(p,91,"worship feet")[i]===f));
  p.pursuit={week:1,stage:0,focus:"bondage",drives:{},until:0};
  check("a pending focus preserves other relevant interests",preferenceLine(p).includes("foot worship"));
  check("all four preferences reach the narrator",desireLines(p).filter(l=>l.startsWith("HER FETISH:")).length===4);
  p.pursuit.stopped=true;
  check("previously declined approaches stay closed",!preferenceLine(p));
}

{
  const {weeklyDesires, fed} = await import("../src/engine/sexlife.ts");
  const {urgeLine} = await import("../src/engine/houserules.ts");
  const {markSet} = await import("../src/engine/locks.ts");
  const {generateAsk} = await import("../src/engine/asks.ts");
  const {refresh} = await import("../src/engine/obedience.ts");
  const s = newGame({seed:"full-profile-asks",starting_slaves:1} as never);
  const p = Object.values(s.people).find(x=>x.status==="owned" && x.age>=18)!;
  p.psyche.state="intact";
  p.psyche.relaxation=4;
  p.health.recovery_weeks=0;
  p.persona.flaw=undefined;
  Object.assign(p.bond,{bond:95,fear:0,resentment:0,hope:90});
  refresh(p,s.memory[p.id]);
  s.player.body.dick=3;
  p.persona.fetishes=["dom","denial","chastity","keyholder"].map((name,i)=>({name,strength:90-i*5,known:false}));
  const offers=()=>Array.from({length:30},()=>generateAsk(s,p)).filter(x=>x?.key==="act").map(x=>x!.payload.value);
  const choices=offers();
  check("every offline intimate request picks the best fit across all four interests",choices.length>0 && choices.every(id=>id==="lock you"),choices);
  p.pursuit={week:1,until:s.arcology.week+1,stage:0,drives:{}};
  check("a paused approach stays out of offline requests and prompts",!offers().length && !urgeLine(s,p));
  p.pursuit=undefined;
  p.persona.fetishes=[{name:"keyholder",strength:300,known:false}];
  fed(p,s.arcology.week,"keyholder");
  weeklyDesires(s,p);
  check("a high strength on a legacy save is never clipped when fulfilled",p.persona.fetishes[0].strength===300);
  p.persona.fetishes[0].strength=70;
  markSet(p,"fetishes");
  weeklyDesires(s,p);
  check("editor-locked strengths survive weekly fulfillment",p.persona.fetishes[0].strength===70);
  s.bans=[{id:"test",week:s.arcology.week,words:["keyholder"],faces:[],what:"test"}];
  check("a banned singleton is absent from the urge and the narrator",!urgeLine(s,p).includes("keyholder") && !desireLines(p,s).some(l=>l.includes("keyholder")));
}
