"use client";
import { useEffect,useRef,useState } from "react";
import Markdown from "react-markdown";
import {markWrittenRead,takeQuiz} from "./actions";
import {sendTraining} from "./send";
export function SafeLessonText({body}:{body:string}){
 return <div className="space-y-4 break-words text-base leading-relaxed [&_h1]:text-2xl [&_h2]:text-xl [&_h3]:text-lg [&_li]:mt-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6"><Markdown skipHtml disallowedElements={["img","iframe","video","audio","object","script"]} components={{p:({children})=><p className="whitespace-pre-line">{children}</p>,a:({children})=><span>{children}</span>}}>{body}</Markdown></div>;
}
export function LessonContent({restaurantId,id,version,body,questions,passMark,alreadyRead=false,passedScore=null}:{restaurantId:string;id:string;version:number;body:string|null;questions:{id:string;prompt:string;options:string[]}[];passMark:number;alreadyRead?:boolean;passedScore?:number|null}){
 const end=useRef<HTMLDivElement>(null),[reached,setReached]=useState(false),[read,setRead]=useState(alreadyRead),[busy,setBusy]=useState(false),[error,setError]=useState(""),[answers,setAnswers]=useState<number[]>(Array(questions.length).fill(-1)),[result,setResult]=useState<NonNullable<Awaited<ReturnType<typeof takeQuiz>>["result"]>>();
 useEffect(()=>{if(!end.current)return;const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))setReached(true);});observer.observe(end.current);return()=>observer.disconnect();},[]);
 async function run(work:()=>Promise<void>){setBusy(true);setError("");try{await work();}catch(e){setError(e instanceof Error?e.message:"Could not save.");}finally{setBusy(false);}}
 return <section className="space-y-5">
 {body&&<><SafeLessonText body={body}/><div ref={end} aria-hidden="true"/><button className="min-h-11 rounded border border-line p-3 disabled:opacity-50" disabled={!reached||busy||read} onClick={()=>void run(async()=>{const r=await sendTraining(()=>markWrittenRead(restaurantId,id,version));if(r.error)throw Error(r.error);setRead(true);})}>{read?"Reading recorded":"I've read this"}</button></>}
 {!!questions.length&&<form className="space-y-5" onSubmit={e=>{e.preventDefault();void run(async()=>{const r=await sendTraining(()=>takeQuiz(restaurantId,id,version,answers,questions.map(q=>q.id)));if(r.error)throw Error(r.error);setResult(r.result);});}}>
 <h2 className="text-xl">Knowledge check · pass mark {passMark}%</h2>
 {passedScore!==null&&!result&&<p role="status">You passed with {passedScore}%. Take it again any time.</p>}
 {questions.map((q,i)=><fieldset key={q.id} className="rounded border border-line p-4"><legend>{i+1}. {q.prompt}</legend>{q.options.map((o,j)=><label key={j} className="flex min-h-11 gap-3 py-2"><input type="radio" name={q.id} checked={answers[i]===j} onChange={()=>setAnswers(a=>a.map((v,n)=>n===i?j:v))}/>{o}</label>)}
 {result&&<p>{result.results[i]?.correct?"Correct":"Review this question"} · {result.results[i]?.explanation}</p>}</fieldset>)}
 <button disabled={busy||answers.includes(-1)} className="min-h-11 rounded bg-copper p-3 text-ink disabled:opacity-50">Submit answers</button>{result&&<p role="status">{result.score}% · {result.passed?"Passed":"Try again when ready"}</p>}</form>}
 {error&&<p role="alert" className="text-red-300">{error}</p>}
 </section>;
}

