import { requireTeamAccess,visibleLessonFilter,teamBusinessManagers } from "./access";
import { teamTrackingMembership } from "./tracking";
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
  const assignments=await tx.teamAssignment.findMany({where:{membershipId:target},include:{module:{include:{items:{where:{lesson:visibleLessonFilter(staffViewer)},include:{lesson:{select:{id:true,version:true,body:true,mediaAssetId:true,quizQuestions:{select:{id:true}}}}}}}}}});
  const progress=await tx.teamLessonProgress.findMany({where:{membershipId:target}});
  const passed=await tx.teamQuizAttempt.findMany({where:{membershipId:target,passed:true},select:{lessonId:true,lessonVersion:true}});
  for(const a of assignments){
   const mod=a.module;
   const accessible=!mod.archived&&mod.status==="PUBLISHED"&&(!mod.managersOnly||member.role==="MANAGER")&&(!mod.audience.length||member.role==="MANAGER"||mod.audience.some(d=>member.departments.includes(d)));
   const done=accessible&&mod.items.length>0&&mod.items.every(i=>lessonComplete(i.lesson,progress.find(p=>p.lessonId===i.lessonId)??null,passed.some(p=>p.lessonId===i.lessonId&&p.lessonVersion===i.lesson.version),i.requiresDemo));
   if(done!==!!a.completedAt)await tx.teamAssignment.updateMany({where:{id:a.id,membershipId:target},data:{completedAt:done?new Date():null}});
  }
 });
}

