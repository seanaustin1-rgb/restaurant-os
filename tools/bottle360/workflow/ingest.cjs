const fs=require('fs'),crypto=require('crypto'),sharp=require('sharp'),assert=require('assert')
const all=new Map()
for(const file of fs.readdirSync('.').filter(n=>n.endsWith('.zip'))){
 const z=fs.readFileSync(file),map=new Map()
 let p=0
 while(z.readUInt32LE(p)===0x04034b50){
 assert.equal(z.readUInt16LE(p+8),0)
 const n=z.readUInt16LE(p+26),name=z.toString('utf8',p+30,p+30+n),len=z.readUInt32LE(p+18)
 p+=30+n+z.readUInt16LE(p+28);map.set(name,z.subarray(p,p+len));p+=len
 }
 const meta=JSON.parse(map.get('manifest.json'));assert.equal(meta.type,'front-photo')
 for(const r of meta.photos){
 const bytes=map.get(r.file),hash=crypto.createHash('sha256').update(bytes).digest('hex')
 if(!all.has(hash))all.set(hash,{...r,hash,bytes,archives:[]})
 assert.equal(all.get(hash).id,r.id);all.get(hash).archives.push(file)
 }
}
const rows=[...all.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.updatedAt.localeCompare(b.updatedAt))
fs.mkdirSync('source',{recursive:true})
async function run(){
 const parts=[]
 for(let i=0;i<rows.length;i++){
 const r=rows[i],pic=r.bytes;delete r.bytes;r.n=i
 fs.writeFileSync('source/'+i+'.jpg',pic)
 const input=await sharp(pic).resize(96,144).png().toBuffer()
 parts.push({input,left:i%10*100,top:Math.floor(i/10)*150})
 }
 fs.writeFileSync('rows.json',JSON.stringify(rows,null,2))
 await sharp({create:{width:1000,height:Math.ceil(rows.length/10)*150,channels:3,background:'#151515'}}).composite(parts).jpeg().toFile('orig.jpg')
 console.log(rows.length,new Set(rows.map(r=>r.id)).size)
}
run()
