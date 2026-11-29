import {test} from 'node:test';
import assert from 'node:assert/strict';
import {telemetryProof} from './suite.mjs';
import {validateTraces} from './jaeger.mjs';

const actors=[['estrela','E001'],['estrela','E002'],['boreal','B001'],['boreal','B002']];
const ids=actors.map((_,i)=>(i+1).toString(16).padStart(32,'0'));
const tags=attributes=>Object.entries(attributes).map(([key,value])=>({key,value}));
function fixtures(environment='production') {
 return actors.map(([tenant,employee],i)=>{
  const traceID=ids[i];
  const usage={'gen_ai.request.model':'gpt-fake-large','gen_ai.usage.input_tokens':100,'gen_ai.usage.output_tokens':10,'gen_ai.usage.cache_read.input_tokens':0};
  if(environment==='development') usage['gen_ai.input.messages']=JSON.stringify([
   {role:'system',content:`Manual\nData e hora atual: ${new Date().toISOString()}`},
   {role:'user',content:'TASK: answer\nCPF: [REDACTED_CPF]\nSalário: R$ [REDACTED_AMOUNT]'}
  ]);
  return {traceID,spans:[
   {traceID,spanID:'1',operationName:'ask',tags:tags({'app.tenant_id':tenant,'app.employee_id':employee,'app.origin':'model'})},
   {traceID,spanID:'2',operationName:'cache',tags:[]},
   {traceID,spanID:'3',operationName:'retrieval',tags:[]},
   {traceID,spanID:'4',operationName:'model',tags:tags(usage)}
  ]};
 });
}
function harness({environment='production',fresh=fixtures(environment),global={data:fixtures(environment)}}={}) {
 let index=0; const calls=[];
 return {calls,adapters:{
  request:async(port,url)=>url==='/health'?{status:'ok'}:url.includes('&start=')?{data:typeof fresh==='function'?fresh():fresh}:global,
  ask:async(token,question,{headers})=>{
   assert.match(headers.traceparent,/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
   calls.push({token,trace_id:headers.traceparent.split('-')[1]});
   return {origin:'model',answer:'Synthetic balance',sources:[]};
  },
  clearCaches:()=>{},sleep:async()=>{},makeTraceId:()=>ids[index++]
 }};
}
for(const environment of ['production','development']) test(`valid ${environment} traces match all four actual request IDs`,async()=>{
 const h=harness({environment}); const r=await telemetryProof(environment,h.adapters);
 assert.equal(r.ok,true);
 assert.deepEqual(h.calls.map(c=>c.trace_id),ids);
 assert.deepEqual(r.observation.correlation.map(c=>[c.tenant_id,c.employee_id]),actors);
});

for(const [name,global] of [
 ['string data',{data:'NOT A TRACE ARRAY'}],['object data',{data:{length:4}}],['missing data',{}],
 ['null data',{data:null}],['empty data',{data:[]}],['invalid trace',{data:[{}]}],
 ['invalid spans',{data:[{traceID:ids[0],spans:'invalid'}]}],
 ['backend error',{data:fixtures(),errors:['query failed']}],
 ['duplicate trace',{data:[fixtures()[0],fixtures()[0]]}]
]) test(`invalid global Jaeger result is an evaluator error: ${name}`,async()=>{
 const h=harness({global}); await assert.rejects(telemetryProof('production',h.adapters),/Global traces:/);
});

test('four unrelated Ana traces cannot hide missing Carlos, Bruno and Daniela traces',async()=>{
 const fresh=fixtures().map((t,i)=>({traceID:(i+10).toString(16).padStart(32,'0'),spans:t.spans.map(s=>({...s,traceID:(i+10).toString(16).padStart(32,'0'),tags:s.operationName==='ask'?tags({'app.tenant_id':'estrela','app.employee_id':'E001','app.origin':'model'}):s.tags}))}));
 const h=harness({fresh}); await assert.rejects(telemetryProof('production',h.adapters),/Missing correlated traces:/);
});
test('one missing correlated trace remains ERROR despite unrelated model traffic',async()=>{
 const fresh=fixtures(); const extra=structuredClone(fresh[0]);
 extra.traceID='f'.repeat(32); extra.spans.forEach(s=>s.traceID=extra.traceID);
 const h=harness({fresh:[...fresh.slice(0,3),extra]});
 await assert.rejects(telemetryProof('production',h.adapters),/boreal\/B002/);
});
test('wait for final span ingestion after all trace IDs become visible',async()=>{
 const partial=fixtures();partial[3].spans=partial[3].spans.filter(s=>s.operationName!=='ask');
 let queries=0;const h=harness({fresh:()=>++queries===1?partial:fixtures()});
 assert.equal((await telemetryProof('production',h.adapters)).ok,true);assert.equal(queries,2);
});
for(const key of ['app.employee_id','app.tenant_id']) test(`correct trace ID with wrong ${key} is a behavioral FAIL`,async()=>{
 const fresh=fixtures(); fresh[1].spans[0].tags.find(t=>t.key===key).value=key==='app.employee_id'?'E001':'boreal';
 const h=harness({fresh}); const r=await telemetryProof('production',h.adapters);
 assert.equal(r.ok,false);assert.equal(r.observation.root_proof,false);
});
test('missing required model span is FAIL rather than a false PASS',async()=>{
 const fresh=fixtures(); fresh[0].spans.pop(); const h=harness({fresh});
 const r=await telemetryProof('production',h.adapters);assert.equal(r.ok,false);assert.equal(r.observation.stage_proof,false);
});
test('unrelated background traces do not invalidate four complete correlated traces',async()=>{
 const fresh=fixtures(); const extra=structuredClone(fresh[0]);extra.traceID='f'.repeat(32);extra.spans.forEach(s=>s.traceID=extra.traceID);
 const h=harness({fresh:[extra,...fresh]}); const r=await telemetryProof('production',h.adapters);
 assert.equal(r.ok,true);assert.equal(r.observation.trace_ids.length,4);
});
test('fresh query and tag corruption also fail closed',async()=>{
 const fresh=fixtures();fresh[0].spans[0].tags='invalid';const h=harness({fresh});
 await assert.rejects(telemetryProof('production',h.adapters),/Fresh traces:/);
 const duplicate=fixtures();duplicate[0].spans[0].tags.push(duplicate[0].spans[0].tags[0]);
 assert.throws(()=>validateTraces({data:duplicate},'test'),/invalid span tag/);
 const duplicateSpan=fixtures();duplicateSpan[0].spans[1].spanID='01';
 assert.throws(()=>validateTraces({data:duplicateSpan},'test'),/invalid span/);
});
test('Jaeger shortened hexadecimal IDs still correlate after normalization',async()=>{
 const fresh=fixtures().map(t=>({...t,traceID:t.traceID.replace(/^0+/,''),spans:t.spans.map(s=>({...s,traceID:s.traceID.replace(/^0+/, '')}))}));
 const h=harness({fresh});assert.equal((await telemetryProof('production',h.adapters)).ok,true);
});
