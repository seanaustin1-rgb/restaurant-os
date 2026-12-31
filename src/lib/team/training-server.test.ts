import {beforeEach,describe,it,expect,vi} from "vitest";
import {TeamAccessDenied} from "./access";
const h=vi.hoisted(()=>({access:vi.fn(),db:vi.fn(),lesson:vi.fn(),attempts:vi.fn(),attemptCreate:vi.fn(),progress:vi.fn(),upsert:vi.fn(),update:vi.fn(),log:vi.fn(),module:vi.fn(),member:vi.fn(),items:vi.fn(),create:vi.fn(),quizDelete:vi.fn(),quizCreate:vi.fn()}));
vi.mock("./access",async()=>({...await vi.importActual<typeof import("./access")>("./access"),requireTeamAccess:h.access}));
vi.mock("./db",()=>({teamDb:h.db}));
vi.mock("./tracking",()=>({teamTrackingMembership:async()=>({id:"member"})}));
vi.mock("./lessons",()=>({authorMembership:async()=>"member",publicationDates:()=>({publishedAt:new Date(),feedExpiresAt:null})}));
import {changeLessonStatus,recordWrittenRead,submitTrainingQuiz,saveWrittenLesson,moduleVisibility} from "./training";
let db:Record<string,unknown>;
beforeEach(()=>{
 vi.resetAllMocks();
 h.access.mockImplementation(async(id:string,role?:string)=>{if(id!=="a")throw new TeamAccessDenied();return {restaurantId:"a",role:role??"MEMBER",membershipId:"member",clerkUserId:"user",departments:["FOH"]};});
 h.attempts.mockResolvedValue(0);h.progress.mockResolvedValue(null);h.update.mockResolvedValue({count:1});h.items.mockResolvedValue([]);h.create.mockResolvedValue({id:"new",version:1});
 db={teamAssignment:{updateMany:vi.fn()},teamLesson:{findFirst:h.lesson,update:h.update,create:h.create},teamQuizAttempt:{count:h.attempts,create:h.attemptCreate},teamLessonProgress:{findFirst:h.progress,upsert:h.upsert},teamActionLog:{create:h.log},teamModuleItem:{findMany:h.items},teamQuizQuestion:{deleteMany:h.quizDelete,createMany:h.quizCreate}};
 db.$transaction=async(work:(tx:unknown)=>unknown)=>work(db);h.db.mockReturnValue(db);
});
describe("training service authorization and publication",()=>{
 it("denies another restaurant before reading or writing",async()=>{
  for(const work of [()=>changeLessonStatus("b","lesson","publish"),()=>recordWrittenRead("b","lesson",1),()=>submitTrainingQuiz("b","lesson",1,[0],["q"])]){
   await expect(work()).rejects.toBeInstanceOf(TeamAccessDenied);
  }
  expect(h.db).not.toHaveBeenCalled();
 });
 it("publishes written lessons without requiring a video",async()=>{
  h.lesson.mockResolvedValue({type:"PRODUCT",body:"Read this.",status:"DRAFT",mediaAssetId:null,quizQuestions:[]});
  await changeLessonStatus("a","lesson","publish");
  expect(h.access).toHaveBeenCalledWith("a","MANAGER");
  expect(h.update.mock.calls[0][0].data.status).toBe("PUBLISHED");
 });
 it.each(["PROCESSING","FAILED"])("blocks attached %s video despite a written body",async status=>{
  h.lesson.mockResolvedValue({body:"Read",mediaAssetId:"asset",mediaAsset:{status},quizQuestions:[],status:"DRAFT"});
  await expect(changeLessonStatus("a","lesson","publish")).rejects.toThrow(/ready video/);
  expect(h.update).not.toHaveBeenCalled();
 });
 it("blocks missing quiz answers",async()=>{
  h.lesson.mockResolvedValue({body:null,mediaAssetId:null,quizQuestions:[{answerIndex:null}],status:"DRAFT"});
  await expect(changeLessonStatus("a","lesson","publish")).rejects.toThrow(/question 1/);
 });
 it("grades a failed retake then a pass and stores both attempts",async()=>{
  h.lesson.mockResolvedValue({passMark:80,quizQuestions:[{id:"q",prompt:"Question",options:["A","B"],answerIndex:0}]});
  expect((await submitTrainingQuiz("a","lesson",1,[1],["q"])).passed).toBe(false);
  expect((await submitTrainingQuiz("a","lesson",1,[0],["q"])).passed).toBe(true);
  expect(h.attemptCreate).toHaveBeenCalledTimes(2);
  expect(h.attemptCreate.mock.calls[1][0].data).toMatchObject({score:100,passed:true,lessonVersion:1});
 });
 it("limits rapid retakes without accepting a forged score",async()=>{
  h.lesson.mockResolvedValue({passMark:80,quizQuestions:[{id:"q",prompt:"Question",options:["A","B"],answerIndex:0}]});
  await expect(submitTrainingQuiz("a","lesson",1,{score:100},["q"])).rejects.toThrow(/Answer/);
  h.attempts.mockResolvedValue(10);
  await expect(submitTrainingQuiz("a","lesson",1,[0],["q"])).rejects.toThrow(/minute/);
  expect(h.attemptCreate).not.toHaveBeenCalled();
 });
 it("keeps private modules out of staff reads even in management department",()=>{
  expect(moduleVisibility({restaurantId:"a",role:"MEMBER",clerkUserId:"u",membershipId:"m",departments:["MGMT"]})).toMatchObject({managersOnly:false,status:"PUBLISHED",archived:false});
 });
 it("resets prior-version reading progress",async()=>{
  h.lesson.mockResolvedValue({body:"Read"});h.progress.mockResolvedValue({lessonVersion:1});
  await recordWrittenRead("a","lesson",2);
  expect(h.upsert.mock.calls[0][0].update).toMatchObject({lessonVersion:2,watchedAt:null,demonstratedAt:null,readAt:expect.any(Date)});
 });
 const input={id:"lesson",updatedAt:"2026-12-28T00:00:00.000Z",title:"Service",category:"Service",takeaway:"Read",body:"Read",audience:[],managersOnly:false,moduleOnly:false,material:false};
 const live={...input,version:2,status:"PUBLISHED",passMark:80,mediaAssetId:null,quizQuestions:[] as unknown[],updatedAt:new Date(input.updatedAt)};
 it("keeps a live lesson live, and clears progress only when asked",async()=>{
  h.lesson.mockResolvedValue(live);h.update.mockResolvedValue({id:"lesson"});
  const cleared=(db.teamAssignment as {updateMany:ReturnType<typeof vi.fn>}).updateMany;
  await saveWrittenLesson("a",{...input,body:"Read this."});
  expect(h.update.mock.calls[0][0].data).toMatchObject({version:2,status:"PUBLISHED",body:"Read this."});
  expect(h.update.mock.calls[0][0].data).not.toHaveProperty("publishedAt");expect(cleared).not.toHaveBeenCalled();
  await saveWrittenLesson("a",{...input,body:"New lesson",material:true});
  expect(h.update.mock.calls[1][0].data).toMatchObject({version:3,status:"PUBLISHED"});expect(cleared).toHaveBeenCalledTimes(1);
 });
 it("will not save a live lesson into a state staff cannot finish",async()=>{
  h.lesson.mockResolvedValue(live);
  await expect(saveWrittenLesson("a",{...input,body:""})).rejects.toThrow(/live.*Add lesson text/);
  await expect(saveWrittenLesson("a",{...input,questions:[{prompt:"Q",options:["A","B"],answerIndex:null}]})).rejects.toThrow(/live.*question 1/);
  expect(h.update).not.toHaveBeenCalled();expect(h.quizDelete).not.toHaveBeenCalled();
 });
 it("blocks an audience change that would hide the lesson inside its module",async()=>{
  h.lesson.mockResolvedValue(live);h.items.mockResolvedValue([{module:{title:"Wine",managersOnly:false,audience:[]}}]);
  await expect(saveWrittenLesson("a",{...input,audience:["BOH"]})).rejects.toThrow(/"Wine"/);
  await expect(saveWrittenLesson("a",{...input,managersOnly:true})).rejects.toThrow(/"Wine"/);
  expect(h.update).not.toHaveBeenCalled();
 });
 it("sends a contributor's edit of a queued lesson back to draft",async()=>{
  h.lesson.mockResolvedValue({...live,status:"REVIEW"});h.update.mockResolvedValue({id:"lesson"});
  h.access.mockResolvedValue({restaurantId:"a",role:"CONTRIBUTOR",membershipId:"member",clerkUserId:"user",departments:[]});
  await saveWrittenLesson("a",input);expect(h.update.mock.calls[0][0].data.status).toBe("DRAFT");
 });
 it("treats a repeated save after a lost connection as done",async()=>{
  h.lesson.mockResolvedValue({...live,id:"lesson",body:"Fixed",updatedAt:new Date("2026-12-29")});
  expect(await saveWrittenLesson("a",{...input,body:"Fixed"})).toBe("lesson");
  h.lesson.mockResolvedValue({...live,id:"first",status:"DRAFT"});
  const {id:_id,updatedAt:_at,...fresh}=input;expect(await saveWrittenLesson("a",fresh)).toBe("first");
  expect(h.update).not.toHaveBeenCalled();expect(h.create).not.toHaveBeenCalled();
 });
 it("does not repost a lesson that is already live",async()=>{
  h.lesson.mockResolvedValue({...live,type:"PRODUCT"});
  await expect(changeLessonStatus("a","lesson","publish")).rejects.toThrow(/already live/);expect(h.update).not.toHaveBeenCalled();
 });
 it("refuses to grade answers against questions the person did not see",async()=>{
  h.lesson.mockResolvedValue({passMark:80,quizQuestions:[{id:"new",prompt:"Question",options:["A","B"],answerIndex:0}]});
  await expect(submitTrainingQuiz("a","lesson",1,[0],["old"])).rejects.toThrow(/just updated/);expect(h.attemptCreate).not.toHaveBeenCalled();
 });
 it("rejects stale edits",async()=>{
  h.lesson.mockResolvedValue({...live,body:"Someone else wrote this",updatedAt:new Date("2026-12-29")});
  await expect(saveWrittenLesson("a",input)).rejects.toThrow(/reload the page/);
 });
});

