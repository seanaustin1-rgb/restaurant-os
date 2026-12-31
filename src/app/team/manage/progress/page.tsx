import Link from "next/link";
import {notFound} from "next/navigation";
import {TeamDept} from "@prisma/client";
import {requireTeamAccess,TeamAccessDenied} from "@/lib/team/access";
import {teamDb} from "@/lib/team/db";
import {prisma} from "@/lib/prisma";
import {trainingReport} from "@/lib/team/training-report";
import {ActionForm,inputStyle} from "../../training/forms";
export const dynamic="force-dynamic";
export default async function Progress({searchParams}:{searchParams:{restaurantId?:string}}){
 const restaurantId=searchParams.restaurantId;if(!restaurantId)notFound();
 await requireTeamAccess(restaurantId,"MANAGER").catch(e=>{if(e instanceof TeamAccessDenied)notFound();throw e;});
 const db=teamDb(restaurantId);
 const [members,modules,rows,venue]=await Promise.all([
 db.teamMembership.findMany({where:{status:{in:["ACTIVE","INVITED"]}},select:{id:true,displayName:true,status:true},orderBy:{displayName:"asc"}}),
 db.teamModule.findMany({where:{archived:false,status:"PUBLISHED"},select:{id:true,title:true}}),
 trainingReport(restaurantId),prisma.restaurant.findUniqueOrThrow({where:{id:restaurantId},select:{timezone:true}})]);
 return <main className="mx-auto max-w-3xl space-y-6 p-5"><Link href={"/team/manage/modules?restaurantId="+encodeURIComponent(restaurantId)}>← Modules</Link><h1 className="font-display text-3xl">Assignments and progress</h1>
 <ActionForm restaurantId={restaurantId} op="assign"><label className="block">Module<select required name="id" className={inputStyle}><option value="">Choose module</option>{modules.map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select></label>
 <label className="block">Department<select name="department" className={inputStyle}><option value="">Choose individual staff below</option>{Object.values(TeamDept).map(d=><option key={d}>{d}</option>)}</select></label>
 <fieldset><legend>Individual staff · used when no department is chosen</legend>{members.map(m=><label className="flex min-h-11 gap-3 p-2" key={m.id}><input type="checkbox" name="members" value={m.id}/>{m.displayName}{m.status==="INVITED"?" · not signed in yet":""}</label>)}</fieldset>
 <label className="block">Due date · {venue.timezone}<input className={inputStyle} name="dueDate" type="date"/></label><p className="text-sm">Leave blank to keep any due date already set.</p><p className="text-sm">Assignments appear in Team Hub. No texts or emails are sent.</p>
 </ActionForm>
 {rows.map(row=><section key={row.id} className="space-y-4 rounded border border-line p-5"><h2 className="text-xl">{row.member} · {row.title}</h2>{row.invited&&<p className="text-sm text-muted">Not signed in yet. This will be waiting at their first login.</p>}<p>{row.done} of {row.items.length} complete{row.dueAt?" · Due "+row.dueAt.toLocaleDateString("en-US",{timeZone:venue.timezone}):""}</p>
 <ul className="space-y-4">{row.items.map(item=><li key={item.lessonId}>{item.title} · {item.done?"Complete":item.live?"To do":"Lesson is not live"}{!row.invited&&item.live&&item.requiresDemo&&!item.demonstrated&&<ActionForm restaurantId={restaurantId} id={item.lessonId} op="signoff"><input type="hidden" name="memberId" value={row.membershipId}/><input type="hidden" name="version" value={item.version}/><p>I observed this employee demonstrate the skill.</p></ActionForm>}</li>)}</ul>
 <ActionForm restaurantId={restaurantId} id={row.id} op="unassign" confirm={`Remove ${row.title} from ${row.member}? Their finished lessons stay on record.`}/>
 </section>)}</main>;
}

