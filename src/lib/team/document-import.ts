import { Worker } from "node:worker_threads";
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
export function documentKind(name: string, bytes: Buffer): "txt" | "pdf" | "docx" {
  if (!bytes.length || bytes.length > MAX_IMPORT_BYTES) throw new Error("Choose a file up to 10 MB.");
  const ext = name.toLowerCase().split(".").pop();
  if (ext === "pdf" && bytes.subarray(0,5).toString() === "%PDF-") return "pdf";
  if (ext === "docx" && bytes.length >= 4 && bytes.readUInt16LE(0) === 0x4b50) {
    // Bound decompression using ZIP central directory sizes before invoking Word extraction.
    let total = 0, entries = 0;
    for (let i = 0; i + 46 <= bytes.length; i++) if (bytes.readUInt32LE(i) === 0x02014b50) {
      total += bytes.readUInt32LE(i+24); entries++;
      if (total > 50 * 1024 * 1024 || entries > 2000) throw new Error("Word file is too complex. Export it as text.");
    }
    if (entries && bytes.includes(Buffer.from("word/document.xml"))) return "docx";
  }
  if (ext === "txt") {
    const text = new TextDecoder("utf-8", {fatal:true}).decode(bytes);
    if (!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text) && !/^\s*(%PDF-|PK\x03\x04|<(!doctype|html|script|\?xml))/i.test(text)) return "txt";
  }
  throw new Error("Choose a genuine Word (.docx), PDF or UTF-8 text file.");
}
export async function extractLessonDocument(name: string, bytes: Buffer) {
  const kind = documentKind(name, bytes);
  if (kind === "txt") return checkedText(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  const code = `
    const {parentPort,workerData:w}=require('node:worker_threads');
    (async()=>{
      const bytes=Buffer.from(w.bytes);let text;
      if(w.kind==='docx') {
        let total=0;
        for(let i=0;i+46<=bytes.length;i++)if(bytes.readUInt32LE(i)===0x02014b50){
          const method=bytes.readUInt16LE(i+10),compressed=bytes.readUInt32LE(i+20),size=bytes.readUInt32LE(i+24),offset=bytes.readUInt32LE(i+42);
          if(size>50*1024*1024||offset+30>bytes.length||bytes.readUInt32LE(offset)!==0x04034b50)throw Error('Invalid archive');
          const start=offset+30+bytes.readUInt16LE(offset+26)+bytes.readUInt16LE(offset+28);
          if(start+compressed>bytes.length)throw Error('Invalid archive');
          const data=bytes.subarray(start,start+compressed);
          const expanded=method===8?require('node:zlib').inflateRawSync(data,{maxOutputLength:Math.min(size+1,50*1024*1024)}):method===0?data:null;
          if(!expanded||expanded.length!==size||(total+=expanded.length)>50*1024*1024)throw Error('Invalid archive');
        }
        text=(await require(w.word).extractRawText({buffer:bytes})).value;
      }
      else {
        const {getDocumentProxy,extractText}=require(w.pdf);
        const doc=await getDocumentProxy(new Uint8Array(bytes),{isEvalSupported:false});
        try {if(doc.numPages>100)throw Error('Too many pages');text=(await extractText(doc,{mergePages:true})).text;}
        finally {await doc.destroy();}
      }
      parentPort.postMessage({text});
    })().catch(()=>parentPort.postMessage({error:true}));
  `;
  const text = await new Promise<string>((resolve,reject)=>{
    const worker = new Worker(code,{eval:true,workerData:{kind,bytes,word:require.resolve("mammoth"),pdf:require.resolve("unpdf")},resourceLimits:{maxOldGenerationSizeMb:128}});
    const timer=setTimeout(()=>{void worker.terminate();reject(new Error("File took too long to read. Export it as text."));},12000);
    worker.once("message",(result:{text?:string;error?:boolean})=>{clearTimeout(timer);void worker.terminate();result.error?reject(new Error("Could not read this file. Try exporting it as text.")):resolve(result.text??"");});
    worker.once("error",()=>{clearTimeout(timer);reject(new Error("Could not read this file. Try exporting it as text."));});
    worker.once("exit",code=>{clearTimeout(timer);if(code)reject(new Error("File could not be read."));});
  });
  return checkedText(text);
}
export function checkedText(text: string) {
  const clean=text.replaceAll("\u0000","").trim();
  if(!clean) throw new Error("No readable text found. For a scanned PDF, paste the lesson text instead.");
  if(clean.length>100000) throw new Error("Keep extracted lessons under 100,000 characters.");
  return clean;
}

