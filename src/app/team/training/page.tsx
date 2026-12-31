import Link from "next/link";
import {notFound} from "next/navigation";
import {TeamAccessDenied} from "@/lib/team/access";
import {trainingOverview} from "@/lib/team/training-modules";
import {prisma} from "@/lib/prisma";
export const dynamic="force-dynamic";
export default async function Training({searchParams}:{searchParams:{restaurantId?:string}}){
 const restaurantId=searchParams.restaurantId;if(!restaurantId)notFound();
 const rows=await trainingOverview(restaurantId).catch(e=>{if(e instanceof TeamAccessDenied)notFound();throw e;});
 const venue=await prisma.restaurant.findUniqueOrThrow({where:{id:restaurantId},select:{timezone:true}});
 return <main className="mx-auto max-w-3xl space-y-5 p-5"><nav className="flex gap-6"><Link href={"/team?restaurantId="+encodeURIComponent(restaurantId)}>What's new</Link><span>Training</span></nav><h1 className="font-display text-3xl">Your training</h1>
 {!rows.length&&<p>No training modules are available yet.</p>}
 {rows.map(row=><section key={row.id} className="space-y-3 rounded border border-line p-5"><h2 className="text-2xl">{row.title}</h2><p>{row.description}</p><p>{row.done} of {row.items.length} complete{row.assignment?" · Assigned to you":""}{row.assignment?.dueAt?" · Due "+row.assignment.dueAt.toLocaleDateString("en-US",{timeZone:venue.timezone}):""}</p><progress className="w-full" value={row.done} max={row.items.length||1}/>
 <ol className="list-inside list-decimal space-y-3">{row.items.map(item=><li key={item.id}>{item.available?<Link href={"/team/learn/"+item.lessonId+"?restaurantId="+encodeURIComponent(restaurantId)}>{item.title}</Link>:item.title} · {item.done?"Complete":item.available?"To do":"Back soon"}{item.requiresDemo?" · Manager demonstration required":""}</li>)}</ol>
 </section>)}</main>;
}

