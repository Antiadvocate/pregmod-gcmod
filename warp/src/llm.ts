/**
 * THE MODEL CLIENT — OpenRouter, or your own machine, from the browser.
 *
 * Three things this does that a naive fetch does not, all of them learned the hard way in Weft:
 *
 *   · IT CAN FALL BACK. A narrator model that 429s or times out costs you the turn, so every call
 *     carries a fallback slot and reports which one answered.
 *   · IT STRIPS THINKING. A local reasoning model writes `<think>…</think>` straight into content,
 *     and without this the deliberation lands on the page as prose, gets stored as the turn, and is
 *     then replayed to the model as an example of how it writes.
 *   · IT NEVER THROWS AT THE CALLER. Every entry point returns a result with `ok: false` instead,
 *     because the engine's contract is that a model failure degrades one pass for one turn and
 *     never takes the week with it.
 */
import { getApiKey, getLocalEndpoint, getThinking, getYourVoice, isLocalModel, localModelId } from "./config";
import { plain } from "./engine/style";

const OR_URL = "https://openrouter.ai/api/v1/chat/completions";

export interface Usage { prompt_tokens: number; completion_tokens: number; cost?: number; /** Prompt tokens the provider served from its cache. */ cached_tokens?: number }

/** The last few calls, for seeing what a turn costs and whether the cache is being hit. */
export const llmCalls: { at: number; model: string; primary: string; reported?: string; tag: string; usage: Usage }[] = [];
function logCall(primary: string, tag: string, {model, reported, usage}: LLMResult): void {
  llmCalls.push({ at: Date.now(), primary, model, reported, tag, usage });
  if (llmCalls.length > 40) llmCalls.shift();
}
const usageOf = (u: Record<string, unknown> | undefined): Usage => {
  const d = (u?.prompt_tokens_details ?? {}) as Record<string, unknown>;
  return { prompt_tokens: Number(u?.prompt_tokens ?? 0), completion_tokens: Number(u?.completion_tokens ?? 0), cost: u?.cost as number | undefined, cached_tokens: Number(d.cached_tokens ?? u?.prompt_cache_hit_tokens ?? 0) || undefined };
};
export interface LLMResult { ok: boolean; text: string; usage: Usage; model: string; reported?: string; error?: string }

export const llmErrors: { at: number; model: string; message: string }[] = [];
function logErr(model: string, e: unknown): void {
  llmErrors.push({ at: Date.now(), model, message: String((e as Error)?.message ?? e).slice(0, 300) });
  if (llmErrors.length > 20) llmErrors.shift();
}

const REASON_TAGS = ["think", "thinking", "analysis", "reasoning", "thought", "scratchpad", "reflection"];
const OPEN_RE = new RegExp(`<(${REASON_TAGS.join("|")})\\b[^>]{0,40}>`, "i");

export function stripThinking(text: string): string {
  if (!/<\/?[a-z]/i.test(text)) return text;
  let out = text;
  for (const tag of REASON_TAGS) {
    out = out.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?</${tag}>`, "gi"), "");
  }
  const open = OPEN_RE.exec(out);
  if (open) out = out.slice(0, open.index);   // unterminated block: keep what came before it
  return out.trim() || text;
}

interface Target { url: string; headers: Record<string, string>; model: string; local: boolean }

function resolveTarget(model: string): Target {
  if (!isLocalModel(model)) {
    const key = getApiKey();
    if (!key) throw new Error("No model key set — open Settings and paste an OpenRouter key, or point Warp at a local server.");
    return {
      url: OR_URL, model, local: false,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "HTTP-Referer": location.origin, "X-Title": "Warp" },
    };
  }
  const ep = getLocalEndpoint();
  if (!ep) throw new Error(`"${model}" is a local model but no local endpoint is set.`);
  return {
    url: `${ep.url}/chat/completions`, model: localModelId(model), local: true,
    headers: { "Content-Type": "application/json", ...(ep.key ? { Authorization: `Bearer ${ep.key}` } : {}) },
  };
}

export interface CallOptions {
  sceneContext?: {owner:string; voice?:string};
  system: string;
  user: string;
  model: string;
  fallback?: string;
  json?: boolean;
  /** Short character turns reserve the response budget for visible words. */
  shortDialogue?: boolean;
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
  /** Called with each delta as it arrives. Streaming is used when this is present. */
  onDelta?: (chunk: string) => void;
  /** Called when streamed text is thrown away (a refusal) before the next model tries. */
  onReset?: () => void;
  /** Called before waiting out a rate limit, with how long and why. */
  onWait?: (ms: number, status: number) => void;
  /** Someone is sitting watching for this one: it goes ahead of background writing in the line. */
  urgent?: boolean;
  /** A mild penalty on repeating what's already been said (OpenRouter's presence_penalty). */
  presence?: number;
  /** This call writes narration: it's shown how the player writes (engine/yourvoice), when that's on. */
  narration?: boolean;
  /** A short name for the call in the log of recent calls. */
  tag?: string;
}

/** Anyone can listen for rate-limit waits (the shell shows a notice), without every caller
 *  having to pass a handler down. */
const waitListeners = new Set<(ms: number, status: number, model: string) => void>();
export function onRateWait(fn: (ms: number, status: number, model: string) => void): () => void { waitListeners.add(fn); return () => waitListeners.delete(fn); }

/** A model declining to write the scene instead of writing it. Checked on the opening of the reply
 *  only, so a character saying "I can't" in the middle of a scene is not mistaken for one. */
export function isRefusal(text: string): boolean {
  const head = text.trim().slice(0, 320).toLowerCase().replace(/[‘’]/g, "'");
  if (!head) return false;
  return /^(i'm sorry|i am sorry|sorry,|i apologi[sz]e|i can(?:'|no)t (?:write|help|create|continue|produce|assist|generate|comply|provide|do that|engage)|i won't (?:write|be able|create|continue|produce)|i'm (?:not able|unable) to|i am (?:not able|unable) to|i must decline|i will not|as an ai|i do not (?:feel comfortable|create|write|produce)|i don't (?:feel comfortable|create|write|produce))/.test(head)
    || /\b(?:i can(?:'|no)t|i won't|i'm unable to|i am unable to) (?:write|create|produce|generate|continue)[^.]{0,80}\b(?:explicit|sexual|non-?consensual|slave|minor|this (?:scene|content|request))/.test(head);
}

/** One call at a time, a moment apart. The game used to fire the week summary, the assistant's
 *  brief and the scene's bookkeeper at the same instant; bursts like that are what a provider
 *  rate-limits first.
 *
 *  Stop works while a call is still waiting its turn: it leaves the line at once rather than when
 *  everything ahead of it has finished, which with a week's letters and events queued ahead could
 *  be never. And a call somebody is sitting watching (`urgent`) goes ahead of the background
 *  writing, though never ahead of another urgent one. */
interface Job { go: () => void; urgent: boolean; fail: (e: unknown) => void }
const waiting: Job[] = [];

/** What the line is doing right now, for a screen that's waiting on it: which call, on which model,
 *  since when, and how many are queued behind it. Null when nothing is running. */
let current: { tag: string; model: string; since: number; wait?: number } | null = null;
export function nowCalling(): { tag: string; model: string; since: number; wait?: number; queued: number } | null {
  return current ? { ...current, queued: waiting.length } : null;
}

/** Every request in flight and every one waiting, so the end of the week can be stopped. */
const inflight = new Set<AbortController>();
/** Bumped by a stop, so a call that was between leaving the queue and starting is stopped too. */
let stops = 0;
export function stopAllCalls(): void {
  stops++;
  for (const c of inflight) c.abort();
  for (const j of waiting.splice(0)) j.fail(aborted());
}
let busy = false;
let lastStart = 0;
const aborted = () => Object.assign(new Error("aborted"), { name: "AbortError" });
function pump(): void {
  if (busy) return;
  const job = waiting.shift();
  if (!job) return;
  busy = true;
  job.go();
}
function queued<T>(fn: () => Promise<T>, signal?: AbortSignal, urgent = false, label?: { tag: string; model: string }): Promise<T> {
  const gen = stops;
  return new Promise<T>((ok, fail) => {
    const job: Job = {
      urgent, fail,
      go: async () => {
        try {
          if (signal?.aborted || gen !== stops) throw aborted();
          if (label) current = { ...label, since: Date.now() };
          const gap = 400 - (Date.now() - lastStart);
          if (gap > 0) await sleep(gap, signal);
          if (gen !== stops) throw aborted();
          lastStart = Date.now();
          ok(await fn());
        } catch (e) { fail(e); } finally { busy = false; current = null; pump(); }
      },
    };
    if (signal?.aborted) { fail(aborted()); return; }
    signal?.addEventListener("abort", () => {
      const i = waiting.indexOf(job);
      if (i >= 0) { waiting.splice(i, 1); fail(aborted()); }
    }, { once: true });
    const at = urgent ? waiting.findIndex((j) => !j.urgent) : -1;
    waiting.splice(at < 0 ? waiting.length : at, 0, job);
    pump();
  });
}

/** How long one request may take before it's cut off: long enough for a slow model writing a long
 *  chapter, short enough that one dead connection can't hold up every call behind it for good.
 *  A streamed reply may go quiet for a minute and a half between pieces before it's dropped. */
const REQUEST_LIMIT_MS = 240_000;
const STREAM_IDLE_MS = 90_000;

/**
 * WHO THE OWNER IS, on every call. The game sets it from the save (engine/you.ts ownerLine) and it
 * is appended to every system prompt unless the prompt already carries it, so no scene, memory,
 * saga or ask has to remember to say what body the player has.
 */
let ownerContext = "";
export function setOwnerContext(text: string): void { ownerContext = text; }

/** How the player writes, for narration calls only. Set from the save (engine/yourvoice); goes at the
 *  end of the system prompt, which stays the same all week, so the provider's cache keeps it. */
let voiceContext = "";
export function setVoiceContext(text: string): void { voiceContext = text; }
export const voiceContextNow = () => voiceContext;
const OWNER_MARK = "THE OWNER. This is the player";

/** A prompt that already says who the owner is (the scene digest does) still gets the rest of what
 *  follows it: the owner's skills, the small household, the marriage. Those used to be dropped with
 *  the owner's description whenever the prompt carried its own, so the narrator never heard them. */
export function withOwner<T extends { system: string; user: string }>(raw: T): T {
  if (!ownerContext) return raw;
  const has = raw.system.includes(OWNER_MARK) || raw.user.includes(OWNER_MARK);
  if (!has) return { ...raw, system: `${raw.system}\n\n${ownerContext}` };
  const rest = ownerContext.split(/\n\n+/).filter((part) => !part.includes(OWNER_MARK) && !raw.system.includes(part.slice(0, 60)) && !raw.user.includes(part.slice(0, 60)));
  return rest.length ? { ...raw, system: `${raw.system}\n\n${rest.join("\n\n")}` } : raw;
}

export async function call(raw: CallOptions): Promise<LLMResult> {
  const context=raw.sceneContext;
  const owned=context ? {...raw, system:[raw.system,context.owner].filter(Boolean).join("\n\n")} : withOwner(raw);
  const voice=context ? context.voice : voiceContext;
  const opts = owned.narration && voice && getYourVoice() ? { ...owned, system: `${owned.system}\n\n${voice}` } : owned;
  const chain = [opts.model, opts.fallback].filter(Boolean) as string[];
  let lastErr = "";
  for (const model of chain) {
    try {
      const res = await queued(() => once({ ...opts, model, onWait: (ms, st) => { if (current) current.wait = Date.now() + ms; opts.onWait?.(ms, st); } }), opts.signal, opts.urgent, { tag: opts.tag ?? (opts.json ? "bookkeeping" : "writing"), model });
      // A refusal is not a scene. Try the fallback model; if that refuses too, the caller gets a
      // failure and uses the game's own written version instead of printing the refusal.
      if (!opts.json && isRefusal(res.text)) {
        lastErr = `${model} refused to write this`;
        logErr(model, new Error(`refused: ${res.text.slice(0, 160)}`));
        opts.onReset?.();
        continue;
      }
      logCall(opts.model, opts.tag ?? (opts.narration ? "narration" : opts.json ? "json" : "prose"), res);
      // Every reply loses the dashes and the markdown before anything keeps it.
      return { ...res, text: plain(res.text) };
    } catch (e) {
      // Stopped by the player: don't try the fallback, just stop.
      if (opts.signal?.aborted || (e as Error)?.name === "AbortError" && !(e as { timedOut?: boolean }).timedOut) return { ok: false, text: "", usage: { prompt_tokens: 0, completion_tokens: 0 }, model, error: "stopped" };
      lastErr = String((e as Error)?.message ?? e);
      logErr(model, e);
    }
  }
  return { ok: false, text: "", usage: { prompt_tokens: 0, completion_tokens: 0 }, model: chain[0] ?? "", error: lastErr };
}

/** How long to wait before retrying a 429/503: the server's Retry-After or reset header if it
 *  sent one, else 3s then 8s. Never more than 20s. */
function retryDelay(res: Response, tries: number): number {
  const after = Number(res.headers.get("retry-after"));
  if (after > 0) return Math.min(20000, after * 1000);
  const reset = Number(res.headers.get("x-ratelimit-reset"));
  if (reset > 1e12) return Math.min(20000, Math.max(1000, reset - Date.now()));
  return [3000, 8000, 15000][tries] ?? 15000;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((ok, fail) => {
    const id = setTimeout(ok, ms);
    signal?.addEventListener("abort", () => { clearTimeout(id); fail(Object.assign(new Error("aborted"), { name: "AbortError" })); }, { once: true });
  });
}

async function once(raw: CallOptions): Promise<LLMResult> {
  // The player's Stop, and the time limit, both end the request.
  const ctl = new AbortController();
  inflight.add(ctl);
  let timedOut = false;
  const cut = () => { timedOut = true; ctl.abort(); };
  let timer = setTimeout(cut, REQUEST_LIMIT_MS);
  const onStop = () => ctl.abort();
  if (raw.signal?.aborted) ctl.abort(); else raw.signal?.addEventListener("abort", onStop, { once: true });
  try {
    return await onceWith({ ...raw, signal: ctl.signal }, () => { clearTimeout(timer); timer = setTimeout(cut, STREAM_IDLE_MS); });
  } catch (e) {
    if (timedOut) throw Object.assign(new Error(`${raw.model} took too long to answer and was cut off`), { name: "AbortError", timedOut: true });
    throw e;
  } finally {
    clearTimeout(timer);
    inflight.delete(ctl);
    raw.signal?.removeEventListener("abort", onStop);
  }
}

async function onceWith(opts: CallOptions, alive: () => void): Promise<LLMResult> {
  const t = resolveTarget(opts.model);
  const body: Record<string, unknown> = {
    model: t.model,
    messages: [{ role: "system", content: opts.system }, { role: "user", content: opts.user }],
    temperature: opts.temperature ?? (opts.json ? 0.2 : 0.9),
    max_tokens: opts.maxTokens ?? (opts.json ? 2400 : 1400),
    stream: !!opts.onDelta,
  };
  if (opts.json) body.response_format = { type: "json_object" };
  if (opts.presence) body.presence_penalty = opts.presence;
  if (!t.local) body.usage = { include: true };
  // Thinking: OpenRouter takes a unified `reasoning` field; local servers (llama.cpp, KoboldCpp,
  // LM Studio) take the chat template's enable_thinking switch for Qwen-style models.
  const current = getThinking();
  const thinking = opts.shortDialogue && current === "model" && t.model.startsWith("deepseek/deepseek-v4.1-flash") ? "off" : current;
  if (thinking !== "model") {
    if (t.local) body.chat_template_kwargs = { enable_thinking: thinking !== "off" };
    else body.reasoning = thinking === "off" ? { enabled: false } : { effort: "low" };
  }

  const send = () => fetch(t.url, { method: "POST", headers: t.headers, body: JSON.stringify(body), signal: opts.signal });
  let res = await send();
  // A model or server that rejects the thinking switch gets the call again without it.
  if (!res.ok && res.status === 400 && (body.reasoning || body.chat_template_kwargs)) {
    delete body.reasoning; delete body.chat_template_kwargs;
    res = await send();
  }
  // Rate-limited or overloaded: wait what the server asks (up to 20 seconds) and try again, twice.
  for (let tries = 0; !res.ok && [429, 502, 503].includes(res.status) && tries < 3; tries++) {
    const wait = retryDelay(res, tries);
    opts.onWait?.(wait, res.status);
    for (const fn of waitListeners) fn(wait, res.status, opts.model);
    await sleep(wait, opts.signal);
    res = await send();
  }
  if (!res.ok) {
    const raw = await res.text();
    const detail = raw.slice(0, 300);
    if (res.status === 429) {
      // OpenRouter says which provider refused and passes on what that provider said.
      let who = "", said = "";
      try { const j = JSON.parse(raw); who = j?.error?.metadata?.provider_name ?? ""; said = String(j?.error?.metadata?.raw ?? j?.error?.message ?? "").slice(0, 200); } catch { said = detail; }
      const free = /:free\b/.test(opts.model);
      throw new Error(`rate limited on ${opts.model}${who ? ` by ${who}` : ""}: ${said || detail}. ${free
        ? "Free (:free) models on OpenRouter allow about 20 requests a minute and only a small daily allowance on top of that. "
        : who ? `That's ${who}, the company running the model, saying it's busy, rather than anything wrong with your account, and the model's OpenRouter page shows which other providers host it. ` : "The provider running this model is limiting requests right now, which is their doing rather than anything wrong with your account. "}When this happens, a fallback model set in Settings takes over for as long as it lasts.`);
    }
    throw new Error(`${res.status} ${detail}`);
  }

  if (!opts.onDelta) {
    let json = await res.json();
    // A reasoning model left to think as much as it likes can spend the whole token budget thinking
    // and hand back nothing. deepseek-v4.1-flash did that on every card rewrite and every judge call,
    // silently, so cards never grew. Ask once more with thinking switched off.
    // A JSON answer cut off at the limit is no better than none, so that is asked again too, with
    // twice the room.
    // Narration cut off at the limit is asked again as well: the thinking had eaten the room, and what
    // came back was a scene that stopped mid-sentence, or only the hidden plan and no scene at all.
    const cutOff = (j: typeof json) => j?.choices?.[0]?.finish_reason === "length" && (opts.json || opts.narration || !String(j?.choices?.[0]?.message?.content ?? "").trim());
    for (let tries = 0; cutOff(json) && !opts.shortDialogue && !t.local && tries < 2; tries++) {
      body.reasoning = { enabled: false };
      body.max_tokens = Math.min(16000, Number(body.max_tokens) * 2);
      const again = await send();
      if (!again.ok) break;
      json = await again.json();
    }
    const text = opts.shortDialogue && cutOff(json) ? "" : String(json?.choices?.[0]?.message?.content ?? "");
    return {
      ok: true, text: opts.json ? text : stripThinking(text), model: opts.model,
      reported: typeof json?.model === "string" ? json.model : undefined,
      usage: usageOf(json?.usage),
    };
  }

  // streaming
  let full = "", reported: string | undefined, usage: Usage = { prompt_tokens: 0, completion_tokens: 0 };
  const read = async (r: Response): Promise<string> => {
    const reader = r.body?.getReader();
    if (!reader) throw new Error("no stream body");
    const dec = new TextDecoder();
    let buf = "", finish = "";
    full = "";
    reported = undefined;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      alive();
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === "[DONE]") continue;
        try {
          const j = JSON.parse(payload);
          if (typeof j?.model === "string" && j.model) reported = j.model;
          const delta = j?.choices?.[0]?.delta?.content;
          if (delta) { full += delta; opts.onDelta!(delta); }
          if (j?.choices?.[0]?.finish_reason) finish = String(j.choices[0].finish_reason);
          if (j?.usage) usage = usageOf(j.usage);
        } catch { /* keep-alive comment or partial frame */ }
      }
    }
    return finish;
  };
  // Narration that ran out of room (the thinking ate it) is asked once more with the thinking off
  // and twice the room, the same as the unstreamed path does.
  if ((await read(res)) === "length" && opts.narration && !t.local) {
    body.reasoning = { enabled: false };
    body.max_tokens = Math.min(16000, Number(body.max_tokens) * 2);
    const again = await send();
    if (again.ok) { opts.onReset?.(); await read(again); }
  }
  return { ok: true, text: stripThinking(full), model: opts.model, reported, usage };
}

/** Parse JSON out of a model response that may be wrapped in prose or a fence. Returns null rather
 *  than throwing: a malformed diff degrades one pass, never the turn. */
export function parseJson<T>(text: string): T | null {
  if (!text) return null;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(body.slice(start, end + 1)) as T; } catch { /* fallthrough */ }
  // one repair pass: trailing commas are the single most common malformation
  try { return JSON.parse(body.slice(start, end + 1).replace(/,\s*([}\]])/g, "$1")) as T; } catch { return null; }
}

/* ── THE MODEL LIST ───────────────────────────────────────────────────────────────────────── */

export interface ModelInfo {
  id: string;
  name: string;
  /** USD per million tokens, input and output. Undefined for local models. */
  price_in?: number;
  price_out?: number;
  context?: number;
  local?: boolean;
  /** What it can produce: "text", "image". From OpenRouter's architecture.output_modalities. */
  output?: string[];
}

const MODEL_CACHE = "warp-openrouter-models-v2";
const DAY = 24 * 60 * 60 * 1000;

/** OpenRouter's public catalogue. It needs no key; cached for a day so Settings opens instantly. */
export async function listOpenRouterModels(force = false): Promise<ModelInfo[]> {
  if (!force) {
    try {
      const raw = localStorage.getItem(MODEL_CACHE);
      if (raw) {
        const c = JSON.parse(raw) as { at: number; models: ModelInfo[] };
        if (Date.now() - c.at < DAY && c.models?.length) return c.models;
      }
    } catch { /* no storage, or junk in it: fetch */ }
  }
  const res = await fetch("https://openrouter.ai/api/v1/models");
  if (!res.ok) throw new Error(`OpenRouter model list: ${res.status}`);
  const json = await res.json();
  const per = (x: unknown) => { const n = Number(x); return Number.isFinite(n) && n >= 0 ? +(n * 1e6).toFixed(3) : undefined; };
  const models: ModelInfo[] = (json?.data ?? [])
    .filter((m: { id?: string }) => m?.id)
    .map((m: { id: string; name?: string; context_length?: number; pricing?: { prompt?: string; completion?: string }; architecture?: { output_modalities?: string[] } }) => ({
      id: m.id, name: m.name ?? m.id, context: m.context_length,
      price_in: per(m.pricing?.prompt), price_out: per(m.pricing?.completion),
      output: m.architecture?.output_modalities,
    }))
    .sort((a: ModelInfo, b: ModelInfo) => a.id.localeCompare(b.id));
  try { localStorage.setItem(MODEL_CACHE, JSON.stringify({ at: Date.now(), models })); } catch { /* fine */ }
  return models;
}

/** Whatever the local OpenAI-compatible server says it has loaded, as `local/<id>`. */
export async function listLocalModels(): Promise<ModelInfo[]> {
  const ep = getLocalEndpoint();
  if (!ep) return [];
  const res = await fetch(`${ep.url}/models`, { headers: ep.key ? { Authorization: `Bearer ${ep.key}` } : {} });
  if (!res.ok) throw new Error(`local model list: ${res.status}`);
  const json = await res.json();
  return (json?.data ?? []).filter((m: { id?: string }) => m?.id)
    .map((m: { id: string }) => ({ id: `local/${m.id}`, name: `${m.id} (local)`, local: true }));
}
