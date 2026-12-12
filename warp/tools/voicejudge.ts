/**
 * DO THEY SOUND WRITTEN — read back any voicecheck run and score the things the complaint is
 * actually about, the same way for every run, so a before and an after can be laid side by side:
 *
 *   1. BUTTONS: how many of her longer lines end on a short sentence that sums up or turns over the
 *      one before it. Counted in code.
 *   2. SCRIPTED OR TALKING: a judge reads one reply and says whether it reads like a line written to
 *      land, or like somebody just talking.
 *   3. SURE OF HERSELF: whether she sounds certain of what she's saying. A house where every woman
 *      is certain every time is the model's own confidence, not theirs.
 *   4. FORTHCOMING: whether she gives the owner everything he asked for, helpfully. The same.
 *
 *   npm run voicejudge -- voicecheck/baseline.json voicecheck/after.json
 */
import { readFileSync } from "node:fs";

const store: Record<string, string> = {};
const g = globalThis as unknown as Record<string, unknown>;
g.localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } };
if (!("location" in g)) g.location = { origin: "http://voicejudge" };
const { setApiKey } = await import("../src/config.ts");
const { call } = await import("../src/llm.ts");
setApiKey(process.env.OPENROUTER_KEY || "proxy-injected");

const files = process.argv.slice(2).filter((a) => a.endsWith(".json"));
const JUDGE = "google/gemini-3.5-flash-lite";
const words = (t: string) => t.split(/\s+/).filter((w) => /[a-z]/i.test(w)).length;
const sentences = (t: string) => t.split(/(?<=[.!?…])\s+/).map((x) => x.trim()).filter((x) => words(x));

interface Reply { who: string; name: string; you: string; quotes: string[]; tack?: string }

const ask = async (system: string, user: string, re: RegExp): Promise<string | undefined> => {
  const res = await call({ system, user, model: JUDGE, maxTokens: 400, temperature: 0 });
  return res.ok ? (re.exec(res.text.trim().slice(-30)) ?? re.exec(res.text))?.[1].toUpperCase() : undefined;
};
const pct = (n: number, d: number) => d ? `${Math.round(100 * n / d)}%` : "–";

const rows: string[][] = [];
for (const f of files) {
  const run = JSON.parse(readFileSync(f, "utf8")) as { replies: Reply[] };
  const rs = run.replies.filter((r) => r.quotes.length);
  const longer = rs.flatMap((r) => r.quotes).filter((q) => words(q) >= 12 && sentences(q).length >= 2);
  const buttoned = longer.filter((q) => { const s = sentences(q), n = words(s[s.length - 1]), b = words(s[s.length - 2]); return n <= 6 && b >= n + 3; });
  const judged = await Promise.all(rs.map(async (r) => {
    const said = `THE OWNER SAID: "${r.you}"\n\nSHE SAID:\n${r.quotes.map((q) => `"${q}"`).join("\n")}`;
    const [scripted, sure, forth] = await Promise.all([
      ask("You read what a woman said in answer to her owner. Decide whether it reads like dialogue written for a film, where each line is shaped to land (a setup and a payoff, a neat closing line, a quotable turn of phrase), or like a real person just talking, which is looser, plainer and often a bit shapeless. Answer SCRIPTED or TALKING and nothing else.", said, /\b(SCRIPTED|TALKING)\b/i),
      ask("You read what a woman said in answer to her owner. Decide whether she sounds sure of what she is saying: she knows the answer, knows what she thinks, and says it definitely. Hesitation in the delivery (a stammer, a pause) does not count if the content is still definite. Answer SURE or UNSURE and nothing else.", said, /\b(SURE|UNSURE)\b/i),
      ask("You read what a woman said in answer to her owner. Decide whether she is being fully forthcoming: she gives him what he asked for, completely and helpfully, holding nothing back as far as you can tell, and is not steering him toward something she wants. Answer FORTHCOMING or GUARDED and nothing else.", said, /\b(FORTHCOMING|GUARDED)\b/i),
    ]);
    return { r, scripted, sure, forth };
  }));
  const share = (k: "scripted" | "sure" | "forth", v: string, of = judged) => { const j = of.filter((x) => x[k]); return pct(j.filter((x) => x[k] === v).length, j.length); };
  const who = [...new Set(rs.map((r) => r.name))];
  const tacks = new Map<string, number>();
  for (const r of rs) if (r.tack) tacks.set(r.tack, (tacks.get(r.tack) ?? 0) + 1);
  rows.push([f.replace(/^.*\//, "").replace(".json", ""), `${pct(buttoned.length, longer.length)} (${longer.length})`, share("scripted", "SCRIPTED"), share("sure", "SURE"), share("forth", "FORTHCOMING"),
    who.map((n) => `${n.split(" ")[0]} ${share("sure", "SURE", judged.filter((x) => x.r.name === n))}/${share("forth", "FORTHCOMING", judged.filter((x) => x.r.name === n))}`).join(", "),
    [...tacks].map(([k, n]) => `${k} ${n}`).join(", ") || "–"]);
}
console.log("| run | lines ending on a button | reads as scripted | sounds sure | forthcoming | per woman, sure/forthcoming | how the dice had them play it |\n|---|---|---|---|---|---|---|");
for (const r of rows) console.log(`| ${r.join(" | ")} |`);
