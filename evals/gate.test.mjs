import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compare} from './gate.mjs';
const item=(id,status='PASS',incident=null)=>({id,status,incident,criterion:'deterministic criterion',reason:'observed',observation:{}});
const report=(...items)=>({schema_version:1,required_ids:items.map(i=>i.id),items});
test('baseline PASS protected, incident and new cases required, ERROR fatal',()=>{
 const baseline=report(item('golden'),item('incident','FAIL','INC-01'));
 assert.equal(compare(baseline,report(item('golden'),item('incident','PASS','INC-01'))).passed,true);
 for(const current of [report(item('golden','FAIL'),item('incident','PASS','INC-01')),report(item('golden'),item('incident','FAIL','INC-01')),report(item('golden'),item('incident','PASS','INC-01'),item('new','FAIL')),report(item('golden','ERROR'),item('incident','PASS','INC-01'))]) assert.equal(compare(baseline,current).passed,false);
 const diagnostics=compare(baseline,report(item('golden','ERROR'),item('incident','PASS','INC-01'))).lines.join('\n');
 assert.match(diagnostics,/criterion: deterministic criterion/);
 assert.match(diagnostics,/observed: \{\}/);
});
test('missing baseline result, duplicate ID, invalid report fail closed',()=>{
 const baseline=report(item('one'),item('two'));
 assert.throws(()=>compare(baseline,report(item('one'))),/missing baseline item two/);
 assert.throws(()=>compare(baseline,report(item('one'),item('one'))),/duplicate/);
 assert.throws(()=>compare(baseline,{schema_version:1,items:[]}),/invalid/);
 assert.throws(()=>JSON.parse('{"items":'),SyntaxError);
});
