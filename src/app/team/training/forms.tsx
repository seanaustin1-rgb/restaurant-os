"use client";
import {useState,type ReactNode} from "react";
import {trainingAction} from "./actions";
import {sendTraining} from "./send";
export function ActionForm({restaurantId,op,id,confirm,children}:{restaurantId:string;op:string;id?:string;confirm?:string;children?:ReactNode}){
 const [error,setError]=useState(""),[busy,setBusy]=useState(false);
 return <form className="space-y-3" onSubmit={async e=>{e.preventDefault();if(confirm&&!window.confirm(confirm))return;setBusy(true);setError("");const form=new FormData(e.currentTarget),result=await sendTraining(()=>trainingAction(form));if(result.error){setError(result.error);setBusy(false);}else window.location.reload();}}>
 <input type="hidden" name="restaurantId" value={restaurantId}/><input type="hidden" name="op" value={op}/>{id&&<input type="hidden" name="id" value={id}/>}
 {children}<button className="min-h-11 rounded border border-line px-4 py-2 disabled:opacity-50" disabled={busy}>{busy?"Saving…":({starters:"Create starter modules",assign:"Assign training",unassign:"Remove assignment",signoff:"Confirm observed skill",publish:"Publish lesson",archive:"Archive lesson",restore:"Restore lesson","archive-module":"Archive module","restore-module":"Restore module"}[op]??op.replaceAll("-"," "))}</button>{error&&<p role="alert" className="text-red-300">{error}</p>}
 </form>;
}
export const inputStyle="block w-full rounded border border-line bg-surface p-3 text-base";

