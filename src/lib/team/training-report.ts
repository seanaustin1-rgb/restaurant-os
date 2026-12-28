import {requireTeamAccess,teamBusinessManagers} from "./access";
import {teamDb} from "./db";
import {lessonComplete} from "./training-content";
export async function trainingReport(restaurantId:string){
 await requireTeamAccess(restaurantId,"MANAGER");const db=teamDb(restaurantId);
 const managers=await teamBusinessManagers(restaurantId);
 const assignments=await db.teamAssignment.findMany({where:{membership:{status:"ACTIVE"},module:{archived:false,status:"PUBLISHED"}},include:{membership:{select:{id:true,displayName:true,clerkUserId:true,role:true,departments:true}},module:{include:{items:{orderBy:{position:"asc"},include:{lesson:{select:{id:true,title:true,status:true,managersOnly:true,audience:true,body:true,mediaAssetId:true,version:true,quizQuestions:{select:{id:true}}}}}}}}}});
 const progress=await db.teamLessonProgress.findMany({where:{membershipId:{in:assignments.map(a=>a.membershipId)}}});
 const attempts=await db.teamQuizAttempt.findMany({where:{membershipId:{in:assignments.map(a=>a.membershipId)},passed:true},select:{membershipId:true,lessonId:true,lessonVersion:true}});
 return assignments.filter(a=>(!a.module.managersOnly||(a.membership.role==="MANAGER"||!!a.membership.clerkUserId&&managers.has(a.membership.clerkUserId)))&&(!a.module.audience.length||(a.membership.role==="MANAGER"||!!a.membership.clerkUserId&&managers.has(a.membership.clerkUserId))||a.module.audience.some(d=>a.membership.departments.includes(d)))).map(a=>{
  const items=a.module.items.filter(i=>i.lesson.status==="PUBLISHED"&&(!i.lesson.managersOnly||a.membership.role==="MANAGER")&&(!i.lesson.audience.length||(a.membership.role==="MANAGER"||!!a.membership.clerkUserId&&managers.has(a.membership.clerkUserId))||i.lesson.audience.some(d=>a.membership.departments.includes(d)))).map(i=>{
   const p=progress.find(p=>p.membershipId===a.membershipId&&p.lessonId===i.lessonId);
   const quizPassed=attempts.some(q=>q.membershipId===a.membershipId&&q.lessonId===i.lessonId&&q.lessonVersion===i.lesson.version);
   return {lessonId:i.lessonId,title:i.lesson.title,version:i.lesson.version,requiresDemo:i.requiresDemo,demonstrated:!!p&&p.lessonVersion===i.lesson.version&&!!p.demonstratedAt,done:lessonComplete(i.lesson,p??null,quizPassed,i.requiresDemo)};
  });
  return {id:a.id,moduleId:a.moduleId,title:a.module.title,membershipId:a.membershipId,member:a.membership.displayName,dueAt:a.dueAt,items,done:items.filter(i=>i.done).length};
 });
}

