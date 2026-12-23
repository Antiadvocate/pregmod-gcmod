import type { Person } from "./types";
import { disposition, subjects } from "./dialogue";
import { liveDials } from "./speech";
import { brief } from "./agreements";
import { parseJson } from "../llm";

// A conversation gives the floor to one person. Scene narration, walking,
// directed actions and cutscenes keep their separate contracts.
export interface Floor {
  words: number;
  tokens: number;
  direction: string;
  mute: boolean;
  correction: boolean;
}

export function floorFor(p:Person, input:string):Floor {
  const d=disposition(p), voice=liveDials(p);
  const topic=subjects(p,input).find(x=>x.direct && x.kind!=="current concern");
  const invited=/\b(?:tell me (?:about|everything|more|the whole)|walk me through|in detail|how did|what happened|why do you|go on|explain how)\b/i.test(input);
  const correction=/\b(?:didn['’]?t ask|stop explaining|just answer|post hoc|keep it short|too much|cut it out)\b/i.test(input);
  const tiny=input.trim().split(/\s+/).length<=3 && !input.includes("?");
  const room=!correction && !brief(p) && (invited || !!topic && d.expansive);
  const words=correction ? 12 : room ? (d.expansive ? 85 : 46) :
    tiny ? 14 : Math.min(34,Math.max(14,Math.round(voice.words*.7+6)));
  const direction=correction ? "React in her own way. If she speaks, leave act empty. No explanation, defence or new subject." :
    room ? "Give her room for a specific anecdote or opinion grounded in what she knows."+(topic ? " Relevant to her: "+topic.text : "") :
    tiny ? "Let this settle. If the player agreed to something, follow through." :
    "One conversational move. A couple of words may do it. Stop as soon as the other person could respond.";
  return {words,correction,tokens:room?360:192,direction,mute:p.body.voice===0};
}

export const SPEAKER = `You continue a scene by taking ONE person's turn in a live conversation. Speak as that person in first person. The player is the person you address. Never supply the player's reaction or next line.
Use WHERE THE SCENE IS, HER OWN LIFE and the current record. Only recorded history establishes promises, rules, familiarity or events. A request happens only as far as HOW SHE TAKES ORDERS permits. THE PLAYER HAS TO BE ABLE TO FOLLOW IT. Don't presume they know private thoughts.
Answer the last thing they meant. A correction changes what you do immediately. Let the listener infer your motive. Resist the urge to sum up, ask a parting question or describe a performance.
Return one JSON object. "say" is exactly the words spoken aloud, without tags, quotation marks or stage directions. "act" is normally empty. Use it only for one concrete change in the situation, third person present, at most 12 words. Leave out expressions, glances, posture, props for emphasis and tone of voice. "pending" is optional, a short private aim only if the player now has a choice to answer. Empty say and act mean silence (OPTIONS: QUIET). No other fields.`;

export function instruction(f:Floor, name:string) {
  return "Your part: "+name+". "+f.direction+" "+(f.mute ? "Unable to speak. Leave say empty." : "At most "+f.words+" spoken words. This is a ceiling, not a target.");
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
