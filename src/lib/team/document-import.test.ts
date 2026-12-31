import {describe,it,expect} from "vitest";
import {parseQuizText} from "./quiz-import";
import {documentKind,extractLessonDocument,MAX_IMPORT_BYTES,checkedText} from "./document-import";
const pdf=(lines:[number,number,number,string][])=>{
 const stream=lines.map(([x,y,size,t])=>`BT /F1 ${size} Tf ${x} ${y} Td (${t}) Tj ET`).join("\n");
 return Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length ${stream.length}>>stream\n${stream}\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF`);
};
async function docx(...paragraphs:string[]){
 const JSZip=require("jszip");const z=new JSZip();
 z.file("[Content_Types].xml",'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
 z.file("word/document.xml",'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+paragraphs.map(p=>`<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join("")+'</w:body></w:document>');
 return z.generateAsync({type:"nodebuffer",compression:"DEFLATE"}) as Promise<Buffer>;
}
describe("document import",()=>{
 it("rejects oversize, wrong content and unsupported formats",()=>{
  expect(()=>documentKind("lesson.txt",Buffer.alloc(MAX_IMPORT_BYTES+1))).toThrow(/10 MB/);
  expect(()=>documentKind("lesson.pdf",Buffer.from("wrong"))).toThrow(/genuine/);
  expect(()=>documentKind("lesson.docx",Buffer.from("not word"))).toThrow();
  expect(()=>documentKind("lesson.txt",Buffer.from([0,1,2,3]))).toThrow();
  expect(()=>documentKind("lesson.txt",Buffer.from("%PDF-1.4"))).toThrow();
 });
 it("extracts verbatim text and keeps imported content inert",async()=>{
  const text="# Service\n<script>alert('x')</script>\nServe from the left.";
  expect(await extractLessonDocument("lesson.txt",Buffer.from(text))).toBe(text);
  expect(()=>checkedText("  ")).toThrow(/scanned PDF/);
  expect(()=>checkedText("x".repeat(100001))).toThrow(/100,000/);
 });
 it("reads text files the way Windows programs save them",async()=>{
  expect(await extractLessonDocument("a.txt",Buffer.from([0x47,0x75,0x65,0x73,0x74,0x92,0x73]))).toBe("Guest\u2019s");
  expect(await extractLessonDocument("a.txt",Buffer.from("\ufeffGuest\u2019s","utf16le"))).toBe("Guest\u2019s");
 });
 it("extracts Word text without generating HTML or changing the wording",async()=>{
  const bytes=await docx("Serve from the left.");
  expect(await extractLessonDocument("service.docx",bytes)).toBe("Serve from the left.");
 },20000);
 it("handles a scanned PDF with no readable text",async()=>{
  const blank="%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]/Resources<<>>>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF";
  await expect(extractLessonDocument("scan.pdf",Buffer.from(blank))).rejects.toThrow(/No readable text/);
 },20000);
 it("keeps PDF paragraphs, headings and bullets while rejoining wrapped lines",async()=>{
  const text=await extractLessonDocument("wine.pdf",pdf([[72,720,18,"Opening wine"],
   [72,690,11,"Present the label to the host and wait for a nod before you cut the foil all the way"],[72,676,11,"around the lip of the bottle."],
   [72,650,11,"Pour a one ounce taste for the host."],[72,630,11,"\\225 Wipe the lip"],[72,616,11,"\\225 Pour ladies first"]]));
  expect(text).toBe("Opening wine\n\nPresent the label to the host and wait for a nod before you cut the foil all the way around the lip of the bottle.\n\nPour a one ounce taste for the host.\n\n- Wipe the lip\n- Pour ladies first");
 },20000);
 it("imports the same quiz from Word and PDF, including Word's automatic lists",async()=>{
  const lines=["1. Which grain leads bourbon?","A. Corn","B. Rye","Answer: A","Explanation: At least 51% corn.","2. Bourbon is made in the USA.","A. True","B. False","Answer: A"];
  const want=[{prompt:"Which grain leads bourbon?",options:["Corn","Rye"],answerIndex:0,explanation:"At least 51% corn."},{prompt:"Bourbon is made in the USA.",options:["True","False"],answerIndex:0,explanation:undefined}];
  expect(parseQuizText(await extractLessonDocument("quiz.docx",await docx(...lines)))).toEqual(want);
  expect(parseQuizText(await extractLessonDocument("quiz.pdf",pdf(lines.map((t,i)=>[72,720-i*14,11,t]))))).toEqual(want);
  const unlabeled=lines.map(l=>l.replace(/^(\d+|[A-F])\. /,""));
  expect(parseQuizText(await extractLessonDocument("quiz.docx",await docx(...unlabeled)))).toEqual(want.map(q=>({...q,answerIndex:null})));
 },20000);
 it("still finds the Word and PDF readers after Next's bundler rewrites the file",async()=>{
  const {mkdtempSync,rmSync}=await import("node:fs"),{join}=await import("node:path");
  const dir=mkdtempSync(join(process.cwd(),"node_modules/.import-bundle-"));
  try{
   const bundler=require("next/dist/compiled/webpack/webpack");bundler.init();
   const {buildSync}=await import("esbuild");
   buildSync({entryPoints:[join(process.cwd(),"src/lib/team/document-import.ts"),join(process.cwd(),"src/lib/team/pdf-text.ts")],outdir:dir,format:"esm"});
   await new Promise<void>((resolve,reject)=>bundler.webpack({mode:"production",optimization:{minimize:false},target:"node",context:dir,entry:join(dir,"document-import.js"),externals:{mammoth:"commonjs mammoth",unpdf:"commonjs unpdf"},
    output:{path:dir,filename:"built.cjs",library:{type:"commonjs2"}}},(error:Error|null,stats:{hasErrors():boolean;toString():string})=>error||stats.hasErrors()?reject(error??new Error(stats.toString())):resolve()));
   const built=require(join(dir,"built.cjs")) as typeof import("./document-import");
   expect(await built.extractLessonDocument("service.docx",await docx("Serve from the left."))).toBe("Serve from the left.");
   expect(await built.extractLessonDocument("service.pdf",pdf([[72,720,11,"Serve from the left."]]))).toBe("Serve from the left.");
  }finally{rmSync(dir,{recursive:true,force:true});}
 },40000);
});
