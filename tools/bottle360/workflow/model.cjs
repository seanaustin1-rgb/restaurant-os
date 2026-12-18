const ort=require('onnxruntime-node'),sharp=require('sharp'),fs=require('fs')
sharp.concurrency(1)
;(async()=>{
const model=await ort.InferenceSession.create('u2netp.onnx',{intraOpNumThreads:3,interOpNumThreads:1})
fs.mkdirSync('masks',{recursive:true})
for(const {n} of require('./rows.json')){
const image=await sharp('source/'+n+'.jpg').resize(320,320,{fit:'fill'}).removeAlpha().raw().toBuffer()
const N=320*320,t=new Float32Array(3*N)
for(let p=0;p<N;p++)for(let i=0;i<3;i++)t[i*N+p]=(image[3*p+i]/255-[.485,.456,.406][i])/[.229,.224,.225][i]
const output=await model.run({[model.inputNames[0]]:new ort.Tensor('float32',t,[1,3,320,320])})
fs.writeFileSync('masks/'+n+'.raw',Buffer.from(output[model.outputNames[0]].data.map(x=>x*255)))
}
})()
