import { Prisma, TeamDept } from "@prisma/client";
import { requireTeamAccess, visibleLessonFilter, type TeamViewer } from "./access";
import { teamDb } from "./db";
import { authorMembership, publicationDates } from "./lessons";
import { teamTrackingMembership } from "./tracking";
import { validateQuestions, gradeQuiz, publishProblem, lessonFitsModule } from "./training-content";
export async function trainingTransaction<T>(restaurantId:string,work:(tx:ReturnType<typeof teamDb>)=>Promise<T>):Promise<T>{
 const db=teamDb(restaurantId);
 for(let retry=0;;retry++)try{return await db.$transaction(tx=>work(tx as unknown as ReturnType<typeof teamDb>),{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}
 catch(error){
  if(retry>=7||!(error instanceof Prisma.PrismaClientKnownRequestError)||error.code!=="P2034")throw error;
  // Staff often tap at the same moment (pre-shift). Spread the retries so they stop colliding.
  await new Promise(resolve=>setTimeout(resolve,Math.random()*60*2**Math.min(retry,4)));
 }
}
export function moduleVisibility(viewer:TeamViewer):Prisma.TeamModuleWhereInput{
 return {archived:false,status:"PUBLISHED",...(viewer.role==="MANAGER"?{}:{managersOnly:false,OR:[{audience:{isEmpty:true}},{audience:{hasSome:viewer.departments}}]})};
}
async function audit(tx:ReturnType<typeof teamDb>,v:TeamViewer,action:string,targetId:string,detail:Prisma.InputJsonValue={}){
 await tx.teamActionLog.create({data:{restaurantId:v.restaurantId,actorId:v.membershipId??v.clerkUserId,action,targetType:"Training",targetId,detail}});
}
const sameContent=(saved:Record<string,unknown>,next:Record<string,unknown>)=>Object.keys(next).every(k=>JSON.stringify(saved[k])===JSON.stringify(next[k]));
const plainQuestion=(q:{prompt:string;options:string[];answerIndex:number|null;explanation?:string|null})=>[q.prompt,q.options,q.answerIndex,q.explanation||null];
export async function saveWrittenLesson(restaurantId:string,data:{id?:string;updatedAt?:string;title:string;takeaway:string;category:string;body:string;audience:TeamDept[];managersOnly:boolean;moduleOnly:boolean;material:boolean;questions?:unknown;passMark?:number}){
 const v=await requireTeamAccess(restaurantId,"CONTRIBUTOR");
 if(!data.title?.trim()||data.title.length>160||!data.takeaway?.trim()||data.takeaway.length>2000||!data.category?.trim()||data.category.length>80||typeof data.body!=="string"||data.body.length>100000||!Array.isArray(data.audience)||data.audience.some(d=>!Object.values(TeamDept).includes(d))||[data.managersOnly,data.moduleOnly,data.material].some(b=>typeof b!=="boolean"))throw new Error("Check lesson title, takeaway, category and content.");
 const questions=data.questions===undefined?undefined:validateQuestions(data.questions);
 const passMark=data.passMark??80;if(!Number.isInteger(passMark)||passMark<1||passMark>100)throw new Error("Pass mark must be 1 to 100.");
 const authorId=await authorMembership(v);
 return trainingTransaction(restaurantId,async tx=>{
  const old=data.id?await tx.teamLesson.findFirst({where:{id:data.id,...(v.role==="MANAGER"?{}:{authorId,status:{in:["DRAFT","REVIEW"]}})},include:{mediaAsset:{select:{status:true}},quizQuestions:{orderBy:{position:"asc"}}}}):null;
  if(data.id&&!old)throw new Error("Lesson not found.");
  if(old?.status==="ARCHIVED")throw new Error("Restore this lesson first.");
  const change={title:data.title.trim(),takeaway:data.takeaway.trim(),category:data.category.trim(),body:data.body.trim()||null,audience:data.audience,managersOnly:data.managersOnly,moduleOnly:data.moduleOnly,passMark};
  if(old&&(!data.updatedAt||old.updatedAt.toISOString()!==data.updatedAt)){
   // Saving again after a lost connection: the first save landed, so there is nothing left to do.
   if(sameContent(old,change)&&(questions===undefined||sameContent({q:old.quizQuestions.map(plainQuestion)},{q:questions.map(plainQuestion)})))return old.id;
   throw new Error("Someone saved this lesson after you opened it. Copy your changes, reload the page, then add them again.");
  }
  if(!old){
   const repeat=await tx.teamLesson.findFirst({where:{authorId,status:"DRAFT",mediaAssetId:null,createdAt:{gte:new Date(Date.now()-600000)},title:change.title,takeaway:change.takeaway,category:change.category,body:change.body},orderBy:{createdAt:"desc"}});
   if(repeat&&sameContent(repeat,change))return repeat.id;
  }
  // Edits keep a live lesson live. Only managers can edit one, so the save is also the review.
  const live=old?.status==="PUBLISHED";
  if(live){
   const problem=publishProblem({...old,body:change.body,quizQuestions:questions??old.quizQuestions});
   if(problem)throw new Error("This lesson is live. "+problem);
  }
  const material=!!old&&data.material;
  // A contributor's edit to a queued video lesson must be reviewed before it goes out.
  const status=live?"PUBLISHED" as const:old?.status==="REVIEW"&&v.role==="MANAGER"?"REVIEW" as const:"DRAFT" as const;
  const patch={...change,status,version:old?old.version+(material?1:0):1};
  if(old&&!change.managersOnly&&old.managersOnly)await audit(tx,v,"LESSON_VISIBILITY",old.id,{managersOnly:false});
  if(old&&!sameContent(old,{managersOnly:change.managersOnly,audience:change.audience})){
   const holding=await tx.teamModuleItem.findMany({where:{lessonId:old.id,module:{archived:false}},select:{module:{select:{title:true,managersOnly:true,audience:true}}}});
   const bad=holding.find(i=>!lessonFitsModule(change,i.module));
   if(bad)throw new Error(`The module "${bad.module.title}" is open to people who could no longer see this lesson. Change that module's departments first, or remove the lesson from it.`);
  }
  const row=old?await tx.teamLesson.update({where:{id:old.id},data:patch}):await tx.teamLesson.create({data:{restaurantId,...patch,type:"PRODUCT",source:"UPLOAD",authorId,tags:[]}});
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
  const lesson=await tx.teamLesson.findFirst({where:{id},include:{mediaAsset:true,quizQuestions:{orderBy:{position:"asc"}}}});
  if(!lesson)throw new Error("Lesson not found.");
  if(action==="publish"){
   if(lesson.status==="ARCHIVED")throw new Error("Restore the lesson first.");
   if(lesson.status==="PUBLISHED")throw new Error("This lesson is already live.");
   const problem=publishProblem(lesson);if(problem)throw new Error(problem);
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
  if(!lesson?.body)throw new Error("This lesson was just updated. Reload the page and try again.");
  const old=await tx.teamLessonProgress.findFirst({where:{membershipId:m.id,lessonId:id}});
  const data={lessonVersion:version,readAt:new Date(),...(old&&old.lessonVersion!==version?{watchedAt:null,understoodAt:null,demonstratedAt:null,demonstratedById:null}:{})};
  await tx.teamLessonProgress.upsert({where:{membershipId_lessonId:{membershipId:m.id,lessonId:id}},create:{restaurantId,membershipId:m.id,lessonId:id,...data},update:data});
 });
}
export async function submitTrainingQuiz(restaurantId:string,id:string,version:number,answers:unknown,questionIds:unknown){
 const v=await requireTeamAccess(restaurantId);const m=await teamTrackingMembership(v);if(!m)throw new Error("Claim your staff membership to record progress.");
 return trainingTransaction(restaurantId,async tx=>{
  const lesson=await tx.teamLesson.findFirst({where:{id,version,...visibleLessonFilter(v)},include:{quizQuestions:{orderBy:{position:"asc"}}}});
  if(!lesson)throw new Error("This lesson was just updated. Reload the page and try again.");
  // A live quiz can be edited while someone is taking it; never grade against different questions.
  if(JSON.stringify(questionIds)!==JSON.stringify(lesson.quizQuestions.map(q=>q.id)))throw new Error("This quiz was just updated. Reload the page and take it again.");
  const recent=await tx.teamQuizAttempt.count({where:{membershipId:m.id,createdAt:{gte:new Date(Date.now()-60000)}}});
  if(recent>=10)throw new Error("Please wait a minute before trying again.");
  const result=gradeQuiz(lesson.quizQuestions.map(q=>({...q,explanation:q.explanation??undefined})),answers,lesson.passMark);
  await tx.teamQuizAttempt.create({data:{restaurantId,membershipId:m.id,lessonId:id,lessonVersion:version,answers:answers as Prisma.InputJsonValue,score:result.score,passed:result.passed}});
  const old=await tx.teamLessonProgress.findFirst({where:{membershipId:m.id,lessonId:id}});
  await tx.teamLessonProgress.upsert({where:{membershipId_lessonId:{membershipId:m.id,lessonId:id}},create:{restaurantId,membershipId:m.id,lessonId:id,lessonVersion:version},update:old&&old.lessonVersion!==version?{lessonVersion:version,watchedAt:null,readAt:null,understoodAt:null,demonstratedAt:null,demonstratedById:null}:{}});
  return result;
 });
}

