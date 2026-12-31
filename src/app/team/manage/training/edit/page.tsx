import Link from "next/link";
import {notFound} from "next/navigation";
import {requireTeamAccess,TeamAccessDenied} from "@/lib/team/access";
import {teamDb} from "@/lib/team/db";
import {LessonEditor} from "../../../training/lesson-editor";
export const dynamic="force-dynamic";
export default async function Edit({searchParams}:{searchParams:{restaurantId?:string;id?:string}}){
 const restaurantId=searchParams.restaurantId;if(!restaurantId)notFound();
 const v=await requireTeamAccess(restaurantId,"CONTRIBUTOR").catch(e=>{if(e instanceof TeamAccessDenied)notFound();throw e;});
 const row=searchParams.id?await teamDb(restaurantId).teamLesson.findFirst({where:{id:searchParams.id,...(v.role==="MANAGER"?{}:{authorId:v.membershipId??"",status:{in:["DRAFT","REVIEW"]}})}}):null;
 if(searchParams.id&&!row)notFound();
 return <main className="mx-auto max-w-2xl space-y-5 p-5"><Link href={"/team/manage/training?restaurantId="+encodeURIComponent(restaurantId)}>← Lessons</Link><h1 className="text-3xl">{row?"Edit lesson":"Write or import a lesson"}</h1><LessonEditor maxFileBytes={process.env.VERCEL && process.env.VERCEL_SUPPORT_LARGE_REQUEST_BODY!=="1"?4*1024*1024:10*1024*1024} restaurantId={restaurantId} lesson={row?{...row,updatedAt:row.updatedAt.toISOString(),wasPublished:!!row.publishedAt}:undefined}/></main>;
}

