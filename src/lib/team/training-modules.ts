import { TeamDept } from "@prisma/client";
import { requireTeamAccess, moduleLessonFilter, teamBusinessManagers } from "./access";
import { teamDb } from "./db";
import { trainingTransaction, moduleVisibility } from "./training";
import { lessonComplete, lessonFitsModule } from "./training-content";
import { teamTrackingMembership } from "./tracking";
import { authorMembership } from "./lessons";
import { prisma } from "@/lib/prisma";
export function validateModuleItems(items:unknown):{lessonId:string;requiresDemo:boolean}[]{
 if(!Array.isArray(items)||items.length>100||items.some(i=>!i||typeof i.lessonId!=="string"||!i.lessonId||typeof i.requiresDemo!=="boolean")||new Set(items.map(i=>i.lessonId)).size!==items.length)throw new Error("Choose up to 100 different lessons.");
 // Only these two fields: anything else the browser sends could redirect the write to another module.
 return items.map(({lessonId,requiresDemo})=>({lessonId,requiresDemo}));
}
export async function saveTrainingModule(restaurantId:string,data:{id?:string;title:string;description:string;audience:TeamDept[];managersOnly:boolean;items:unknown;position:number;publish:boolean}){
 const v=await requireTeamAccess(restaurantId,"MANAGER");const items=validateModuleItems(data.items);
 if(!data.title?.trim()||data.title.length>160||data.description.length>3000||!Array.isArray(data.audience)||data.audience.some(d=>!Object.values(TeamDept).includes(d))||typeof data.managersOnly!=="boolean"||typeof data.publish!=="boolean"||!Number.isInteger(data.position)||data.position<0||data.position>10000)throw new Error("Check module details.");
 return trainingTransaction(restaurantId,async tx=>{
  const previous=data.id?await tx.teamModule.findFirst({where:{id:data.id}}):null;
  if(data.id&&!previous)throw new Error("Module not found.");
  if(previous?.archived)throw new Error("Restore the module before editing.");
  const lessons=await tx.teamLesson.findMany({where:{id:{in:items.map(i=>i.lessonId)}},select:{id:true,managersOnly:true,status:true,audience:true}});
  if(lessons.length!==items.length||lessons.some(l=>l.status==="ARCHIVED"||!lessonFitsModule(l,data)))throw new Error("Module audience must fit every lesson. Remove archived or inaccessible lessons.");
  if(data.publish&&(!items.length||lessons.some(l=>l.status!=="PUBLISHED")))throw new Error("Publish every lesson before publishing a module.");
  const patch={title:data.title.trim(),description:data.description.trim()||null,audience:data.audience,managersOnly:data.managersOnly,position:data.position,status:data.publish?"PUBLISHED" as const:"DRAFT" as const};
  if(!data.id){
   // Saving again after a lost connection must not create a second copy.
   const same=await tx.teamModule.findMany({where:{archived:false,title:patch.title,description:patch.description,managersOnly:patch.managersOnly,position:patch.position,status:patch.status},include:{items:{orderBy:{position:"asc"}}}});
   const repeat=same.find(m=>JSON.stringify([m.audience,m.items.map(i=>[i.lessonId,i.requiresDemo])])===JSON.stringify([patch.audience,items.map(i=>[i.lessonId,i.requiresDemo])]));
   if(repeat)return repeat.id;
  }
  const row=data.id?await tx.teamModule.update({where:{id:data.id},data:patch}):await tx.teamModule.create({data:{restaurantId,...patch}});
  // Delete and recreate positions in one transaction to avoid unique-index collisions.
  await tx.teamModuleItem.deleteMany({where:{moduleId:row.id}});
  if(items.length)await tx.teamModuleItem.createMany({data:items.map((item,position)=>({restaurantId,moduleId:row.id,...item,position}))});
  await tx.teamActionLog.create({data:{restaurantId,actorId:v.clerkUserId,action:"SAVE_MODULE",targetType:"TeamModule",targetId:row.id}});
  return row.id;
 });
}
export async function starterModules(restaurantId:string){
 await requireTeamAccess(restaurantId,"MANAGER");
 await trainingTransaction(restaurantId,async tx=>{
  for(const [position,title] of ["Table service","Wine knowledge","Beer knowledge","Menu training","Spirits and cocktails"].entries())
   if(!await tx.teamModule.findFirst({where:{title}}))await tx.teamModule.create({data:{restaurantId,title,position,audience:[],managersOnly:false,status:"DRAFT"}});
 });
}
export async function archiveTrainingModule(restaurantId:string,id:string,archived:boolean){
 const v=await requireTeamAccess(restaurantId,"MANAGER");
 await trainingTransaction(restaurantId,async tx=>{
  const changed=await tx.teamModule.updateMany({where:{id},data:{archived,status:"DRAFT"}});
  if(!changed.count)throw new Error("Module not found.");
  await tx.teamActionLog.create({data:{restaurantId,actorId:v.clerkUserId,action:archived?"ARCHIVE_MODULE":"RESTORE_MODULE",targetType:"TeamModule",targetId:id}});
 });
}
export async function trainingOverview(restaurantId:string){
 const v=await requireTeamAccess(restaurantId);const db=teamDb(restaurantId);const member=await teamTrackingMembership(v);
 const modules=await db.teamModule.findMany({where:moduleVisibility(v),orderBy:[{position:"asc"},{id:"asc"}],include:{items:{where:{lesson:moduleLessonFilter(v)},orderBy:{position:"asc"},include:{lesson:{select:{id:true,title:true,status:true,version:true,body:true,mediaAssetId:true,quizQuestions:{select:{id:true}}}}}}}});
 const progress=member?await db.teamLessonProgress.findMany({where:{membershipId:member.id}}):[];
 const attempts=member?await db.teamQuizAttempt.findMany({where:{membershipId:member.id,passed:true},select:{lessonId:true,lessonVersion:true}}):[];
 const assignments=member?await db.teamAssignment.findMany({where:{membershipId:member.id},select:{id:true,moduleId:true,dueAt:true}}):[];
 return modules.map(m=>{
  const items=m.items.map(i=>({id:i.id,lessonId:i.lesson.id,available:i.lesson.status==="PUBLISHED",title:i.lesson.status==="PUBLISHED"?i.lesson.title:"Lesson being updated",requiresDemo:i.requiresDemo,done:i.lesson.status==="PUBLISHED"&&lessonComplete(i.lesson,progress.find(p=>p.lessonId===i.lessonId)??null,attempts.some(a=>a.lessonId===i.lessonId&&a.lessonVersion===i.lesson.version),i.requiresDemo)}));
  return {id:m.id,title:m.title,description:m.description,items,done:items.filter(i=>i.done).length,assignment:assignments.find(a=>a.moduleId===m.id)??null};
 });
}
export function localDueDate(date:string,timezone:string):Date|null{
 if(!date)return null;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error("Choose a valid due date.");
 const [y,m,d]=date.split("-").map(Number);const target=Date.UTC(y,m-1,d,23,59,59);
 if(new Date(target).toISOString().slice(0,10)!==date)throw new Error("Choose a valid due date.");
 let result=target;
 const fmt=new Intl.DateTimeFormat("en-US",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
 for(let i=0;i<3;i++){
  const p=Object.fromEntries(fmt.formatToParts(new Date(result)).map(p=>[p.type,p.value]));
  result+=target-Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);
 }
 return new Date(result);
}
export async function assignTraining(restaurantId:string,moduleId:string,memberIds:string[],department:TeamDept|"",dueDate:string){
 const v=await requireTeamAccess(restaurantId,"MANAGER");
 if(!Array.isArray(memberIds)||!department&&!memberIds.length||memberIds.length>500||memberIds.some(id=>typeof id!=="string")||department&&!Object.values(TeamDept).includes(department))throw new Error("Choose staff or a department.");
 const venue=await prisma.restaurant.findUniqueOrThrow({where:{id:restaurantId},select:{timezone:true}});
 const dueAt=localDueDate(dueDate,venue.timezone);
 const managers=await teamBusinessManagers(restaurantId);
 const authorId=await authorMembership(v);
 if(!authorId)throw new Error("Claim your own staff membership before assigning training.");
 await trainingTransaction(restaurantId,async tx=>{
  const mod=await tx.teamModule.findFirst({where:{id:moduleId,...moduleVisibility(v)},include:{items:{include:{lesson:{select:{status:true}}}}}});
  if(!mod||!mod.items.length||mod.items.some(i=>i.lesson.status!=="PUBLISHED"))throw new Error("Publish the module and its lessons before assigning.");
  const members=await tx.teamMembership.findMany({where:{status:{in:["ACTIVE","INVITED"]},...(department?{departments:{has:department}}:{id:{in:memberIds}})}});
  if(!department&&members.length!==new Set(memberIds).size)throw new Error("Staff member not found.");
  for(const member of members){
   if(!(member.role==="MANAGER"||!!member.clerkUserId&&managers.has(member.clerkUserId))&&(mod.managersOnly||mod.audience.length&&!mod.audience.some(d=>member.departments.includes(d))))throw new Error("Assignment includes staff outside the module audience.");
   await tx.teamAssignment.upsert({where:{moduleId_membershipId:{moduleId,membershipId:member.id}},create:{restaurantId,moduleId,membershipId:member.id,assignedById:authorId,dueAt},update:{...(dueAt?{dueAt}:{}),completedAt:null}});
  }
  await tx.teamActionLog.create({data:{restaurantId,actorId:v.clerkUserId,action:"ASSIGN_MODULE",targetType:"TeamModule",targetId:moduleId,detail:{count:members.length}}});
 });
}
export async function unassignTraining(restaurantId:string,assignmentId:string){
 const v=await requireTeamAccess(restaurantId,"MANAGER");
 await trainingTransaction(restaurantId,async tx=>{
  const row=await tx.teamAssignment.findFirst({where:{id:assignmentId},select:{moduleId:true,membershipId:true}});
  if(!row)throw new Error("This assignment was already removed.");
  // Reading, video and quiz history belongs to the person and stays.
  await tx.teamAssignment.deleteMany({where:{id:assignmentId}});
  await tx.teamActionLog.create({data:{restaurantId,actorId:v.clerkUserId,action:"UNASSIGN_MODULE",targetType:"TeamModule",targetId:row.moduleId,detail:{membershipId:row.membershipId}}});
 });
}
export async function signOffTraining(restaurantId:string,memberId:string,lessonId:string,version:number){
 const v=await requireTeamAccess(restaurantId,"MANAGER");const by={id:await authorMembership(v)};
 const managers=await teamBusinessManagers(restaurantId);
 if(!by)throw new Error("Claim your staff membership to record a sign-off.");
 await trainingTransaction(restaurantId,async tx=>{
  const member=await tx.teamMembership.findFirst({where:{id:memberId,status:"ACTIVE"}});
  const lesson=await tx.teamLesson.findFirst({where:{id:lessonId,version,status:"PUBLISHED"}});
  if(!member||!lesson||!(member.role==="MANAGER"||!!member.clerkUserId&&managers.has(member.clerkUserId))&&(lesson.managersOnly||lesson.audience.length&&!lesson.audience.some(d=>member.departments.includes(d))))throw new Error("Staff or lesson not found.");
  const progress=await tx.teamLessonProgress.findFirst({where:{membershipId:memberId,lessonId,lessonVersion:lesson.version}});
  if(!progress)throw new Error("Staff must start the current lesson before sign-off.");
  if(!await tx.teamModuleItem.findFirst({where:{lessonId,requiresDemo:true,module:{archived:false,status:"PUBLISHED",assignments:{some:{membershipId:memberId}}}}}))throw new Error("No assigned skill requires this sign-off.");
  await tx.teamLessonProgress.update({where:{id:progress.id},data:{demonstratedAt:new Date(),demonstratedById:by.id}});
  await tx.teamActionLog.create({data:{restaurantId,actorId:by.id,action:"SKILL_SIGNOFF",targetType:"TeamLesson",targetId:lessonId,detail:{membershipId:memberId,version:lesson.version}}});
 });
}

