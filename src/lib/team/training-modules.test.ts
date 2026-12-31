import {beforeEach,describe,it,expect,vi} from "vitest";
const h=vi.hoisted(()=>({access:vi.fn(),transaction:vi.fn(),db:vi.fn(),lessonFind:vi.fn(),moduleFind:vi.fn(),moduleCreate:vi.fn(),moduleUpdate:vi.fn(),remove:vi.fn(),insert:vi.fn(),log:vi.fn(),memberFind:vi.fn(),progress:vi.fn(),assignment:vi.fn(),itemFind:vi.fn(),overview:vi.fn(),passed:vi.fn()}));
vi.mock("./access",async()=>({...await vi.importActual<typeof import("./access")>("./access"),requireTeamAccess:h.access,teamBusinessManagers:async()=>new Set()}));
vi.mock("./training",()=>({trainingTransaction:h.transaction,moduleVisibility:()=>({archived:false,status:"PUBLISHED"})}));
vi.mock("@/lib/prisma",()=>({prisma:{restaurant:{findUniqueOrThrow:async()=>({timezone:"America/New_York"})}}}));
vi.mock("./db",()=>({teamDb:h.db}));
vi.mock("./lessons",()=>({authorMembership:async()=>"manager"}));
vi.mock("./tracking",()=>({teamTrackingMembership:async()=>({id:"member"})}));
import {saveTrainingModule,trainingOverview,signOffTraining,assignTraining,unassignTraining} from "./training-modules";
import {TeamAccessDenied} from "./access";
beforeEach(()=>{
 vi.resetAllMocks();h.access.mockResolvedValue({role:"MANAGER",restaurantId:"a",clerkUserId:"u",membershipId:"member",departments:[]});
 const db={teamLesson:{findMany:h.lessonFind,findFirst:h.lessonFind},teamModule:{findFirst:h.moduleFind,findMany:h.overview,create:h.moduleCreate,update:h.moduleUpdate},teamModuleItem:{deleteMany:h.remove,createMany:h.insert,findFirst:h.itemFind},teamActionLog:{create:h.log},teamMembership:{findFirst:h.memberFind,findMany:h.memberFind},teamLessonProgress:{findMany:h.progress,findFirst:h.progress,update:h.moduleUpdate},teamAssignment:{findMany:h.assignment,findFirst:h.assignment,upsert:h.insert,deleteMany:h.remove},teamQuizAttempt:{findMany:h.passed}};
 h.db.mockReturnValue(db);h.transaction.mockImplementation(async(_,fn)=>fn(db));h.moduleFind.mockResolvedValue({id:"mod"});h.moduleCreate.mockResolvedValue({id:"mod"});h.moduleUpdate.mockResolvedValue({id:"mod"});
 h.progress.mockResolvedValue([]);h.assignment.mockResolvedValue([]);h.passed.mockResolvedValue([]);
 h.lessonFind.mockResolvedValue([{id:"a",status:"PUBLISHED",managersOnly:false,audience:[]},{id:"b",status:"PUBLISHED",managersOnly:false,audience:[]}]);
});
const data={title:"Service",description:"",audience:[],managersOnly:false,position:0,publish:true,items:[{lessonId:"b",requiresDemo:false},{lessonId:"a",requiresDemo:true}]};
describe("training modules",()=>{
 it("reorders atomically and allows a lesson in multiple modules",async()=>{
  await saveTrainingModule("a",{...data,id:"one"});
  await saveTrainingModule("a",{...data,id:"two"});
  expect(h.access).toHaveBeenCalledWith("a","MANAGER");
  expect(h.transaction).toHaveBeenCalledTimes(2);
  expect(h.insert.mock.calls[0][0].data).toMatchObject([{lessonId:"b",position:0},{lessonId:"a",position:1}]);
  expect(h.remove.mock.invocationCallOrder[0]).toBeLessThan(h.insert.mock.invocationCallOrder[0]);
 });
 it("blocks a private lesson inside a staff module and incompatible departments",async()=>{
  h.lessonFind.mockResolvedValue([{id:"a",status:"PUBLISHED",managersOnly:true,audience:[]}]);
  await expect(saveTrainingModule("a",{...data,items:[{lessonId:"a",requiresDemo:false}]})).rejects.toThrow(/audience/);
  h.lessonFind.mockResolvedValue([{id:"a",status:"PUBLISHED",managersOnly:false,audience:["BOH"]}]);
  await expect(saveTrainingModule("a",{...data,items:[{lessonId:"a",requiresDemo:false}]})).rejects.toThrow(/audience/);
 });
 it("does not publish modules containing draft lessons",async()=>{
  h.lessonFind.mockResolvedValue([{id:"a",status:"DRAFT",managersOnly:false,audience:[]}]);
  await expect(saveTrainingModule("a",{...data,items:[{lessonId:"a",requiresDemo:false}]})).rejects.toThrow(/Publish every lesson/);
 });
 it("denies unauthorized writes before entering a transaction",async()=>{
  h.access.mockRejectedValue(new TeamAccessDenied());
  await expect(saveTrainingModule("b",data)).rejects.toBeInstanceOf(TeamAccessDenied);
  expect(h.transaction).not.toHaveBeenCalled();
 });
 it("applies lesson visibility before counting module progress",async()=>{
  h.access.mockResolvedValue({role:"MEMBER",restaurantId:"a",clerkUserId:"u",membershipId:"member",departments:["FOH"]});
  h.overview.mockResolvedValue([{id:"m",title:"Service",description:null,items:[]}]);
  const result=await trainingOverview("a");
  expect(h.overview.mock.calls[0][0].include.items.where.lesson).toMatchObject({status:{not:"ARCHIVED"},managersOnly:false});
  expect(result[0]).toMatchObject({done:0,items:[]});
 });
 it("counts a lesson that is down as unfinished and hides its title",async()=>{
  const lesson=(id:string,status:string)=>({id,lessonId:id,requiresDemo:false,lesson:{id,title:"Secret "+id,status,version:1,body:"Read",mediaAssetId:null,quizQuestions:[]}});
  h.overview.mockResolvedValue([{id:"m",title:"Service",description:null,items:[lesson("a","PUBLISHED"),lesson("b","DRAFT")]}]);
  h.progress.mockResolvedValue(["a","b"].map(lessonId=>({lessonId,lessonVersion:1,readAt:new Date(),watchedAt:null,demonstratedAt:null})));
  const [mod]=await trainingOverview("a");
  expect(mod).toMatchObject({done:1,items:[{done:true,available:true},{done:false,available:false}]});
  expect(JSON.stringify(mod)).not.toContain("Secret b");
 });
 it("assigns invited staff before their first login",async()=>{
  h.moduleFind.mockResolvedValue({managersOnly:false,audience:[],items:[{lesson:{status:"PUBLISHED"}}]});
  h.memberFind.mockResolvedValue([{id:"new",role:"MEMBER",status:"INVITED",clerkUserId:null,departments:["FOH"]}]);
  await assignTraining("a","mod",["new"],"","");
  expect(h.memberFind.mock.calls[0][0].where.status).toEqual({in:["ACTIVE","INVITED"]});
  expect(h.insert.mock.calls[0][0].create).toMatchObject({membershipId:"new",moduleId:"mod"});
 });
 it("keeps an existing due date when a department is assigned again without one",async()=>{
  h.moduleFind.mockResolvedValue({managersOnly:false,audience:[],items:[{lesson:{status:"PUBLISHED"}}]});
  h.memberFind.mockResolvedValue([{id:"m",role:"MEMBER",clerkUserId:null,departments:["FOH"]}]);
  await assignTraining("a","mod",[],"FOH","");await assignTraining("a","mod",[],"FOH","2027-01-15");
  expect(h.insert.mock.calls[0][0].update).not.toHaveProperty("dueAt");expect(h.insert.mock.calls[1][0].update.dueAt).toBeInstanceOf(Date);
 });
 it("ignores extra item fields and reuses an identical module on a repeated save",async()=>{
  await saveTrainingModule("a",{...data,id:"two",items:[{lessonId:"a",requiresDemo:false,moduleId:"one",id:"x"},{lessonId:"b",requiresDemo:false}]});
  expect(h.insert.mock.calls[0][0].data[0]).toEqual({restaurantId:"a",moduleId:"mod",lessonId:"a",requiresDemo:false,position:0});
  h.overview.mockResolvedValue([{id:"first",audience:[],items:data.items}]);
  expect(await saveTrainingModule("a",data)).toBe("first");expect(h.moduleCreate).not.toHaveBeenCalled();
 });
 it("removes one assignment, manager only, and leaves progress alone",async()=>{
  h.assignment.mockResolvedValue({moduleId:"mod",membershipId:"member"});
  await unassignTraining("a","assignment");
  expect(h.access).toHaveBeenCalledWith("a","MANAGER");
  expect(h.remove).toHaveBeenCalledExactlyOnceWith({where:{id:"assignment"}});
  expect(h.log.mock.calls[0][0].data).toMatchObject({action:"UNASSIGN_MODULE",detail:{membershipId:"member"}});
  h.assignment.mockResolvedValue(null);await expect(unassignTraining("a","assignment")).rejects.toThrow(/already removed/);
 });
 it("rejects a skill signoff when the current lesson has not been started",async()=>{
  h.memberFind.mockResolvedValue({role:"MEMBER",departments:["FOH"]});
  h.lessonFind.mockResolvedValue({version:2,managersOnly:false,audience:[]});
  h.progress.mockResolvedValue(null);
  await expect(signOffTraining("a","member","lesson",2)).rejects.toThrow(/start the current/);
 });
});

