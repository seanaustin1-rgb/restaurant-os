const fs=require('fs'),rows=require('./qa.json'),repo=process.argv[2],assert=require('assert')
const zip=require('./writer.cjs')
const flags={10:'Small Batch blend. Verify 8-year catalog ID.',11:'Check glass edges near base.',19:'Tequila in whiskey batch. Confirm inclusion.',29:'Horse Soldier alternate. Prefer photo 30.',30:'Recommended Horse Soldier photo. Confirm replacement.',37:'Correct spelling to Johnnie Walker Green Label.',39:'Map standard Knob Creek 9 year, 100 proof.',40:'Appears to duplicate photo 41.',41:'120 proof Single Barrel. Confirm against photo 40.',49:'Label says Ported Pumpernickel Rye. Compare 52.',50:'Sherry-finished bourbon. Verify Solera listing.',51:'Oloroso wheat whiskey. Verify listing.',52:'Ported Pumpernickel Rye. Compare 49 and verify ID.',77:'Map Uncle Nearest 1856.'}
if(!fs.existsSync('checked.json')){assert.equal(rows.length,86);fs.writeFileSync('checked.json',JSON.stringify(Object.fromEntries(rows.map(r=>[r.hash,[r.id,flags[r.n]||'']])),null,2))}
const checked=require('./checked.json')
for(const r of rows){const c=checked[r.hash];r.reason=(c?.[0]===r.id?c[1]:'Check new label')||r.issue||(!r.catalogMatch?'Map to catalog':rows.filter(a=>a.id===r.id).length>1?'Choose retake':'')}
const good=rows.filter(r=>!r.reason),dir='../Echo-Vault-Import'
fs.mkdirSync(dir,{recursive:true})
require(repo+'/node_modules/esbuild').buildSync({entryPoints:[repo+'/src/app/admin/spirit-vault/photos/photo-batch.ts'],outfile:'importer.cjs',platform:'node',format:'cjs',bundle:true})
const {unpack,prepare}=require('./importer.cjs')
;(async()=>{
const all=[]
for(let i=0;i<good.length;i+=20){
const photos=good.slice(i,i+20).map(({id,name,updatedAt,catalogMatch})=>({id,name,updatedAt,catalogMatch,file:id+'.jpg'}))
const z=zip([...photos.map((p,j)=>[p.file,fs.readFileSync('final/'+good[i+j].n+'.jpg')]),['manifest.json',Buffer.from(JSON.stringify({version:1,type:'front-photo',width:960,height:1440,photos}))]])
const file='Echo-'+(1+i/20)+'-'+photos.length+'.zip'
all.push(...await unpack(z,file));fs.writeFileSync(dir+'/'+file,Buffer.from(await z.arrayBuffer()))
}
assert.equal(prepare(all,good.map(r=>({slug:r.id,name:r.name}))).filter(r=>r.selected).length,good.length)
console.log('Verified',all.length,'held',rows.length-good.length)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
fs.writeFileSync('../Echo-Bottle-Review.html',`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Echo | Bottle review</title>
<style>body{margin:4%;background:#101916;color:#fff6df;font:16px system-ui}h1{font:40px Georgia;margin:12px 0}small,p{color:#e9be89}section{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(290px,100%),1fr));gap:16px}article{padding:14px;background:#1e302a;border-radius:12px;overflow-wrap:anywhere}img{width:50%;cursor:zoom-in}button,input{padding:12px;margin:4px 3px 18px 0;background:#293e35;color:white;border:1px solid #52685e;border-radius:8px}button.active{background:#efca94;color:#10241b}article.big{grid-column:1/-1}b{display:block;margin:12px 0}small{font-size:13px}</style>
<small>E C H O &nbsp; / &nbsp; SPIRIT VAULT</small><h1>Bottle review</h1>Original on the left, cleaned on the right. Tap to enlarge. No photos published.<br>
<button class=active onclick="filter(1,this)">Review ${rows.length-good.length}</button><button onclick="filter(0,this)">Prepared ${good.length}</button><button onclick="filter(2,this)">All ${rows.length}</button><input placeholder="Search all bottles" oninput="filter(2,document.querySelectorAll('button')[2],this.value)"><section>${rows.map(r=>`<article data-h="${+!!r.reason}" ${r.reason?'':'hidden'}><div onclick="this.parentNode.classList.toggle('big');this.scrollIntoView({block:'center'})"><img alt=Original src="photo-work/source/${r.n}.jpg"><img alt=Cleaned src="photo-work/final/${r.n}.jpg"></div><b>#${r.n} · ${esc(r.name)}</b><small>${esc(r.id)}</small><p>${esc(r.reason||'Prepared for import')}</p></article>`).join('')}</section>
<script>function filter(n,b,q=''){document.querySelector('input').value=q;document.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('article').forEach(a=>a.hidden=(n!==2&&+a.dataset.h!==n)||!a.textContent.toLowerCase().includes(q.toLowerCase()))}</script>`)
})()
