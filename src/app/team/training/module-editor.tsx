"use client";
import {useState} from "react";
import {TeamDept} from "@prisma/client";
import {trainingAction} from "./actions";
import {inputStyle} from "./forms";
import {sendTraining} from "./send";
type Item={lessonId:string;requiresDemo:boolean};
export function ModuleEditor({restaurantId,lessons,mod}:{restaurantId:string;lessons:{id:string;title:string;status:string;managersOnly:boolean}[];mod?:{id:string;title:string;description:string|null;audience:TeamDept[];managersOnly:boolean;position:number;status:string;items:Item[]}}){
 const [items,setItems]=useState<Item[]>(mod?.items??[]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const move=(i:number,d:number)=>setItems(a=>{const next=[...a];[next[i],next[i+d]]=[next[i+d],next[i]];return next;});
 return <form className="space-y-4" onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");const form=new FormData(e.currentTarget),r=await sendTraining(()=>trainingAction(form));if(r.error){setError(r.error);setBusy(false);}else window.location.href="/team/manage/modules?restaurantId="+encodeURIComponent(restaurantId);}}>
 <input type="hidden" name="restaurantId" value={restaurantId}/><input type="hidden" name="op" value="save-module"/><input type="hidden" name="items" value={JSON.stringify(items)}/>{mod&&<input type="hidden" name="id" value={mod.id}/>}
 <label className="block">Module name<input required name="title" maxLength={160} defaultValue={mod?.title} className={inputStyle}/></label>
 <label className="block">Description<textarea name="description" maxLength={3000} defaultValue={mod?.description??""} className={inputStyle}/></label>
 <label className="block">Display order<input type="number" min="0" max="10000" name="position" defaultValue={mod?.position??0} className={inputStyle}/></label>
 <fieldset><legend>Departments · leave clear for all</legend><div className="flex flex-wrap gap-4">{Object.values(TeamDept).map(d=><label key={d}><input type="checkbox" name="audience" value={d} defaultChecked={mod?.audience.includes(d)}/> {d}</label>)}</div></fieldset>
 <label className="block"><input type="checkbox" name="managersOnly" defaultChecked={mod?.managersOnly}/> Managers only</label>
 <label className="block"><input type="checkbox" name="publish" defaultChecked={mod?.status==="PUBLISHED"}/> Publish module</label>
 <label className="block">Add a lesson<select className={inputStyle} value="" onChange={e=>{if(e.target.value)setItems(a=>[...a,{lessonId:e.target.value,requiresDemo:false}]);}}><option value="">Choose lesson</option>{lessons.filter(l=>!items.some(i=>i.lessonId===l.id)).map(l=><option key={l.id} value={l.id}>{l.title} · {l.status}{l.managersOnly?" · Managers only":""}</option>)}</select></label>
 <ol className="space-y-4">{items.map((item,i)=><li key={item.lessonId} className="space-y-2 rounded border border-line p-3"><p>{i+1}. {lessons.find(l=>l.id===item.lessonId)?.title??"Unavailable lesson"}</p>
 <div className="flex gap-4"><button type="button" disabled={i===0} onClick={()=>move(i,-1)}>Move up</button><button type="button" disabled={i===items.length-1} onClick={()=>move(i,1)}>Move down</button><button type="button" onClick={()=>setItems(a=>a.filter((_,n)=>n!==i))}>Remove</button></div>
 <label><input type="checkbox" checked={item.requiresDemo} onChange={e=>setItems(a=>a.map((v,n)=>n===i?{...v,requiresDemo:e.target.checked}:v))}/> Manager must observe a demonstration</label>
 </li>)}</ol><button disabled={busy} className="min-h-11 rounded bg-copper p-3 text-ink">{busy?"Saving…":"Save module"}</button>{error&&<p role="alert">{error}</p>}</form>;
}

