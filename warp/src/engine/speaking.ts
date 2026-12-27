import { OTHERS_RE } from "./alone";
import type { Person } from "./types";
import { disposition, subjects, NARRATION } from "./dialogue";
import { brief } from "./agreements";
import { parseJson } from "../llm";

// A conversation gives the floor to one person. Scene narration, walking,
// directed actions and cutscenes keep their separate contracts.
export const SCENE_TOKENS=1400;
export interface Floor {
  contributing?: boolean;
  // Empty suppresses a second prompt after a boundary or resolved action.
  activePreferences?: string[];
  profile?: string;
  continuation?: boolean;
  tokens: number;
  direction: string;
  mute: boolean;
  correction: boolean;
}

// Only live conversations invite initiative. Keep consultations focused.
// Treat feedback on delivery as a change of direction, not a new subject.
export function repetitionFeedback(input:string) {
  const line=input.trim().replace(/’/g,"'");
  return /^(?:a )?parrot[.!? ]*$/i.test(line) ||
    /\b(?:like a parrot|you(?:'re| are) (?:just )?(?:a parrot|(?:still )?(?:repeating|echoing|parroting) (?:me|yourself|what I say|my words))|(?:stop|quit|don't|do not) (?:just )?(?:repeat(?:ing)?|echo(?:ing)?|parrot(?:ing)?)(?:\s+(?:me|yourself|my words|what I say)|(?=[.!?]|$))|you keep (?:repeating|echoing|parroting)|you(?:'re| are) being repetitive)\b/i.test(line);
}

const normalize=(s:string)=>s.toLowerCase().replace(/[’']/g,"").replace(/[^\p{L}\p{N}]+/gu," ").trim();
const gestures=[
  /\bshifts? (?:her|his|their) weight\b/i, /\btilts? (?:her|his|their) head\b/i,
  /\b(?:half[- ]?)?steps? (?:in|closer)\b/i,
  /\b(?:voice drops|lowers? (?:her|his|their) voice)\b/i,
  /\b(?:bobs?|bobbing)\b/i, /\b(?:lips?|mouth) twitch(?:es)?\b/i,
  /\b(?:eyes|gaze) (?:flick|drop|dart)s?\b/i,
];

// A style issue earns at most one rewrite. It never invalidates a reply.
export function dialogueIssue(input:string,prose:string,recent:string[]):string {
  const quoted=/["“]([^"”]+)["”]/g;
  const speech=quoted.exec(prose)?.[1] ?? prose;
  const player=" "+normalize(input).replace(/\byour\b/g,"my")+" ";
  const first=normalize(speech.split(/[.!?…,;:—]/,1)[0]);
  const feedback=repetitionFeedback(input);
  const copying=first && first.split(" ").length<=6 && player.includes(" "+first.replace(/\byour\b/g,"my")+" ");
  const requested=/\b(?:repeat after me|repeat (?:that|it|what I said)|say it back|say after me|quote me)\b/i.test(input);
  if(!requested && ((feedback && /\b(?:parrot\w*|repeat\w*|echo\w*)\b/i.test(speech)) ||
    (copying && (/\b(?:she|he) (?:echoes|repeats)\b/i.test(prose) || /[.!?…]\s*(?:so|maybe you|you (?:mean|want|think))\b/i.test(speech)))))
    return "Start with an original answer. Skip the quotation, the commentary on wording and guesses about the player's intent.";
  if (!requested && normalize(prose).length>=75 && recent.some(x=>normalize(x)===normalize(prose)))
    return "That whole reply already happened. Start from its result and give her a fresh response.";
  const narration=(s:string)=>s.replace(quoted," ");
  const older=recent.slice(-3).map(narration);
  const now=narration(prose);
  if(gestures.some(re=>re.test(now) && older.filter(x=>re.test(x)).length>=2))
    return "A gesture has already appeared in two recent turns. Omit the repeated movement. Speech alone can carry this reply.";
  return "";
}

interface Conversation { persuasion?: number; recent:string; step:number; alone?:boolean; pending?:boolean }
export function floorFor(p:Person, input:string, chat?:Conversation):Floor {
  if(repetitionFeedback(input))return {tokens:SCENE_TOKENS,mute:p.body.voice===0,correction:true,
    direction:"The player is correcting the delivery. Drop the previous pursuit. No new physical action, joke, mimicry or commentary about their wording. Give a fresh direct answer to the last real question if one remains, otherwise acknowledge briefly or stay quiet. Leave aim and pending empty."};
  const d=disposition(p);
  const ranked=subjects(p,input,chat?.recent).filter(x=>!chat?.alone || !OTHERS_RE.test(x.text));
  const topic=ranked.find(x=>x.direct && x.kind!=="current concern");
  const invited=/\b(?:tell me (?:about|everything|more|the whole)|walk me through|in detail|how did|what happened|why do you|go on|explain how)\b/i.test(input);
  const correction=/\b(?:didn['’]?t ask|stop explaining|just answer|post hoc|keep it short|too much|cut it out)\b/i.test(input);
  const tiny=input.trim().split(/\s+/).length<=3 && !input.includes("?");
  const room=!correction && !brief(p) && (invited || !!topic && d.expansive);
  const line=input.trim();
  if (chat && /^(?:please )?(?:continue|keep going|go on|go ahead|carry on|don['’]?t stop)(?: please)?[.! ]*$/i.test(line))
    return {continuation:true,tokens:SCENE_TOKENS,correction:false,mute:p.body.voice===0,
      direction:"Continue from the last concrete moment. The cue to continue leaves any outstanding player decision unanswered. Advance the ongoing action or finish the thought. Do not restart it or announce what you are about to do. If there is an action in progress, show how it develops and where it leaves everyone. Include narrator prose in before or act. Speech is optional."};
  const greetingName=line.match(/^(?:hey|hi|hello|good (?:morning|afternoon|evening))(?:[, ]+(.+?))?[.!?]*$/i);
  const greeting=!!greetingName && (!greetingName[1] || !line.includes("?") && greetingName[1].split(/\s+/).length<=2);
  const opening=greeting || /^(?:what['’]?s (?:up|on your mind|new)|how (?:are you|is it going)|anything (?:else|on your mind)|let['’]?s talk|so|anyway|well|…|\.{2,})[ .!?]*$/i.test(line);
  const canLead=chat && !chat.pending && !correction && !brief(p) && p.body.voice!==0 &&
    d.pressure<.6 && d.bandwidth>.4 && p.health.energy>=25 && !p.health.recovery_weeks;
  // A successful appeal can draw out a reserved speaker. A failed one
  // cannot hand them an unsolicited new topic.
  const drive=chat?.persuasion===0 ? 1 : chat?.persuasion===2 ? 0 : .6*d.initiative+.4*d.social;
  if(canLead && opening && !topic && drive>=.38) {
    const fresh=ranked.filter(x=>!x.context && !x.direct && x.kind!=="current concern" && x.text.trim() &&
      (x.kind!=="goal" || d.disclosure>=.35));
    const seed=fresh.length ? fresh[chat.step % Math.min(3,fresh.length)] : undefined;
    const focus=seed ? "Her "+seed.kind+": "+seed.text+"." : "The recent subject is spent. Leave it alone. Show interest in the person here instead.";
    return {tokens:SCENE_TOKENS,correction:false,mute:false,contributing:true,
      direction:"Take the lead. "+focus+" Start with your own opinion about the interest if supplied. In that case use a statement only. Otherwise ask something you really want to know. Never characterize the player. Interests tell you what you like. They supply zero possessions, projects or anecdotes. Skip setup, metaphors, polls and either-or questions. If the player raised something specific, stay with that instead."};
  }
  // A follow-up already supplies the subject. Extend it without changing people
  // or treating a question as evidence that something happened.
  const question=line.endsWith("?");
  const handoff=/\?["”]?\s*$/.test(chat?.recent ?? "");
  if(canLead && !room && !opening && drive>=.32 && (question || !tiny && !handoff && drive>=.52)) {
    const bridge=chat?.persuasion==null && !question && drive>.6 && ranked.find(x=>x.kind!=="current concern" && !x.context && !x.direct);
    const connection=bridge ? " If it connects naturally, bring up your own "+bridge.kind+" ("+bridge.text+")." : "";
    return {tokens:SCENE_TOKENS,correction:false,mute:false,contributing:true,
      direction:"Respond first. Stay with the same subject and contribute one thing of your own: what you want, a different take or something you genuinely want to find out. Let your strongest relevant motive shape which. Keep different people distinct. If the record only mentions somebody else, basis must be empty. With no basis about a person, give only your uncertainty and a first-person wish. Zero claims about them, even their tenure. If unsure, say so. Never transfer events between them or assume what someone else feels. Skip the extra thought for a simple fact, order, refusal or goodbye."+connection};
  }
  const done=chat && !chat.pending && /^(?:ok(?:ay)?|alright|got it|thanks?)[.! ]*$/i.test(line);
  const direction=correction ? "React in her own way. Answer a factual question with just the fact. If she speaks, leave act empty. No explanation, defence or new subject." :
    room ? "Develop the parts she cares about in two or three short paragraphs in her own words using the record. Only use an anecdote if the facts supply it."+(topic ? " Relevant to her: "+topic.text : "") :
    done ? "Only a direct offer or request in the immediately preceding line allows action. A status update is never an offer. Otherwise return empty strings in all fields." :
    opening && chat ? "Respond in character. Give a pending choice priority. A greeting can be brief." :
    "Respond to the substance of the exchange. Follow through on an accepted offer. Let her finish what she has to say or do.";
  return {correction,tokens:SCENE_TOKENS,direction,mute:p.body.voice===0};
}

export const SPEAKER = `You continue a scene as both narrator and the character taking this turn. Narration is present tense, referring to the character by name or pronoun and to the player as "you". Her dialogue is first person. Never supply the player's reaction, thoughts, speech or next move.
${NARRATION}
She knows what she witnessed, heard or remembers. A belief can be wrong. A question, an occupation and a hobby supply no evidence of past events. Keep the player's private narration and everyone else's memories outside her knowledge. Use WHERE THE SCENE IS and HER OWN LIFE to ground her response. Respect HOW SHE TAKES ORDERS. Leave gaps in the record open.
Answer what the player meant in her own words. Let her have opinions and get things wrong. She can know what she wants to do without understanding why. A preference can shape her timing, initiative, hesitation or refusal without her naming it. Arousal alone never authorizes contact. Respect a change of subject.
Let dialogue stand on its own when nothing moves. When an offer is accepted, show her following through as far as she can. Stop where the player needs to act. Trust and conflict can develop over several scenes. A bare acknowledgement with nothing outstanding can end the exchange. Leave all fields empty in that case.
Return one JSON object with string fields in reading order:
"basis": copy the relevant facts and any objects used from the record. These are the only props available. If none, use an empty string. An occupation supplies no tools, habits, income or events. A question supplies no evidence. Admit uncertainty when needed.
"aim": what she consciously intends to do next, if anything. Deeper motives may be unclear even to her. Keep the reasoning private. Preserve unfinished goals while they fit. Use an empty string for unrelated exchanges or dropped, declined or fulfilled goals. Never include instructions or presumed events.
"before": narrator prose leading into her words or describing a silent action. Use her body and position for detail. Use only the listed objects. For an introduction or a question about her life, keep hands and props out of it unless the player has already described a physical action.
"say": only what she says aloud, without quotation marks, tags or stage directions. Separate spoken paragraphs with \\n\\n inside this one string. Leave empty when speech is unnecessary.
"act": narrator prose continuing the action after speech. Keep physical continuity with "before". Never repeat the same action.
"pending": the specific choice she has actually offered and the player still needs to answer. Leave empty once answered.
Use empty strings for unused fields. Paragraph breaks are welcome. Only leave both narrative fields empty for pure conversation or silence. Write all dialogue in say. Both narrative fields must be plain prose without quotations or asterisks.
Before returning, if she chose a move, show its effect in her speech or action now. Private thoughts alone do not advance a scene. Check every prop, past event and habit against the record. Remove anything inferred from the setting or occupation. For a personal question develop an opinion on known facts instead of inventing an anecdote. For physical scenes concentrate on motion, contact and changes in position.`;

export function instruction(f:Floor, name:string,previousAim?:string) {
  const profile=f.profile ? "Private profile: "+f.profile+". "+(previousAim ? "Her underlying wish: "+JSON.stringify(previousAim)+". Keep the same direction while it fits. " : "")+
    "The profile shapes one underlying wish. Use the whole profile to recognize opportunities in the current action, even outside the emphasis. Combine relevant interests into one choice. The immediate situation overrides the previous wish. Show only the next natural development. A wish is neither history nor permission. Never add bystanders or arrangements. " : "";
  const plan=previousAim && !f.profile && !f.correction ? "Her unfinished intention was "+JSON.stringify(previousAim)+". Drop it when answered, declined or overtaken. " : "";
  return "Character: "+name+". "+profile+plan+f.direction+(f.mute ? " Unable to speak. Leave say empty." : "");
}

const count=(s:string)=>s.trim() ? s.trim().split(/\s+/).length : 0;
export interface Exchange { prose:string; aim?:string; pending?:string; quiet?:boolean; invalid?:boolean }
// Normalize only the narrator's visible fields. Never stringify arbitrary
// objects, or try to guess where an unterminated private string ends.
function visibleField(value: unknown): string | undefined {
  if (Array.isArray(value) && value.every(x => typeof x === "string")) value = value.join("\n");
  if (typeof value !== "string") return undefined;
  return value.replace(/\*+/g,"").trim();
}

function exchangeObject(text:string) {
  const parsed = parseJson<Record<string,unknown>>(text);
  if (parsed || !text.startsWith("{")) return parsed;
  // Some local models emit literal line breaks in strings or stop just
  // before the closing brace. Still require a complete JSON string value.
  let quoted=false, escaped=false, fixed="";
  for (const ch of text) {
    if (quoted && /[\r\n\t]/.test(ch)) fixed+=JSON.stringify(ch).slice(1,-1);
    else fixed+=ch;
    if (!escaped && ch==='"') quoted=!quoted;
    escaped=!escaped && ch==="\\";
  }
  if (quoted) return null;
  return parseJson<Record<string,unknown>>(fixed.endsWith("}") ? fixed : fixed+"}");
}

export function readExchange(raw:string,f:Floor):Exchange {
  const t=raw.trim().replace(/^```(?:json|text|plaintext|markdown|md)?\s*\n([\s\S]*?)\n\s*```$/i,"$1").trim();
  if(t==="OPTIONS: QUIET" || t==="QUIET") return {prose:"",quiet:true};
  const obj=exchangeObject(t);
  const bad={prose:"",invalid:true};
  if(!obj) {
    // Legacy plain text can carry a plan and options for the scene parser.
    const visible=t.split(/\n\s*OPTIONS:/i)[0].replace(/<plan>[\s\S]*?<\/plan>/gi,"").trim();
    if(!visible || /[{}]|^\s*(?:```|\[|(?:player|aim|pending|before|say|act)\s*:)/im.test(visible.replace(/\*/g,"")) ||
       /<\/?plan\b/i.test(visible)) return bad;
    return {prose:t};
  }
  const fields=[obj.before ?? obj.narration, obj.say ?? obj.dialogue, obj.act ?? obj.action];
  const parts=fields.map(visibleField);
  const [before,spoken,act]=parts.map(x=>x??"");
  const say=spoken.replace(/^["“]([\s\S]*)["”]$/,"$1").trim();
  if(parts.every(x=>x===undefined) ||
     parts.some(x=>x && /[<>]|\b(?:OPTIONS|CAST|PLAYER|AIM|PENDING)\s*:/i.test(x)) ||
     (f.mute && (say || /["“”]/.test(before+act))))return bad;
  if(f.continuation && say && !before && !act)return bad;
  if(!before && !say && !act) {
    if(fields.some((x,i)=>x!=null && parts[i]===undefined)) return bad;
    return {prose:"",quiet:true};
  }
  const aim=!f.correction && typeof obj.aim==="string" && !/[<>\r\n]/.test(obj.aim) && obj.aim.length<=400 ? obj.aim.trim() : undefined;
  const pending=!f.correction && typeof obj.pending==="string" && !/[<>\r\n]/.test(obj.pending) && count(obj.pending)<=16 ? obj.pending.trim() : "";
  return {prose:[before,say && '"'+say+'"',act].filter(Boolean).join("\n"),aim,pending:pending||undefined};
}
