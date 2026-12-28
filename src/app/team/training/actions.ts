"use server";
import { revalidatePath } from "next/cache";
import { Prisma, TeamDept } from "@prisma/client";
import { requireTeamAccess } from "@/lib/team/access";
import {refreshTrainingCompletion} from "@/lib/team/training-completion";
import { teamDb } from "@/lib/team/db";
import { extractLessonDocument, MAX_IMPORT_BYTES } from "@/lib/team/document-import";
import { saveWrittenLesson, changeLessonStatus, recordWrittenRead, submitTrainingQuiz } from "@/lib/team/training";
import { saveTrainingModule, starterModules, archiveTrainingModule, assignTraining, signOffTraining } from "@/lib/team/training-modules";
function safeError(e:unknown){return e instanceof Prisma.PrismaClientKnownRequestError||e instanceof Prisma.PrismaClientInitializationError?"Could not save. Try again or contact your manager.":e instanceof Error?e.message:"Could not save. Try again."; }
const field=(f:FormData,k:string)=>String(f.get(k)??"");
export async function trainingAction(form:FormData):Promise<{error?:string;id?:string;text?:string}>{
 try{
 const restaurantId=field(form,"restaurantId"),op=field(form,"op");let id:string|undefined;
 await requireTeamAccess(restaurantId);
 if(op==="extract"){
  await requireTeamAccess(restaurantId,"CONTRIBUTOR");
  const file=form.get("file");
  if(!(file instanceof File)||file.size>MAX_IMPORT_BYTES)throw new Error("Choose a document up to 10 MB.");
  return {text:await extractLessonDocument(file.name,Buffer.from(await file.arrayBuffer()))};
 }
 if(op==="save-quiz"){
 const v=await requireTeamAccess(restaurantId,"CONTRIBUTOR");
 const old=await teamDb(restaurantId).teamLesson.findFirst({where:{id:field(form,"id"),...(v.role==="MANAGER"?{}:{authorId:v.membershipId??"",status:{in:["DRAFT","REVIEW"]}})}});
 if(!old)throw new Error("Lesson not found.");
 id=await saveWrittenLesson(restaurantId,{...old,body:old.body??"",updatedAt:field(form,"updatedAt"),material:true,questions:JSON.parse(field(form,"questions")),passMark:Number(field(form,"passMark"))});
 }
 else if(op==="save-lesson")id=await saveWrittenLesson(restaurantId,{
  id:field(form,"id")||undefined,updatedAt:field(form,"updatedAt")||undefined,title:field(form,"title"),takeaway:field(form,"takeaway"),category:field(form,"category"),body:field(form,"body"),
  audience:form.getAll("audience").map(String) as TeamDept[],managersOnly:form.has("managersOnly"),moduleOnly:form.has("moduleOnly"),material:form.has("material"),
  ...(form.has("questions")?{questions:JSON.parse(field(form,"questions")||"[]")}:{}),passMark:Number(field(form,"passMark")||80)
 });
 else if(["publish","archive","restore"].includes(op))await changeLessonStatus(restaurantId,field(form,"id"),op as "publish"|"archive"|"restore");
 else if(op==="save-module")id=await saveTrainingModule(restaurantId,{id:field(form,"id")||undefined,title:field(form,"title"),description:field(form,"description"),audience:form.getAll("audience").map(String) as TeamDept[],managersOnly:form.has("managersOnly"),items:JSON.parse(field(form,"items")||"[]"),position:Number(field(form,"position")),publish:form.has("publish")});
 else if(op==="starters")await starterModules(restaurantId);
 else if(op==="archive-module"||op==="restore-module")await archiveTrainingModule(restaurantId,field(form,"id"),op==="archive-module");
 else if(op==="assign")await assignTraining(restaurantId,field(form,"id"),form.getAll("members").map(String),field(form,"department") as TeamDept|"",field(form,"dueDate"));
 else if(op==="signoff")await signOffTraining(restaurantId,field(form,"memberId"),field(form,"id"),Number(field(form,"version")));
 else if(op!=="save-lesson"&&op!=="save-quiz")throw new Error("Unknown action.");
 if(op==="signoff")await refreshTrainingCompletion(restaurantId,field(form,"memberId"));
 revalidatePath("/team","layout");return {id};
 }catch(e){return {error:e instanceof Error?e.message:"Could not save. Try again."};}
}
export async function markWrittenRead(restaurantId:string,id:string,version:number){
 try{await recordWrittenRead(restaurantId,id,version);await refreshTrainingCompletion(restaurantId);revalidatePath("/team","layout");return {};}catch(e){return {error:safeError(e)};}
}
export async function takeQuiz(restaurantId:string,id:string,version:number,answers:number[]){
 try{const result=await submitTrainingQuiz(restaurantId,id,version,answers);await refreshTrainingCompletion(restaurantId);revalidatePath("/team","layout");return {result};}catch(e){return {error:safeError(e)};}
}
export async function importQuizText(restaurantId:string,text:string){
 await requireTeamAccess(restaurantId,"CONTRIBUTOR");
 if(!text.trim()||text.length>100000)throw new Error("Paste up to 100,000 characters.");
 // Deterministic supported format retains text verbatim. Missing answers remain explicitly unresolved.
 const {parseQuizText}=await import("@/lib/team/quiz-import");return parseQuizText(text);
}

