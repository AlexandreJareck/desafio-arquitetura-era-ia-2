import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {runSuite,requiredIds} from './suite.mjs';

export function validate(report,label) {
 if(!report||report.schema_version!==1||!Array.isArray(report.items)||!report.items.length||!Array.isArray(report.required_ids)||!report.required_ids.length) throw Error(`${label}: invalid or incomplete report`);
 const ids=new Set();
 for(const item of report.items) {
  if(!item||typeof item.id!=='string'||!item.id||ids.has(item.id)) throw Error(`${label}: duplicate or invalid ID ${item?.id}`);
  if(!['PASS','FAIL','ERROR'].includes(item.status)||typeof item.criterion!=='string'||!item.criterion||typeof item.reason!=='string'||!item.reason||item.observation===undefined||!(item.incident===null||/^INC-0[1-6]$/.test(item.incident))) throw Error(`${label}: invalid item ${item.id}`);
  ids.add(item.id);
 }
 if(new Set(report.required_ids).size!==report.required_ids.length||report.required_ids.some(id=>!ids.has(id))||report.items.some(i=>!report.required_ids.includes(i.id))) throw Error(`${label}: missing result or invalid manifest`);
 return new Map(report.items.map(i=>[i.id,i]));
}
export function compare(baseline,current,expectedIds) {
 const base=validate(baseline,'baseline'); const now=validate(current,'current');
 for(const id of base.keys()) if(!now.has(id)) throw Error(`current: missing baseline item ${id}`);
 if(expectedIds&&(expectedIds.some(id=>!now.has(id))||[...now.keys()].some(id=>!expectedIds.includes(id)))) throw Error('current: suite manifest mismatch');
 const lines=[]; let failed=0;
 for(const [id,item] of now) {
  const previous=base.get(id); const mustPass=!previous||previous.status==='PASS'||Boolean(item.incident)||Boolean(previous.incident);
  const bad=item.status==='ERROR'||(mustPass&&item.status!=='PASS');
  if(bad) failed++;
  const detail=bad?`\n  criterion: ${item.criterion}\n  observed: ${JSON.stringify(item.observation).slice(0,1600)}`:'';
  lines.push(`${bad?'FAIL':'PASS'} ${id}${item.incident?` (${item.incident})`:''} baseline: ${previous?.status||'NEW'} now: ${item.status}\n  reason: ${item.reason}${detail}`);
 }
 return {passed:failed===0,failed,lines};
}
export async function gate() {
 try {
  let baseline,current;
  if(process.argv[2]==='--compare') {
   baseline=JSON.parse(fs.readFileSync(process.argv[3],'utf8')); current=JSON.parse(fs.readFileSync(process.argv[4],'utf8'));
  } else {
   const tag=spawnSync('git',['show','v1-baseline:evals/baselines/v1-baseline.json'],{encoding:'utf8'});
   if(tag.status!==0) throw Error('Published v1-baseline tag is required');
   baseline=JSON.parse(fs.readFileSync('evals/baselines/v1-baseline.json','utf8'));
   if(JSON.stringify(baseline)!==JSON.stringify(JSON.parse(tag.stdout))) throw Error('Immutable baseline differs from v1-baseline tag');
   validate(baseline,'baseline');
   current=await runSuite(process.argv[2]||`evals/reports/gate-${Date.now()}.json`);
  }
  const r=compare(baseline,current,requiredIds); console.log(r.lines.join('\n'));
  console.log(`gate: ${r.passed?'APPROVED':'REJECTED'} (${r.failed} failing items)`); return r.passed?0:1;
 } catch(error) {console.error(`gate: EVALUATOR ERROR: ${error.message}`); return 2;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) process.exitCode=await gate();
