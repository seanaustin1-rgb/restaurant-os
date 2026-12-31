export type QuizQuestionInput={prompt:string;options:string[];answerIndex:number|null;explanation?:string};
export function validateQuestions(value: unknown): QuizQuestionInput[] {
 if(!Array.isArray(value)||value.length>30)throw new Error("Use up to 30 questions.");
 return value.map((q:QuizQuestionInput)=>{
  if(!q||typeof q.prompt!=="string"||!q.prompt.trim()||q.prompt.length>2000||!Array.isArray(q.options)||q.options.length<2||q.options.length>6||q.options.some(o=>typeof o!=="string"||!o.trim()||o.length>1000)||!(q.answerIndex===null||Number.isInteger(q.answerIndex)&&q.answerIndex>=0&&q.answerIndex<q.options.length)||q.explanation!==undefined&&(typeof q.explanation!=="string"||q.explanation.length>3000))throw new Error("Check question, options and marked answer.");
  return {prompt:q.prompt.trim(),options:q.options.map(o=>o.trim()),answerIndex:q.answerIndex,explanation:q.explanation?.trim()};
 });
}
export function gradeQuiz(questions:QuizQuestionInput[],answers:unknown,passMark=80){
 if(!questions.length||questions.some(q=>q.answerIndex===null)||!Array.isArray(answers)||answers.length!==questions.length||answers.some((a,i)=>!Number.isInteger(a)||a<0||a>=questions[i].options.length))throw new Error("Answer every question.");
 const results=questions.map((q,i)=>({correct:q.answerIndex===answers[i],explanation:q.explanation??""}));
 const score=Math.floor(results.filter(q=>q.correct).length*100/questions.length);
 return {score,passed:score>=passMark,results};
}
/** Why a lesson cannot be live, in words a manager can act on. Null when it can. */
export function publishProblem(lesson:{body:string|null;mediaAssetId:string|null;mediaAsset?:{status:string}|null;quizQuestions:{answerIndex:number|null}[]}):string|null{
 if(lesson.mediaAssetId&&lesson.mediaAsset?.status!=="READY")return "The attached video is not ready yet. A lesson needs a ready video before it can go live.";
 const unmarked=lesson.quizQuestions.flatMap((q,i)=>q.answerIndex===null?[i+1]:[]);
 if(unmarked.length)return "Mark the correct answer on quiz question "+unmarked.join(", ")+" first.";
 if(!lesson.mediaAssetId&&!lesson.body?.trim()&&!lesson.quizQuestions.length)return "Add lesson text, a video or a quiz first.";
 return null;
}
type Audience={managersOnly:boolean;audience:string[]};
/** Everyone who can open the module must be able to open the lesson. */
export function lessonFitsModule(lesson:Audience,mod:Audience):boolean{
 if(mod.managersOnly)return true;
 return !lesson.managersOnly&&(!lesson.audience.length||mod.audience.length>0&&mod.audience.every(d=>lesson.audience.includes(d)));
}
export function lessonComplete(lesson:{version:number;body:string|null;mediaAssetId:string|null;quizQuestions:unknown[]},progress:{lessonVersion:number;watchedAt:Date|null;readAt:Date|null;demonstratedAt:Date|null}|null,quizPassed:boolean,requiresDemo=false){
 return !!progress&&progress.lessonVersion===lesson.version&&(!lesson.body||!!progress.readAt)&&(!lesson.mediaAssetId||!!progress.watchedAt)&&(!lesson.quizQuestions.length||quizPassed)&&(!requiresDemo||!!progress.demonstratedAt);
}

