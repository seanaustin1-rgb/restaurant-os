import { Prisma, TeamDept } from "@prisma/client";
import { requireTeamAccess, visibleLessonFilter, type TeamViewer } from "./access";
import { teamDb } from "./db";
import { authorMembership, publicationDates } from "./lessons";
import { teamTrackingMembership } from "./tracking";
import { validateQuestions, gradeQuiz } from "./training-content";
export async function trainingTransaction<T>(restaurantId:string,work:(tx:ReturnType<typeof teamDb>)=>Promise<T>):Promise<T>{
 const db=teamDb(restaurantId);
 for(let retry=0;;retry++)try{return await db.$transaction(tx=>work(tx as unknown as ReturnType<typeof teamDb>),{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}
 catch(error){if(retry>=2||!(error instanceof Prisma.PrismaClientKnownRequestError)||error.code!=="P2034")throw error;}
}
export function moduleVisibility(viewer:TeamViewer):Prisma.TeamModuleWhereInput{
 return {archived:false,status:"PUBLISHED",...(viewer.role==="MANAGER"?{}:{managersOnly:false,OR:[{audience:{isEmpty:true}},{audience:{hasSome:viewer.departments}}]})};
}
async function audit(tx:ReturnType<typeof teamDb>,v:TeamViewer,action:string,targetId:string,detail:Prisma.InputJsonValue={}){
 await tx.teamActionLog.create({data:{restaurantId:v.restaurantId,actorId:v.membershipId??v.clerkUserId,action,targetType:"Training",targetId,detail}});
}
export async function saveWrittenLesson(restaurantId:string,data:{id?:string;updatedAt?:string;title:string;takeaway:string;category:string;body:string;audience:TeamDept[];managersOnly:boolean;moduleOnly:boolean;material:boolean;questions?:unknown;passMark?:number}){
 const v=await requireTeamAccess(restaurantId,"CONTRIBUTOR");
 if(!data.title?.trim()||data.title.length>160||!data.takeaway?.trim()||data.takeaway.length>2000||!data.category?.trim()||data.category.length>80||typeof data.body!=="string"||data.body.length>100000||!Array.isArray(data.audience)||data.audience.some(d=>!Object.values(TeamDept).includes(d))||[data.managersOnly,data.moduleOnly,data.material].some(b=>typeof b!=="boolean"))throw new Error("Check lesson title, takeaway, category and content.");
 const questions=data.questions===undefined?undefined:validateQuestions(data.questions);
 const passMark=data.passMark??80;if(!Number.isInteger(passMark)||passMark<1||passMark>100)throw new Error("Pass mark must be 1 to 100.");
 const authorId=await authorMembership(v);
 return trainingTransaction(restaurantId,async tx=>{
  const old=data.id?await tx.teamLesson.findFirst({where:{id:data.id,...(v.role==="MANAGER"?{}:{authorId,status:{in:["DRAFT","REVIEW"]}})}}):null;
  if(data.id&&!old)throw new Error("Lesson not found.");
  if(old&&(!data.updatedAt||old.updatedAt.toISOString()!==data.updatedAt))throw new Error("Lesson changed. Reload before saving.");
  if(old?.status==="ARCHIVED")throw new Error("Restore this lesson first.");
  const change={title:data.title.trim(),takeaway:data.takeaway.trim(),category:data.category.trim(),body:data.body.trim()||null,audience:data.audience,managersOnly:data.managersOnly,moduleOnly:data.moduleOnly,passMark};
  const material=!!old&&(data.material||data.questions!==undefined||passMark!==old.passMark);
  const patch={...change,...(old?{version:material?old.version+1:old.version,status:material?"DRAFT" as const:old.status}:{} )};
  if(old?.status==="PUBLISHED"&&!material&&JSON.stringify([old.body,old.mediaAssetId,old.audience,old.managersOnly])!==JSON.stringify([change.body,old.mediaAssetId,change.audience,change.managersOnly]))throw new Error("Mark content or audience changes as material.");
  if(old&&!change.managersOnly&&old.managersOnly)await audit(tx,v,"LESSON_VISIBILITY",old.id,{managersOnly:false});
  // A lesson made private cannot remain in a staff-visible module.
  if(old&&change.managersOnly) {
   const bad=await tx.teamModuleItem.count({where:{lessonId:old.id,module:{managersOnly:false,archived:false}}});
   if(bad)throw new Error("Make containing modules managers-only before this change.");
  }
  const row=old?await tx.teamLesson.update({where:{id:old.id},data:patch}):await tx.teamLesson.create({data:{restaurantId,...patch,type:"PRODUCT",source:"UPLOAD",authorId,tags:[],status:"DRAFT"}});
  if(material)await tx.teamAssignment.updateMany({where:{module:{items:{some:{lessonId:row.id}}}},data:{completedAt:null}});
  if(questions!==undefined){
   await tx.teamQuizQuestion.deleteMany({where:{lessonId:row.id}});
   if(questions.length)await tx.teamQuizQuestion.createMany({data:questions.map((q,position)=>({restaurantId,lessonId:row.id,position,...q,explanation:q.explanation??null}))});
  }
  await audit(tx,v,old?"EDIT_LESSON":"CREATE_LESSON",row.id,{material});
  return row.id;
 });
}
export async function changeLessonStatus(restaurantId:string,id:string,action:"publish"|"archive"|"restore"){
 const v=await requireTeamAccess(restaurantId,"MANAGER");
 await trainingTransaction(restaurantId,async tx=>{
  const lesson=await tx.teamLesson.findFirst({where:{id},include:{mediaAsset:true,quizQuestions:true}});
  if(!lesson)throw new Error("Lesson not found.");
  if(action==="publish"){
   if(lesson.status==="ARCHIVED")throw new Error("Restore the lesson first.");
   if(lesson.mediaAssetId&&lesson.mediaAsset?.status!=="READY"||!lesson.mediaAssetId&&!lesson.body?.trim()&&!lesson.quizQuestions.length||lesson.quizQuestions.some(q=>q.answerIndex===null))throw new Error("Add readable content, a ready video or a reviewed quiz with every answer marked.");
  }
  const status=action==="publish"?"PUBLISHED":action==="archive"?"ARCHIVED":"DRAFT";
  if(action==="restore"&&lesson.status!=="ARCHIVED")throw new Error("Lesson is not archived.");
  await tx.teamLesson.update({where:{id},data:{status,...(action==="publish"?publicationDates(lesson.type):{})}});
  await audit(tx,v,action.toUpperCase()+"_LESSON",id);
 });
}
export async function recordWrittenRead(restaurantId:string,id:string,version:number){
 const v=await requireTeamAccess(restaurantId);const m=await teamTrackingMembership(v);if(!m)throw new Error("Claim your staff membership to record progress.");
 await trainingTransaction(restaurantId,async tx=>{
  const lesson=await tx.teamLesson.findFirst({where:{id,version,...visibleLessonFilter(v)},select:{body:true}});
  if(!lesson?.body)throw new Error("Lesson not found or changed.");
  const old=await tx.teamLessonProgress.findFirst({where:{membershipId:m.id,lessonId:id}});
  const data={lessonVersion:version,readAt:new Date(),...(old&&old.lessonVersion!==version?{watchedAt:null,understoodAt:null,demonstratedAt:null,demonstratedById:null}:{})};
  await tx.teamLessonProgress.upsert({where:{membershipId_lessonId:{membershipId:m.id,lessonId:id}},create:{restaurantId,membershipId:m.id,lessonId:id,...data},update:data});
 });
}
export async function submitTrainingQuiz(restaurantId:string,id:string,version:number,answers:unknown){
 const v=await requireTeamAccess(restaurantId);const m=await teamTrackingMembership(v);if(!m)throw new Error("Claim your staff membership to record progress.");
 return trainingTransaction(restaurantId,async tx=>{
  const lesson=await tx.teamLesson.findFirst({where:{id,version,...visibleLessonFilter(v)},include:{quizQuestions:{orderBy:{position:"asc"}}}});
  if(!lesson)throw new Error("Lesson not found or changed.");
  const recent=await tx.teamQuizAttempt.count({where:{membershipId:m.id,createdAt:{gte:new Date(Date.now()-60000)}}});
  if(recent>=10)throw new Error("Please wait a minute before trying again.");
  const result=gradeQuiz(lesson.quizQuestions.map(q=>({...q,explanation:q.explanation??undefined})),answers,lesson.passMark);
  await tx.teamQuizAttempt.create({data:{restaurantId,membershipId:m.id,lessonId:id,lessonVersion:version,answers:answers as Prisma.InputJsonValue,score:result.score,passed:result.passed}});
  const old=await tx.teamLessonProgress.findFirst({where:{membershipId:m.id,lessonId:id}});
  await tx.teamLessonProgress.upsert({where:{membershipId_lessonId:{membershipId:m.id,lessonId:id}},create:{restaurantId,membershipId:m.id,lessonId:id,lessonVersion:version},update:old&&old.lessonVersion!==version?{lessonVersion:version,watchedAt:null,readAt:null,understoodAt:null,demonstratedAt:null,demonstratedById:null}:{}});
  return result;
 });
}

