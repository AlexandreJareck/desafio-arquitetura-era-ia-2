import fs from 'node:fs';
import assert from 'node:assert/strict';
const phases=[['telemetry',19],['tenant-caches',21],['personal-bypass',24],['provider-prefix',25],['document-invalidation',28],['content-defense',32]];
let previous=JSON.parse(fs.readFileSync('evals/baselines/v1-baseline.json','utf8'));
const history=[];
for(const [name,expectedPass] of phases) {
 const report=JSON.parse(fs.readFileSync(`evals/reports/after-${name}.json`,'utf8'));
 assert.equal(report.items.filter(i=>i.status==='PASS').length,expectedPass,name);
 assert.equal(report.items.filter(i=>i.status==='ERROR').length,0,name);
 const previousPassed=previous.items.filter(i=>i.status==='PASS').map(i=>i.id);
 for(const id of previousPassed) assert.equal(report.items.find(i=>i.id===id)?.status,'PASS',`${name}: regression ${id}`);
 history.push({phase:name,started_at:report.started_at,finished_at:report.finished_at,pass:expectedPass,fail:report.items.length-expectedPass,errors:0,previous_pass_items_preserved:true,items:report.items.map(({id,incident,status})=>({id,incident,status}))});
 previous=report;
}
fs.mkdirSync('docs/evidence',{recursive:true});
fs.writeFileSync('docs/evidence/fix-sequence.json',JSON.stringify({full_suite_after_every_fix:true,history},null,2)+'\n');
fs.copyFileSync('evals/reports/after-content-defense.json','docs/evidence/corrected-suite.json');
fs.copyFileSync('evals/reports/integrity-fixtures/outcomes.json','docs/evidence/gate-integrity.json');
console.log('Collected six full suite runs, corrected report and controlled gate-integrity evidence');
