import { choicesOf } from "../engine/living";
import { useGame } from "../lib/game";
import { chooseInScene, sceneChoices } from "../engine/sceneChoices";
import type { Person } from "../engine/types";
import type { Moment } from "../engine/moments";
import { modelsAvailable } from "../config";

type Props = { person:Person; moment?:Moment; advance:()=>void; onResult?:(text:string)=>void };
export default function ConversationActions({person, moment, advance, onResult}:Props) {
  const {save,mutate}=useGame();
  const options=sceneChoices(save,person,moment);
  if (!options) return null;
  const {ask,event,canAsk,canRest}=options;
  const choose=(choice:Parameters<typeof chooseInScene>[2])=>{
    mutate(s=>{
      const text=chooseInScene(s,person.id,choice,moment?.id,ask?.id);
      if(text) onResult?.(text);
    });
  };
  return <div className="card-2 p-3 my-2 space-y-2">
    {event && <details>
      <summary className="acc text-[14px] cursor-pointer">{event.written?.title || "Decide a pending event with "+person.name}</summary>
      <p className="text-[14px] my-2 whitespace-pre-line">{event.seed}</p>
      {choicesOf(event).map(o=><button type="button" key={o.id} className="choice !py-2" onClick={()=>choose({event:event.id,option:o.id})}>
        {o.label}{o.note && <span className="block text-[12px] dim">{o.note}</span>}
      </button>)}
    </details>}
    {ask ? <div className="text-[14px]">
      <div className="dim text-[12px]">Pending request from {person.name}{ask.against ? " · against "+ask.against : ""}</div>
      {ask.text}
    </div> : null}
    <div className="flex flex-wrap gap-2">
      {ask ? <>
        <button type="button" className="btn btn-sm btn-primary" onClick={()=>choose("yes")}>
          Agree{ask.cash ? " · ¤"+ask.cash.toLocaleString() : ""}{ask.rep ? " · −"+ask.rep+" rep" : ""}
        </button>
        <button type="button" className="btn btn-sm" onClick={()=>choose("no")}>Refuse</button>
      </> : null}
      {modelsAvailable() && <button type="button" className="btn btn-sm" onClick={advance}>Let her act</button>}
      {canAsk && <button type="button" className="btn btn-sm" onClick={()=>choose("ask")}>Ask what she needs</button>}
      {canRest && <button type="button" className="btn btn-sm" onClick={()=>choose("break")}>Give her an hour off</button>}
      <button type="button" className="btn btn-sm btn-ghost" onClick={()=>choose("later")}>Keep talking</button>
    </div>
  </div>;
}
