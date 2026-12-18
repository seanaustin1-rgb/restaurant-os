const fs=require('fs'),sharp=require('sharp'),rows=require('./rows.json'),bounds=require('./bounds.json')
fs.mkdirSync('final',{recursive:true})
;(async()=>{
for(const r of rows){
const b=bounds[r.n];if(!b)throw Error('Missing cut '+r.n)
const pic='refined/'+r.n+'.webp'
const pixels=await sharp(pic).resize(240).ensureAlpha().raw().toBuffer()
let light=[],edge=0
for(let i=4;i<pixels.length;i+=4)if(pixels[i+3]>240){
light.push((pixels[i]+2*pixels[i+1]+pixels[i+2])/4);edge+=Math.abs(pixels[i+1]-pixels[i-3])
}
light.sort((a,b)=>a-b)
const high=light[Math.floor(light.length*.96)]
r.gain=Math.max(.96,Math.min(1.08,225/high))
r.detail=edge/light.length
r.issue=b.left<2||b.top<2||b.left+b.width>=959||b.top+b.height>=1439||b.height<700?'Check original framing':r.detail<4?'Check focus':high<145?'Check exposure':''
await sharp(pic).flatten({background:'#16231f'}).linear(r.gain,0).jpeg({quality:94,chromaSubsampling:'4:4:4'}).toFile('final/'+r.n+'.jpg')
}
fs.writeFileSync('qa.json',JSON.stringify(rows))
console.log(rows.filter(r=>r.issue).map(r=>r.n+':'+r.issue))
})()
