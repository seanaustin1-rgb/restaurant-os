const sharp=require('sharp'),fs=require('fs'),rows=require('./rows.json')
sharp.concurrency(1);sharp.cache(false)
const W=960,H=1440,N=W*H
function trace(mask,raw,side){
 const result=new Int32Array(H).fill(-1)
 let top=H,base=0
 for(let y=0;y<H;y++){
  const i=y*W
  let a=0,b=W-1
  while(a<W&&mask[i+a]<124)a++
  while(b>a&&mask[i+b]<124)b--
  if(b-a<16)continue
  top=Math.min(top,y);base=y;result[y]=side===1?a:b
 }
 if(base-top<250)throw Error('empty')
 const len=101,link=new Uint8Array(H*len)
 let dp=new Float32Array(len)
 for(let y=top;y<=base;y++){
  if(result[y]<0)result[y]=result[y-1]
  const next=new Float32Array(len),delta=result[y]-result[y-1]
  for(let j=0;j<len;j++){
   const x= result[y]+j-50
   if(x<6||x>W-7){next[j]=1e7;continue}
   const p=y*W+x
   let best=1e9,which=0
   const q=Math.max(0,Math.min(len-1,j+delta))
   for(let k=Math.max(0,q-10);k<=Math.min(len-1,q+10);k++){
    let val=dp[k]+Math.abs(k-j-delta)*8.5
    if(val<best){best=val;which=k}
   }
   link[y*len+j]=which
   const edge=Math.abs(raw[p-2]-raw[p+2])+.35*Math.abs(raw[p-5]-raw[p+5])
   next[j]=best+Math.abs(j-50)*.18 + side*(j-50)*.105-Math.min(26,edge*.82)
  }
  dp=next
 }
 let k=dp.indexOf(Math.min(...dp))
 for(let y=base;y>=top;y--){result[y]+=k-50;k=link[y*len+k]}
 const smooth=result.slice()
 for(let y=top+5;y<=base-5;y++){
 let sum=0,weight=0
 const range=Math.min(16,base-y,y-top)
 for(let d=-range;d<=range;d++){
 const w=(range+1-Math.abs(d))/(1+Math.pow((result[y+d]-result[y])/7,2))
 sum+=w*result[y+d];weight+=w
 }
 smooth[y]=Math.round(sum/weight)
 }
 return [smooth,top,base]
}
async function run(n){
const src='source/'+n+'.jpg'
const mask=await sharp(fs.readFileSync('masks/'+n+'.raw'),{raw:{width:320,height:320,channels:1}}).resize(W,H,{fit:'fill'}).greyscale().raw().toBuffer()
const raw=await sharp(src).greyscale().blur(1).raw().toBuffer()
const [L,top,base]=trace(mask,raw,1),[R]=trace(mask,raw,-1)
const a=Buffer.alloc(N)
let left=W,right=0
for(let y=top;y<=base;y++){
 let l=L[y],r=R[y]
 if(y<top+3||y>base-3){let j=y*W;l=0;r=W-1;while(l<W&&mask[j+l]<125)l++;while(r>l&&mask[j+r]<125)r--}
 left=Math.min(left,l);right=Math.max(right,r)
 a.fill(255,y*W+Math.max(0,l),y*W+Math.min(W,r+1))
}
const alpha=await sharp(a,{raw:{width:W,height:H,channels:1}}).blur(1.35).greyscale().raw().toBuffer()
const rect={left:Math.max(0,left-5),top:Math.max(top-5,0),width:Math.min(W,right+6)-Math.max(0,left-5),height:Math.min(H,base+6)-Math.max(top-5,0)}
const rgba=await sharp(src).joinChannel(alpha,{raw:{width:W,height:H,channels:1}}).raw().toBuffer()
const pic=await sharp(rgba,{raw:{width:W,height:H,channels:4}}).extract(rect).resize(818,1250,{fit:'contain',background:'#00000000'}).extend({top:95,bottom:95,left:71,right:71,background:'#00000000'}).webp({quality:94,alphaQuality:100}).toBuffer()
fs.writeFileSync('refined/'+n+'.webp',pic)
const out=await sharp({create:{width:960,height:1440,channels:3,background:'#16231f'}}).composite([{input:pic}]).jpeg({quality:94,chromaSubsampling:'4:4:4'}).toBuffer()
fs.writeFileSync('refined/'+n+'.jpg',out)
return rect
}
;(async()=>{fs.mkdirSync('refined',{recursive:true});const metrics={}
for(const {n} of rows){
if(process.argv[2]&&!process.argv.slice(2).includes(String(n)))continue
try{metrics[n]=await run(n)}catch(e){console.log(n,e.message)}
}
if(!process.argv[2])fs.writeFileSync('bounds.json',JSON.stringify(metrics))
})()
