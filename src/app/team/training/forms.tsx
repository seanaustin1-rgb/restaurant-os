"use client";
import {useState,type ReactNode} from "react";
import {trainingAction} from "./actions";
export function ActionForm({restaurantId,op,id,children}:{restaurantId:string;op:string;id?:string;children?:ReactNode}){
 const [error,setError]=useState(""),[busy,setBusy]=useState(false);
 return <form className="space-y-3" onSubmit={async e=>{e.preventDefault();setBusy(true);const result=await trainingAction(new FormData(e.currentTarget));if(result.error){setError(result.error);setBusy(false);}else window.location.reload();}}>
 <input type="hidden" name="restaurantId" value={restaurantId}/><input type="hidden" name="op" value={op}/>{id&&<input type="hidden" name="id" value={id}/>}
 {children}<button className="min-h-11 rounded border border-line px-4 py-2 disabled:opacity-50" disabled={busy}>{busy?"Saving…":({starters:"Create starter modules",assign:"Assign training",signoff:"Confirm observed skill",publish:"Publish lesson",archive:"Archive lesson",restore:"Restore lesson","archive-module":"Archive module","restore-module":"Restore module"}[op]??op.replaceAll("-"," "))}</button>{error&&<p role="alert" className="text-red-300">{error}</p>}
 </form>;
}
export const inputStyle="block w-full rounded border border-line bg-surface p-3 text-base";

