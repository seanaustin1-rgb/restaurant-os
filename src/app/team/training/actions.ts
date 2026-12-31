"use server";
import { revalidatePath } from "next/cache";
import { TeamDept } from "@prisma/client";
import { requireTeamAccess } from "@/lib/team/access";
import {refreshTrainingCompletion} from "@/lib/team/training-completion";
import { teamDb } from "@/lib/team/db";
import { extractLessonDocument, MAX_IMPORT_BYTES } from "@/lib/team/document-import";
import { saveWrittenLesson, changeLessonStatus, recordWrittenRead, submitTrainingQuiz } from "@/lib/team/training";
import { saveTrainingModule, starterModules, archiveTrainingModule, assignTraining, unassignTraining, signOffTraining } from "@/lib/team/training-modules";
import { parseQuizText } from "@/lib/team/quiz-import";
import type { QuizQuestionInput } from "@/lib/team/training-content";
import { trainingErrorMessage } from "@/lib/team/training-errors";
/** The work is already saved, and progress screens compute from it. Don't report a failed summary as a failed save. */
async function refreshCompletion(restaurantId:string,membershipId?:string){
 try{await refreshTrainingCompletion(restaurantId,membershipId);}catch(error){console.error("Training completion refresh failed",error);}
}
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
 id=await saveWrittenLesson(restaurantId,{...old,body:old.body??"",updatedAt:field(form,"updatedAt"),material:form.has("material"),questions:JSON.parse(field(form,"questions")),passMark:Number(field(form,"passMark"))});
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
 else if(op==="unassign")await unassignTraining(restaurantId,field(form,"id"));
 else if(op==="signoff")await signOffTraining(restaurantId,field(form,"memberId"),field(form,"id"),Number(field(form,"version")));
 else if(op!=="save-lesson"&&op!=="save-quiz")throw new Error("Unknown action.");
 if(op==="signoff")await refreshCompletion(restaurantId,field(form,"memberId"));
 revalidatePath("/team","layout");return {id};
 }catch(e){return {error:trainingErrorMessage(e)};}
}
export async function markWrittenRead(restaurantId:string,id:string,version:number){
 try{await recordWrittenRead(restaurantId,id,version);await refreshCompletion(restaurantId);revalidatePath("/team","layout");return {};}catch(e){return {error:trainingErrorMessage(e)};}
}
export async function takeQuiz(restaurantId:string,id:string,version:number,answers:number[],questionIds:string[]){
 try{const result=await submitTrainingQuiz(restaurantId,id,version,answers,questionIds);await refreshCompletion(restaurantId);revalidatePath("/team","layout");return {result};}catch(e){return {error:trainingErrorMessage(e)};}
}
export async function importQuizText(restaurantId:string,text:string):Promise<{questions?:QuizQuestionInput[];error?:string}>{
 // Return errors: production hides the message of anything a server action throws.
 try{
  await requireTeamAccess(restaurantId,"CONTRIBUTOR");
  if(typeof text!=="string"||!text.trim()||text.length>100000)throw new Error("Paste up to 100,000 characters.");
  // Text is kept as written. Missing answers stay unresolved for a person to mark.
  return {questions:parseQuizText(text)};
 }catch(e){return {error:trainingErrorMessage(e)};}
}
