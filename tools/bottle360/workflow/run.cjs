process.chdir(__dirname)
const {execFileSync}=require('child_process')
for(const stage of ['ingest','model','process2','finish','publish'])execFileSync(process.execPath,[stage+'.cjs',process.argv[2]||process.env.USERPROFILE+'/Documents/Codex/2026-12-12/what/work/vaultrepo'].slice(0,stage==='publish'?2:1),{stdio:'inherit'})
