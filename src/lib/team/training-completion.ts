import { requireTeamAccess,moduleLessonFilter,teamBusinessManagers } from "./access";
import { teamTrackingMembership } from "./tracking";
import { teamDb } from "./db";
import { trainingTransaction } from "./training";
import {lessonComplete} from "./training-content";
export async function refreshTrainingCompletion(restaurantId:string,membershipId?:string){
 const viewer=await requireTeamAccess(restaurantId);
 const self=await teamTrackingMembership(viewer);
 const target=membershipId??self?.id;if(!target)return;
 if(viewer.role!=="MANAGER"&&target!==self?.id)throw new Error("Access denied.");
 const managers=await teamBusinessManagers(restaurantId);
 await trainingTransaction(restaurantId,async tx=>{
  const member=await tx.teamMembership.findFirst({where:{id:target,status:"ACTIVE"}});
  if(!member)return;
  const effectiveRole=member.role==="MANAGER"||!!member.clerkUserId&&managers.has(member.clerkUserId)?"MANAGER" as const:member.role;
  const staffViewer={...viewer,membershipId:target,role:effectiveRole,departments:member.departments};
  const assignments=await tx.teamAssignment.findMany({where:{membershipId:target},include:{module:{include:{items:{where:{lesson:moduleLessonFilter(staffViewer)},include:{lesson:{select:{id:true,status:true,version:true,body:true,mediaAssetId:true,quizQuestions:{select:{id:true}}}}}}}}}});
  const progress=await tx.teamLessonProgress.findMany({where:{membershipId:target}});
  const passed=await tx.teamQuizAttempt.findMany({where:{membershipId:target,passed:true},select:{lessonId:true,lessonVersion:true}});
  for(const a of assignments){
   const mod=a.module;
   const accessible=!mod.archived&&mod.status==="PUBLISHED"&&(!mod.managersOnly||effectiveRole==="MANAGER")&&(!mod.audience.length||effectiveRole==="MANAGER"||mod.audience.some(d=>member.departments.includes(d)));
   const done=accessible&&mod.items.length>0&&mod.items.every(i=>i.lesson.status==="PUBLISHED"&&lessonComplete(i.lesson,progress.find(p=>p.lessonId===i.lessonId)??null,passed.some(p=>p.lessonId===i.lessonId&&p.lessonVersion===i.lesson.version),i.requiresDemo));
   if(done!==!!a.completedAt)await tx.teamAssignment.updateMany({where:{id:a.id,membershipId:target},data:{completedAt:done?new Date():null}});
  }
 });
}

/** What the signed-in person already finished on the current version of a lesson. */
export async function myLessonState(restaurantId:string,lesson:{id:string;version:number;body:string|null;mediaAssetId:string|null;quizQuestions:unknown[]}){
 const member=await teamTrackingMembership(await requireTeamAccess(restaurantId));
 if(!member)return {read:false,quizScore:null,complete:false};
 const db=teamDb(restaurantId),mine={membershipId:member.id,lessonId:lesson.id,lessonVersion:lesson.version};
 const progress=await db.teamLessonProgress.findFirst({where:mine});
 const passed=await db.teamQuizAttempt.findFirst({where:{...mine,passed:true},orderBy:{score:"desc"},select:{score:true}});
 return {read:!!progress?.readAt,quizScore:passed?.score??null,complete:lessonComplete(lesson,progress,!!passed)};
}
