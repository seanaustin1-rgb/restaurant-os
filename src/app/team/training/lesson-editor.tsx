"use client";
import {useState} from "react";
import {TeamDept} from "@prisma/client";
import {trainingAction} from "./actions";
import {inputStyle} from "./forms";
import {sendTraining} from "./send";
export type EditorLesson={id:string;title:string;takeaway:string;category:string;body:string|null;audience:TeamDept[];managersOnly:boolean;moduleOnly:boolean;updatedAt:string;passMark:number;status:string;wasPublished:boolean};
export function LessonEditor({restaurantId,lesson,maxFileBytes=10*1024*1024}:{restaurantId:string;lesson?:EditorLesson;maxFileBytes?:number}){
 const [body,setBody]=useState(lesson?.body??""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 return <form className="space-y-4" onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");const form=new FormData(e.currentTarget),r=await sendTraining(()=>trainingAction(form));if(r.error){setError(r.error);setBusy(false);}else window.location.href="/team/manage/training?restaurantId="+encodeURIComponent(restaurantId);}}>
 <input type="hidden" name="restaurantId" value={restaurantId}/><input type="hidden" name="op" value="save-lesson"/>
 {lesson&&<><input type="hidden" name="id" value={lesson.id}/><input type="hidden" name="updatedAt" value={lesson.updatedAt}/></>}
 <label className="block">Title<input required maxLength={160} className={inputStyle} name="title" defaultValue={lesson?.title}/></label>
 <label className="block">Takeaway<textarea required maxLength={2000} className={inputStyle} name="takeaway" defaultValue={lesson?.takeaway}/></label>
 <label className="block">Category<input required maxLength={80} className={inputStyle} name="category" defaultValue={lesson?.category??"Training"}/></label>
 <label className="block">Import Word, PDF or text<input className={inputStyle} type="file" accept=".docx,.pdf,.txt" disabled={busy} onChange={async e=>{
 const file=e.target.files?.[0];e.target.value="";if(!file)return;if(file.size>maxFileBytes){setError("Choose a file up to "+Math.floor(maxFileBytes/1024/1024)+" MB, or paste the text.");return;}setBusy(true);setError("");
 try{const f=new FormData();f.set("restaurantId",restaurantId);f.set("op","extract");f.set("file",file);const r=await sendTraining(()=>trainingAction(f));if(r.error)throw Error(r.error);setBody(r.text??"");}catch(error){setError(error instanceof Error?error.message:"Import failed.");}finally{setBusy(false);}
 }}/></label>
 <label className="block">Lesson text · Markdown supported<textarea rows={14} name="body" maxLength={100000} className={inputStyle} value={body} onChange={e=>setBody(e.target.value)}/></label>
 <p className="text-sm text-muted">Review extracted text before saving. Files are not retained. Images and raw HTML are not displayed.</p>
 <fieldset><legend>Departments · leave clear for all</legend><div className="flex flex-wrap gap-4">{Object.values(TeamDept).map(d=><label key={d} className="min-h-11 py-2"><input type="checkbox" name="audience" value={d} defaultChecked={lesson?.audience.includes(d)}/> {d}</label>)}</div></fieldset>
 <label className="block"><input type="checkbox" name="managersOnly" defaultChecked={lesson?.managersOnly}/> Managers only</label>
 <label className="block"><input type="checkbox" name="moduleOnly" defaultChecked={lesson?.moduleOnly}/> Module only · keep out of What's new</label>
 <input type="hidden" name="passMark" value={lesson?.passMark??80}/>
 {lesson?.status==="PUBLISHED"&&<p className="text-sm text-muted">This lesson is live. Your changes show to staff as soon as you save.</p>}
 {lesson?.wasPublished&&<label className="block"><input type="checkbox" name="material"/> Ask everyone to do this lesson again · leave off for small fixes</label>}
 <button disabled={busy} className="min-h-11 rounded bg-copper p-3 text-ink disabled:opacity-50">{busy?"Working…":lesson?.status==="PUBLISHED"?"Save changes":"Save lesson draft"}</button>
 {error&&<p role="alert" className="text-red-300">{error}</p>}
 </form>;
}

