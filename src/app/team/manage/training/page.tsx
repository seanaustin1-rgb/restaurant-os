import Link from "next/link";
import {notFound} from "next/navigation";
import {requireTeamAccess,TeamAccessDenied} from "@/lib/team/access";
import {teamDb} from "@/lib/team/db";
import {ActionForm} from "../../training/forms";
export const dynamic="force-dynamic";
export default async function TrainingManager({searchParams}:{searchParams:{restaurantId?:string}}){
 const restaurantId=searchParams.restaurantId;if(!restaurantId)notFound();
 const v=await requireTeamAccess(restaurantId,"CONTRIBUTOR").catch(e=>{if(e instanceof TeamAccessDenied)notFound();throw e;});
 const lessons=await teamDb(restaurantId).teamLesson.findMany({where:v.role==="MANAGER"?{}:{authorId:v.membershipId??"",status:{in:["DRAFT","REVIEW"]}},orderBy:{updatedAt:"desc"},select:{id:true,title:true,status:true,version:true,managersOnly:true},take:200});
 const q="?restaurantId="+encodeURIComponent(restaurantId);
 return <main className="mx-auto max-w-3xl space-y-5 p-5"><Link href={"/team"+q}>← Team Hub</Link><h1 className="font-display text-3xl">Training lessons</h1>
 <nav className="flex flex-wrap gap-5">{v.role==="MANAGER"&&<Link href={"/team/manage/modules"+q}>Modules</Link>}<Link href={"/team/manage/training/edit"+q}>Write or import a lesson</Link><Link href={"/team/manage/new"+q}>Upload a video</Link></nav>
 {lessons.map(l=><article className="space-y-3 rounded border border-line p-4" key={l.id}><h2 className="text-xl">{l.title}</h2><p>{({PUBLISHED:"Live",DRAFT:"Draft",REVIEW:"Waiting for review",ARCHIVED:"Archived"} as Record<string,string>)[l.status]??l.status} · version {l.version}{l.managersOnly?" · Managers only":""}</p><Link href={"/team/manage/training/edit"+q+"&id="+l.id}>Edit lesson</Link> <Link href={"/team/manage/training/quiz"+q+"&id="+l.id}>Edit quiz</Link>
 {v.role==="MANAGER"&&<div className="flex gap-4">{l.status==="ARCHIVED"?<ActionForm restaurantId={restaurantId} id={l.id} op="restore"/>:<>{l.status!=="PUBLISHED"&&<ActionForm restaurantId={restaurantId} id={l.id} op="publish"/>}<ActionForm restaurantId={restaurantId} id={l.id} op="archive"/></>}</div>}
 </article>)}</main>;
}

