import Link from "next/link";
import {notFound} from "next/navigation";
import {requireTeamAccess,TeamAccessDenied} from "@/lib/team/access";
import {teamDb} from "@/lib/team/db";
import {ModuleEditor} from "../../training/module-editor";
import {ActionForm} from "../../training/forms";
export const dynamic="force-dynamic";
export default async function Modules({searchParams}:{searchParams:{restaurantId?:string;id?:string;new?:string}}){
 const restaurantId=searchParams.restaurantId;if(!restaurantId)notFound();
 await requireTeamAccess(restaurantId,"MANAGER").catch(e=>{if(e instanceof TeamAccessDenied)notFound();throw e;});
 const db=teamDb(restaurantId),q="?restaurantId="+encodeURIComponent(restaurantId);
 const modules=await db.teamModule.findMany({orderBy:[{position:"asc"},{id:"asc"}],include:{items:{orderBy:{position:"asc"}}}});
 const selected=modules.find(m=>m.id===searchParams.id);if(searchParams.id&&!selected)notFound();
 const lessons=await db.teamLesson.findMany({where:{status:{not:"ARCHIVED"}},select:{id:true,title:true,status:true,managersOnly:true},orderBy:{title:"asc"}});
 return <main className="mx-auto max-w-3xl space-y-5 p-5"><Link href={"/team/manage/training"+q}>← Lessons</Link><h1 className="text-3xl">Training modules</h1>
 <div className="flex gap-5"><Link href={"/team/manage/modules"+q+"&new=1"}>New module</Link><Link href={"/team/manage/progress"+q}>Assignments and progress</Link></div><ActionForm restaurantId={restaurantId} op="starters"/>
 {(selected||searchParams.new)&&<ModuleEditor key={selected?.id??"new"} restaurantId={restaurantId} lessons={lessons} mod={selected}/>}
 {modules.map(m=><section key={m.id} className="space-y-3 rounded border border-line p-4"><Link href={"/team/manage/modules"+q+"&id="+m.id}>{m.title}</Link><p>{m.archived?"Archived":m.status} · {m.items.length} lessons</p><ActionForm restaurantId={restaurantId} id={m.id} op={m.archived?"restore-module":"archive-module"}/></section>)}
 </main>;
}

