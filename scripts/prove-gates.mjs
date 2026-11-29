// Requires committed, clean corrected main. Swaps ONLY app/ and restores it in finally.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const folder=process.argv[2]||'evals/reports'; fs.mkdirSync(folder,{recursive:true});
function command(binary,args,{log,allowFailure=false}={}) {
 const fd=log?fs.openSync(log,'w'):null;
 const r=spawnSync(binary,args,{stdio:fd===null?'inherit':['ignore',fd,fd],timeout:600000});
 if(fd!==null) fs.closeSync(fd);
 if(r.error) throw r.error;
 if(!allowFailure&&r.status!==0) throw Error(`${binary} ${args.join(' ')} exited ${r.status}`);
 return r.status;
}
function gitText(args) {const r=spawnSync('git',args,{encoding:'utf8'}); if(r.status!==0) throw Error(r.stderr); return r.stdout.trim();}
const main=gitText(['rev-parse','main']); const tag=gitText(['rev-parse','v1-baseline^{commit}']);
assert.equal(gitText(['status','--porcelain']),'','Commit corrected main and ensure a clean checkout first');
assert.equal(gitText(['branch','--show-current']),'main');
function reset(label) {
 command('docker',['compose','down','-v'],{log:`${folder}/${label}-down.log`});
 command('docker',['compose','up','-d','--build','--wait'],{log:`${folder}/${label}-up.log`});
}
function gate(label) {
 const report=`${folder}/${label}.json`;
 const code=command('node',['evals/gate.mjs',report],{log:`${folder}/${label}.log`,allowFailure:true});
 const r=JSON.parse(fs.readFileSync(report,'utf8'));
 return {code,report,pass:r.items.filter(i=>i.status==='PASS').length,fail:r.items.filter(i=>i.status==='FAIL').map(i=>i.id),errors:r.items.filter(i=>i.status==='ERROR').map(i=>i.id)};
}
const result={main,tag,started_at:new Date().toISOString()};
try {
 reset('corrected-main'); result.corrected=gate('corrected-main'); assert.equal(result.corrected.code,0);
 command('git',['checkout','--no-overlay','v1-baseline','--','app']);
 reset('original-app'); result.original_app=gate('original-app');
 assert.notEqual(result.original_app.code,0);
 const baseline=JSON.parse(fs.readFileSync('evals/baselines/v1-baseline.json','utf8'));
 for(const item of baseline.items.filter(i=>i.incident&&i.incident!=='INC-06')) assert(result.original_app.fail.includes(item.id),`Expected behavioral regression: ${item.id}`);
 // The original app has no W3C propagation: its missing correlated traces must be ERROR.
 assert(result.original_app.errors.every(id=>id==='inc06-production'||id==='inc06-development'));
 command('git',['checkout','--no-overlay',main,'--','app']); reset('stopped-app');
 command('docker',['compose','stop','app']); result.stopped=gate('stopped-app');
 assert.notEqual(result.stopped.code,0); assert(result.stopped.errors.length>0);
 result.status='PASS';
} catch(error) {result.status='FAIL';result.reason=error.message;process.exitCode=1;console.error(error);}
finally {
 command('git',['checkout','--no-overlay',main,'--','app']); reset('restored-production');
 result.finished_at=new Date().toISOString(); fs.writeFileSync(`${folder}/gate-outcomes.json`,JSON.stringify(result,null,2)+'\n'); console.log(JSON.stringify(result,null,2));
}
