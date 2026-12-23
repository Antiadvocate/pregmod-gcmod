import { OTHERS_RE } from "./alone";
import type { Person } from "./types";
import { disposition, subjects } from "./dialogue";
import { liveDials } from "./speech";
import { brief } from "./agreements";
import { parseJson } from "../llm";

// A conversation gives the floor to one person. Scene narration, walking,
// directed actions and cutscenes keep their separate contracts.
export interface Floor {
  contributing?: boolean;
  // An empty draw is deliberate. Do not inject the old strongest-only cue.
  activePreferences?: string[];
  words: number;
  tokens: number;
  direction: string;
  mute: boolean;
  correction: boolean;
}

// Only live conversations invite initiative. Keep consultations focused.
interface Conversation { recent:string; step:number; alone?:boolean; pending?:boolean }
export function floorFor(p:Person, input:string, chat?:Conversation):Floor {
  const d=disposition(p), voice=liveDials(p);
  const ranked=subjects(p,input,chat?.recent).filter(x=>!chat?.alone || !OTHERS_RE.test(x.text));
  const topic=ranked.find(x=>x.direct && x.kind!=="current concern");
  const invited=/\b(?:tell me (?:about|everything|more|the whole)|walk me through|in detail|how did|what happened|why do you|go on|explain how)\b/i.test(input);
  const correction=/\b(?:didn['’]?t ask|stop explaining|just answer|post hoc|keep it short|too much|cut it out)\b/i.test(input);
  const tiny=input.trim().split(/\s+/).length<=3 && !input.includes("?");
  const room=!correction && !brief(p) && (invited || !!topic && d.expansive);
  const line=input.trim();
  const greetingName=line.match(/^(?:hey|hi|hello|good (?:morning|afternoon|evening))(?:[, ]+(.+?))?[.!?]*$/i);
  const greeting=!!greetingName && (!greetingName[1] || !line.includes("?") && greetingName[1].split(/\s+/).length<=2);
  const opening=greeting || /^(?:what['’]?s (?:up|on your mind|new)|how (?:are you|is it going)|anything (?:else|on your mind)|let['’]?s talk|so|anyway|well|…|\.{2,})[ .!?]*$/i.test(line);
  const canLead=chat && !chat.pending && !correction && !brief(p) && p.body.voice!==0 &&
    d.pressure<.6 && d.bandwidth>.4 && p.health.energy>=25 && !p.health.recovery_weeks;
  const drive=.6*d.initiative+.4*d.social;
  if(canLead && opening && !topic && drive>=.38) {
    const fresh=ranked.filter(x=>!x.context && !x.direct && x.kind!=="current concern" && x.text.trim() &&
      (x.kind!=="goal" || d.disclosure>=.35));
    const seed=fresh.length ? fresh[chat.step % Math.min(3,fresh.length)] : undefined;
    const focus=seed ? "Her "+seed.kind+": "+seed.text+"." : "The recent subject is spent. Leave it alone. Show interest in the person here instead.";
    return {words:d.expansive?35:26,tokens:256,correction:false,mute:false,contributing:true,
      direction:"Take the lead. "+focus+" Start with your own opinion about the interest if supplied. In that case use a statement only. Otherwise ask something you really want to know. Never characterize the player. Interests tell you what you like. They supply zero possessions, projects or anecdotes. Skip setup, metaphors, polls and either-or questions. If the player raised something specific, stay with that instead."};
  }
  // A follow-up already supplies the subject. Extend it without changing people
  // or treating a question as evidence that something happened.
  const question=line.endsWith("?");
  const handoff=/\?["”]?\s*$/.test(chat?.recent ?? "");
  if(canLead && !room && !opening && drive>=.32 && (question || !tiny && !handoff && drive>=.52)) {
    const bridge=!question && drive>.6 && ranked.find(x=>x.kind!=="current concern" && !x.context && !x.direct);
    const connection=bridge ? " If it connects naturally, bring up your own "+bridge.kind+" ("+bridge.text+")." : "";
    return {words:d.expansive?52:34,tokens:256,correction:false,mute:false,contributing:true,
      direction:"Respond first. Stay with the same subject and contribute one thing of your own: what you want, a different take or something you genuinely want to find out. Let your strongest relevant motive shape which. Keep different people distinct. If the record only mentions somebody else, basis must be empty. With no basis about a person, give only your uncertainty and a first-person wish. Zero claims about them, even their tenure. If unsure, say so. Never transfer events between them or assume what someone else feels. Skip the extra thought for a simple fact, order, refusal or goodbye."+connection};
  }
  const words=correction ? 12 : room ? (d.expansive ? 85 : 46) :
    tiny ? 14 : Math.min(34,Math.max(14,Math.round(voice.words*.7+6)));
  const done=chat && !chat.pending && /^(?:ok(?:ay)?|alright|got it|thanks?)[.! ]*$/i.test(line);
  const direction=correction ? "React in her own way. Answer a factual question with just the fact. If she speaks, leave act empty. No explanation, defence or new subject." :
    room ? "Choose a detail already in the record. Let her have an opinion about it. Only use an anecdote if the facts supply it."+(topic ? " Relevant to her: "+topic.text : "") :
    done ? "Only a direct offer or request in the immediately preceding line allows action. A status update is never an offer. Otherwise return empty strings in all fields." :
    opening && chat ? "Respond in character. Give a pending choice priority. A greeting can be brief." :
    tiny ? "Let this settle. If the player agreed to something, follow through." :
    "One conversational move. A couple of words may do it. Stop as soon as the other person could respond.";
  return {words,correction,tokens:room?360:192,direction,mute:p.body.voice===0};
}

export const SPEAKER = `You continue a scene by taking ONE person's turn in a live conversation. Speak as that person in first person. The player is the person you address. Never supply the player's reaction or next line.
Use WHERE THE SCENE IS, HER OWN LIFE and the current record. Treat the supplied facts as complete. Leave unknowns unknown. Never add an order, item, location, specification, number, past incident or relationship just for color. Specificity can come from your opinion, humor or preference. A request happens only as far as HOW SHE TAKES ORDERS permits. THE PLAYER HAS TO BE ABLE TO FOLLOW IT. Don't presume they know private thoughts.
Speak casually. Omit time of day, offers and updates unless established. A greeting opens conversation. A bare acknowledgement with nothing outstanding ends the exchange. Return {"say":"","act":""} in that case. When the player accepts an actual offer, do that one thing. Answer the last thing they meant. When corrected, answer the substance immediately or go quiet. Skip stock concessions and self-justification. Let the listener infer your motive. Resist the urge to sum up, ask a parting question or describe a performance.
Return one JSON object. FIRST write "basis": copy the shortest exact phrase from the record that answers the question, or "" for a social reply. Treat it as the entire factual basis of the answer. An occupation supplies no events, an object implies no owner and a greeting implies no transaction. For a yes/no question about past dialogue with empty basis, say exactly one word: No or Unsure. Leave act and pending empty. Never fill in what either person was doing instead. In small talk express a personal opinion without adding a task, transaction or routine. Leave background facts alone. Then write "say". "say" is exactly the words spoken aloud, without tags, quotation marks or stage directions. "act" is normally empty. Use it only for one concrete change in the situation, third person present, at most 12 words. Leave out expressions, glances, posture, props for emphasis and tone of voice. "pending" is optional, a short private aim only if the player now has a choice to answer. Empty say and act mean silence (OPTIONS: QUIET). No other fields.`;

export function instruction(f:Floor, name:string) {
  return "Your part: "+name+". "+f.direction+" "+(f.mute ? "Unable to speak. Leave say empty." : "At most "+f.words+" spoken words. Stop at the first natural handoff.");
}

const count=(s:string)=>s.trim() ? s.trim().split(/\s+/).length : 0;
export interface Exchange { prose:string; pending?:string; quiet?:boolean; invalid?:boolean }
export function readExchange(raw:string,f:Floor):Exchange {
  const t=raw.trim();
  if(t==="OPTIONS: QUIET" || t==="QUIET") return {prose:"",quiet:true};
  const obj=parseJson<Record<string,unknown>>(t);
  const bad={prose:"",invalid:true};
  if(!obj) {
    // Older local providers sometimes ignore JSON mode. Never pass broken
    // wire data, long monologues or a second turn through to the player.
    if(!t || t.startsWith("{") || t.startsWith("[") || t.startsWith("```")) return bad;
    const visible=t.split(/\n\s*OPTIONS:/i)[0].replace(/<plan>[\s\S]*?<\/plan>/i,"").trim();
    if(!visible || count(visible)>f.words+12 || visible.split(/\n\s*\n/).length>2) return bad;
    return {prose:t};
  }
  if(typeof obj.say!=="string" && typeof obj.act!=="string") return bad;
  if((obj.say!=null && typeof obj.say!=="string") || (obj.act!=null && typeof obj.act!=="string")) return bad;
  const say=String(obj.say??"").trim().replace(/^["“]|["”]$/g,"");
  const act=String(obj.act??"").trim();
  if((f.correction && say && act) || count(say)>f.words || count(act)>12 ||
      /[\n\r<>*]|(?:OPTIONS|CAST|PLAYER):/i.test(say+act) || /["“”]/.test(act)) return bad;
  if(!say && !act) return {prose:"",quiet:true};
  const pending=typeof obj.pending==="string" && count(obj.pending)<=16 ? obj.pending.trim() : "";
  return {prose:[say && '"'+say+'"',act].filter(Boolean).join("\n"),pending:pending||undefined};
}
