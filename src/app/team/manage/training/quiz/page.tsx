import Link from "next/link";
import {notFound} from "next/navigation";
import {requireTeamAccess,TeamAccessDenied} from "@/lib/team/access";
import {teamDb} from "@/lib/team/db";
import {QuizEditor} from "../../../training/quiz-editor";
export const dynamic="force-dynamic";
export default async function Quiz({searchParams}:{searchParams:{restaurantId?:string;id?:string}}){
 const restaurantId=searchParams.restaurantId;if(!restaurantId||!searchParams.id)notFound();
 const v=await requireTeamAccess(restaurantId,"CONTRIBUTOR").catch(e=>{if(e instanceof TeamAccessDenied)notFound();throw e;});
 const row=await teamDb(restaurantId).teamLesson.findFirst({where:{id:searchParams.id,...(v.role==="MANAGER"?{}:{authorId:v.membershipId??"",status:{in:["DRAFT","REVIEW"]}})},include:{quizQuestions:{orderBy:{position:"asc"}}}});
 if(!row)notFound();
 return <main className="mx-auto max-w-2xl space-y-5 p-5"><Link href={"/team/manage/training?restaurantId="+encodeURIComponent(restaurantId)}>← Lessons</Link><h1 className="text-3xl">Quiz · {row.title}</h1>
 <QuizEditor maxFileBytes={process.env.VERCEL && process.env.VERCEL_SUPPORT_LARGE_REQUEST_BODY!=="1"?4*1024*1024:10*1024*1024} restaurantId={restaurantId} id={row.id} updatedAt={row.updatedAt.toISOString()} initial={row.quizQuestions.map(q=>({...q,explanation:q.explanation??undefined}))} passMark={row.passMark} live={row.status==="PUBLISHED"} wasPublished={!!row.publishedAt}/></main>;
}

