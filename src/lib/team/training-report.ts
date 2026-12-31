import {requireTeamAccess,teamBusinessManagers} from "./access";
import {teamDb} from "./db";
import {lessonComplete} from "./training-content";
export async function trainingReport(restaurantId:string){
 await requireTeamAccess(restaurantId,"MANAGER");const db=teamDb(restaurantId);
 const managers=await teamBusinessManagers(restaurantId);
 const assignments=await db.teamAssignment.findMany({where:{membership:{status:{in:["ACTIVE","INVITED"]}},module:{archived:false,status:"PUBLISHED"}},include:{membership:{select:{id:true,displayName:true,status:true,clerkUserId:true,role:true,departments:true}},module:{include:{items:{orderBy:{position:"asc"},include:{lesson:{select:{id:true,title:true,status:true,managersOnly:true,audience:true,body:true,mediaAssetId:true,version:true,quizQuestions:{select:{id:true}}}}}}}}},orderBy:[{membership:{displayName:"asc"}},{createdAt:"asc"}]});
 const progress=await db.teamLessonProgress.findMany({where:{membershipId:{in:assignments.map(a=>a.membershipId)}}});
 const attempts=await db.teamQuizAttempt.findMany({where:{membershipId:{in:assignments.map(a=>a.membershipId)},passed:true},select:{membershipId:true,lessonId:true,lessonVersion:true}});
 type Person=(typeof assignments)[number]["membership"];
 const isManager=(m:Person)=>m.role==="MANAGER"||!!m.clerkUserId&&managers.has(m.clerkUserId);
 const canSee=(m:Person,x:{managersOnly:boolean;audience:Person["departments"]})=>isManager(m)||!x.managersOnly&&(!x.audience.length||x.audience.some(d=>m.departments.includes(d)));
 return assignments.filter(a=>canSee(a.membership,a.module)).map(a=>{
  // A lesson that is down still counts, as unfinished. An archived one does not.
  const items=a.module.items.filter(i=>i.lesson.status!=="ARCHIVED"&&canSee(a.membership,i.lesson)).map(i=>{
   const p=progress.find(p=>p.membershipId===a.membershipId&&p.lessonId===i.lessonId);
   const quizPassed=attempts.some(q=>q.membershipId===a.membershipId&&q.lessonId===i.lessonId&&q.lessonVersion===i.lesson.version);
   return {lessonId:i.lessonId,title:i.lesson.title,version:i.lesson.version,live:i.lesson.status==="PUBLISHED",requiresDemo:i.requiresDemo,demonstrated:!!p&&p.lessonVersion===i.lesson.version&&!!p.demonstratedAt,done:i.lesson.status==="PUBLISHED"&&lessonComplete(i.lesson,p??null,quizPassed,i.requiresDemo)};
  });
  return {id:a.id,moduleId:a.moduleId,title:a.module.title,membershipId:a.membershipId,member:a.membership.displayName,invited:a.membership.status==="INVITED",dueAt:a.dueAt,items,done:items.filter(i=>i.done).length};
 });
}

