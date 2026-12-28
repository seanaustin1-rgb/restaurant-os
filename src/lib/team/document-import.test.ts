import {describe,it,expect} from "vitest";
import {documentKind,extractLessonDocument,MAX_IMPORT_BYTES,checkedText} from "./document-import";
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
 it("extracts Word text without generating HTML or changing the wording",async()=>{
  const JSZip=require("jszip");const z=new JSZip();
  z.file("[Content_Types].xml",'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  z.file("word/document.xml",'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Serve from the left.</w:t></w:r></w:p></w:body></w:document>');
  const bytes=await z.generateAsync({type:"nodebuffer",compression:"DEFLATE"});
  expect(await extractLessonDocument("service.docx",bytes)).toBe("Serve from the left.");
 },20000);
 it("handles a scanned PDF with no readable text",async()=>{
  const blank="%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]/Resources<<>>>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF";
  await expect(extractLessonDocument("scan.pdf",Buffer.from(blank))).rejects.toThrow(/No readable text/);
 },20000);
});

