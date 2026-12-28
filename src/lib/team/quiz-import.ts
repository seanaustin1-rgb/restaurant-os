import { validateQuestions, type QuizQuestionInput } from "./training-content";
// Accept numbered questions, A-F options and Answer: B. No facts are generated.
export function parseQuizText(text:string):QuizQuestionInput[]{
 const blocks=text.replaceAll("\r","").trim().split(/\n\s*\n|\n(?=\d+[.)]\s)/).filter(Boolean);
 return validateQuestions(blocks.map(block=>{
  const lines=block.split("\n"),prompt=lines.shift()!.replace(/^\d+[.)]\s*/,"");
  const options:string[]=[],keys:string[]=[];let answer:string|undefined,explanation:string|undefined;
  for(const line of lines){
   const opt=line.match(/^\s*([A-F])[.)]\s+(.+)$/i);
   if(opt){keys.push(opt[1].toUpperCase());options.push(opt[2]);}
   else if(/^\s*Answer:\s*[A-F]\s*$/i.test(line))answer=line.split(":")[1].trim().toUpperCase();
   else if(/^\s*Explanation:/i.test(line))explanation=line.replace(/^\s*Explanation:\s*/i,"");
   else if(line.trim())throw new Error("Use numbered questions, A–F options, Answer: B and optional Explanation: text.");
  }
  return {prompt,options,answerIndex:answer&&keys.includes(answer)?keys.indexOf(answer):null,explanation};
 }));
}

