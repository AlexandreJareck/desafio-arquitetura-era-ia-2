// Controlled report fixtures, never application evaluation evidence.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const dir='evals/reports/integrity-fixtures'; fs.mkdirSync(dir,{recursive:true});
const baseline=JSON.parse(fs.readFileSync('evals/baselines/v1-baseline.json','utf8'));
const passing={...baseline,items:baseline.items.map(i=>({...i,status:'PASS',reason:'Controlled synthetic fixture'}))};
const fixtures=[
 ['valid-control',JSON.stringify(passing),0],
 ['missing-item',JSON.stringify({...passing,required_ids:passing.required_ids.slice(1),items:passing.items.slice(1)}),2],
 ['duplicate-id',JSON.stringify({...passing,items:[...passing.items,passing.items[0]]}),2],
 ['invalid-json','{"schema_version":1,"items":',2]
];
const outcomes=[];
for(const [name,content,expected] of fixtures) {
 const file=`${dir}/${name}.json`; fs.writeFileSync(file,content);
 const r=spawnSync('node',['evals/gate.mjs','--compare','evals/baselines/v1-baseline.json',file],{encoding:'utf8'});
 assert.equal(r.status,expected,`${name}: ${r.stderr}`);
 outcomes.push({name,expected_exit:expected,observed_exit:r.status,output:(r.stderr||r.stdout).trim()});
 console.log(`PASS ${name}: exit ${r.status}`);
}
fs.writeFileSync(`${dir}/outcomes.json`,JSON.stringify({synthetic_fixtures:true,status:'PASS',outcomes},null,2)+'\n');
