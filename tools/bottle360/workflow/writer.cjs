const enc=new TextEncoder(),u16=x=>[x&255,x>>>8&255],u32=x=>[...u16(x),...u16(x>>>16)];
function zip(files){
 let parts=[],central=[],offset=0;
 for(let [name,data] of files){
 let crc=-1;for(let b of data){crc^=b;for(let j=0;j<8;j++)crc=crc>>>1^((crc&1)?0xedb88320:0)}
 let path=enc.encode(name),common=[20,0,0,0,0,0,0,0,33,0,...u32(~crc),...u32(data.length),...u32(data.length),...u16(path.length),0,0];
 let head=new Uint8Array([80,75,3,4,...common,...path]);parts.push(head,data);
 central.push(80,75,1,2,20,0,...common,...Array(10).fill(0),...u32(offset),...path);offset+=head.length+data.length
 }
 return new Blob([...parts,new Uint8Array(central),new Uint8Array([80,75,5,6,0,0,0,0,...u16(files.length),...u16(files.length),...u32(central.length),...u32(offset),0,0])],{type:'application/zip'})
}
module.exports=zip