"use client";
import {useState} from "react";
import {trainingAction,importQuizText} from "./actions";
import type {QuizQuestionInput} from "@/lib/team/training-content";
import {inputStyle} from "./forms";
import {sendTraining} from "./send";
export function QuizEditor({restaurantId,id,updatedAt,initial,passMark,live=false,wasPublished=false,maxFileBytes=10*1024*1024}:{restaurantId:string;id:string;updatedAt:string;initial:QuizQuestionInput[];passMark:number;live?:boolean;wasPublished?:boolean;maxFileBytes?:number}){
 const [questions,setQuestions]=useState(initial),[text,setText]=useState(""),[error,setError]=useState(""),[importError,setImportError]=useState(""),[busy,setBusy]=useState(false);
 function edit(i:number,patch:Partial<QuizQuestionInput>){setQuestions(a=>a.map((q,n)=>n===i?{...q,...patch}:q));}
 async function structure(){setBusy(true);setImportError("");const r=await sendTraining(()=>importQuizText(restaurantId,text));if(r.questions)setQuestions(r.questions);else setImportError(r.error??"Check quiz format.");setBusy(false);}
 return <form className="space-y-5" onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");const form=new FormData(e.currentTarget),result=await sendTraining(()=>trainingAction(form));if(result.error){setError(result.error);setBusy(false);}else window.location.href="/team/manage/training?restaurantId="+encodeURIComponent(restaurantId);}}>
 <input type="hidden" name="restaurantId" value={restaurantId}/><input type="hidden" name="op" value="save-quiz"/><input type="hidden" name="id" value={id}/><input type="hidden" name="updatedAt" value={updatedAt}/><input type="hidden" name="questions" value={JSON.stringify(questions)}/>
 <p>{live?"This lesson is live. Your changes show to staff as soon as you save.":"Staff see this quiz once a manager publishes the lesson."}</p>
 <label className="block">Pass mark (%)<input className={inputStyle} type="number" min="1" max="100" name="passMark" defaultValue={passMark}/></label>
 <details><summary>Paste or upload questions</summary><p className="my-3 text-sm">Use a question, then A. and B. options on separate lines. Mark the answer with Answer: B. Add Explanation: text if needed. Separate questions with a blank line. Unmarked answers stay unresolved.</p>
 <input className={inputStyle} type="file" accept=".txt,.pdf,.docx" onChange={async e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;if(file.size>maxFileBytes){setImportError("Choose a file up to "+Math.floor(maxFileBytes/1024/1024)+" MB, or paste the text.");return;}setBusy(true);setImportError("");try{const f=new FormData();f.set("op","extract");f.set("restaurantId",restaurantId);f.set("file",file);const r=await sendTraining(()=>trainingAction(f));if(r.error)throw Error(r.error);setText(r.text??"");}catch(e){setImportError(e instanceof Error?e.message:"Import failed.");}finally{setBusy(false);}}}/>
 <textarea rows={9} className={inputStyle} value={text} onChange={e=>setText(e.target.value)} maxLength={100000}/><button type="button" disabled={busy} className="min-h-11 p-3 underline" onClick={()=>void structure()}>Turn this text into questions</button>{importError&&<p role="alert" className="text-red-300">{importError}</p>}</details>
 {questions.map((q,i)=><fieldset key={i} className="space-y-3 rounded border border-line p-4"><legend>Question {i+1}</legend>
 <textarea aria-label={"Question "+(i+1)} required maxLength={2000} className={inputStyle} value={q.prompt} onChange={e=>edit(i,{prompt:e.target.value})}/>
 {q.options.map((o,j)=><div key={j} className="flex items-center gap-3"><input aria-label={"Correct answer "+String.fromCharCode(65+j)} type="radio" name={"correct-"+i} checked={q.answerIndex===j} onChange={()=>edit(i,{answerIndex:j})}/><input aria-label={"Option "+String.fromCharCode(65+j)} required maxLength={1000} className={inputStyle} value={o} onChange={e=>edit(i,{options:q.options.map((v,n)=>j===n?e.target.value:v)})}/></div>)}
 {q.answerIndex===null&&<p className="text-amber-300">Mark the correct answer before publishing.</p>}
 <div className="flex gap-5">{q.options.length<6&&<button type="button" onClick={()=>edit(i,{options:[...q.options,""]})}>Add option</button>}{q.options.length>2&&<button type="button" onClick={()=>edit(i,{options:q.options.slice(0,-1),answerIndex:q.answerIndex===q.options.length-1?null:q.answerIndex})}>Remove last option</button>}</div>
 <label className="block">Explanation<textarea maxLength={3000} className={inputStyle} value={q.explanation??""} onChange={e=>edit(i,{explanation:e.target.value})}/></label>
 <button type="button" onClick={()=>setQuestions(a=>a.filter((_,n)=>n!==i))}>Remove question</button>
 </fieldset>)}
 <button type="button" disabled={questions.length>=30} className="min-h-11 p-3 underline" onClick={()=>setQuestions(a=>[...a,{prompt:"",options:["",""],answerIndex:null}])}>Add question</button>
 {wasPublished&&<label className="block"><input type="checkbox" name="material"/> Ask everyone to do this lesson again · leave off for small fixes</label>}
 <button disabled={busy} className="min-h-11 rounded bg-copper p-3 text-ink disabled:opacity-50">{busy?"Working…":live?"Save changes":"Save quiz draft"}</button>{error&&<p role="alert" className="text-red-300">{error}</p>}
 </form>;
}

