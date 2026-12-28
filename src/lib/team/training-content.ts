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
export function lessonComplete(lesson:{version:number;body:string|null;mediaAssetId:string|null;quizQuestions:unknown[]},progress:{lessonVersion:number;watchedAt:Date|null;readAt:Date|null;demonstratedAt:Date|null}|null,quizPassed:boolean,requiresDemo=false){
 return !!progress&&progress.lessonVersion===lesson.version&&(!lesson.body||!!progress.readAt)&&(!lesson.mediaAssetId||!!progress.watchedAt)&&(!lesson.quizQuestions.length||quizPassed)&&(!requiresDemo||!!progress.demonstratedAt);
}

