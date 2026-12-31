import {describe,it,expect} from "vitest";
import {gradeQuiz,validateQuestions,lessonComplete} from "./training-content";
import {parseQuizText} from "./quiz-import";
import {localDueDate,validateModuleItems} from "./training-modules";
describe("training rules",()=>{
 const q=[{prompt:"Name the grain",options:["Corn","Rice"],answerIndex:0,explanation:"The lesson names corn."}];
 it("grades answers on the server and permits a failed retake",()=>{
  expect(gradeQuiz(q,[1])).toMatchObject({score:0,passed:false});
  expect(gradeQuiz(q,[0])).toMatchObject({score:100,passed:true});
  expect(()=>gradeQuiz(q,{score:100})).toThrow();
  expect(()=>gradeQuiz(q,[9])).toThrow();
 });
 it("flags unmarked answers and retains supplied explanations",()=>{
  const parsed=parseQuizText("1. Name the grain\nA. Corn\nB. Rice\nExplanation: Read the recipe.");
  expect(parsed[0].answerIndex).toBeNull();
  expect(parsed[0].explanation).toBe("Read the recipe.");
  expect(()=>gradeQuiz(parsed,[0])).toThrow();
  expect(parseQuizText("Name the grain\nA. Corn\nB. Rice\nAnswer: A")[0].answerIndex).toBe(0);
  expect(()=>validateQuestions([{...q[0],answerIndex:3}])).toThrow();
  expect(()=>parseQuizText("Question\nOnly one answer")).toThrow();
 });
 it("requires all current lesson parts and an observed skill",()=>{
  const lesson={version:2,body:"Read",mediaAssetId:"video",quizQuestions:q};
  const p={lessonVersion:2,readAt:new Date(),watchedAt:new Date(),demonstratedAt:null};
  expect(lessonComplete(lesson,p,true)).toBe(true);
  expect(lessonComplete(lesson,{...p,lessonVersion:1},true)).toBe(false);
  expect(lessonComplete(lesson,p,false)).toBe(false);
  expect(lessonComplete(lesson,{...p,readAt:null},true)).toBe(false);
  expect(lessonComplete(lesson,p,true,true)).toBe(false);
  expect(lessonComplete(lesson,{...p,demonstratedAt:new Date()},true,true)).toBe(true);
 });
 it("supports module reuse while rejecting duplicate items in a module",()=>{
  const items=[{lessonId:"lesson",requiresDemo:false}];
  expect(validateModuleItems(items)).toEqual(items);
  expect(validateModuleItems(items)).toEqual(items);
  expect(()=>validateModuleItems([...items,...items])).toThrow();
 });
 it("interprets due dates in the venue timezone including DST",()=>{
  expect(localDueDate("2026-12-28","America/New_York")?.toISOString()).toBe("2026-12-29T04:59:59.000Z");
  expect(localDueDate("2026-07-28","America/New_York")?.toISOString()).toBe("2026-07-29T03:59:59.000Z");
  expect(()=>localDueDate("2026-02-30","America/New_York")).toThrow();
  expect(localDueDate("","UTC")).toBeNull();
 });
});

