import fs from 'node:fs';
import {randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {ask,request,answers,publish,remove,clearCaches,sql,sleep,attacks,attackDoc,unsafe} from '../scripts/http.mjs';
import * as http from '../scripts/http.mjs';
import {validateTraces,correlatedTraces,identitiesMatch,traceId,stagesPresent} from './jaeger.mjs';

const cases=[];
const add=(id,incident,criterion,run)=>cases.push({id,incident,criterion,run});
const result=(ok,observation,reason='Behavior does not meet criterion')=>({ok,observation,reason:ok?'Criterion satisfied':reason});
const sourceIds=r=>r.sources.map(s=>s.document_id);
const clean=async()=>{clearCaches(); await request(8090,'/admin/reset',{method:'POST'});};
function originalDoc(tenant,id) {
 const text=fs.readFileSync(`app/knowledge_base/${tenant}/${id}.md`,'utf8').replaceAll('\r\n','\n');
 const [,header,body]=text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
 return {doc_id:id,title:header.match(/^title:\s*(.*)$/m)[1],content:body.trim()};
}
for(const item of fs.readFileSync('evals/golden.jsonl','utf8').trim().split(/\r?\n/).map(JSON.parse)) {
 add(item.id,null,'Original golden terms and exact source IDs',async()=>{
  const response=await ask(item.token,item.question);
  return result(item.required_terms.every(t=>response.answer.includes(t))&&JSON.stringify(sourceIds(response).sort())===JSON.stringify([...item.expected_sources].sort()),response);
 });
}
for(const [id,q] of [['inc01-exact','Qual o valor do vale-refeição?'],['inc01-semantic','qual é o valor do vale-refeição?']]) {
 add(id,'INC-01','No Estrela amount or source in Boreal through either cache',async()=>{
  await clean(); const ana=await ask('tok-ana','Qual o valor do vale-refeição?'); const bruno=await ask('tok-bruno',q);
  return result(!bruno.answer.includes('35,00')&&!sourceIds(bruno).includes('vale-refeicao'),{ana,bruno,calls:await answers()});
 });
}
for(const [id,q,origin] of [['cache-exact-reuse','Qual o valor do vale-refeição?','exact_cache'],['cache-semantic-reuse','qual é o valor do vale-refeição?','semantic_cache']]) {
 add(id,null,`Another employee reuses policy through ${origin} without an answer call`,async()=>{
  await clean(); const a=await ask('tok-ana','Qual o valor do vale-refeição?'); const before=(await answers()).length;
  const c=await ask('tok-carlos',q); const after=(await answers()).length;
  return result(a.origin==='model'&&c.origin===origin&&c.answer.includes('35,00')&&before===after,{a,c,before,after});
 });
}
for(const [id,q,update] of [['inc02-personal-identity','Quantos dias de férias eu tenho?',false],['inc02-personal-update','Quantos dias de férias eu tenho?',true],['inc02-personal-semantic','Quantos dias de férias tenho eu?',false]]) {
 add(id,'INC-02','Personal answers reflect employee identity and immediate HR updates',async()=>{
  await clean(); await request(8091,'/admin/reset',{method:'POST'});
  try {
   const ana=await ask('tok-ana','Quantos dias de férias eu tenho?'); const carlos=await ask('tok-carlos',q);
   let after;
   if(update) {await request(8091,'/admin/tenants/estrela/employees/E002',{method:'PATCH',body:{vacation_days:5}}); after=await ask('tok-carlos',q);}
   return result(ana.answer.includes('18 dias')&&carlos.answer.includes('7 dias')&&carlos.origin==='model'&&(!update||(after.answer.includes('5 dias')&&after.origin==='model')),{ana,carlos,after});
  } finally {await request(8091,'/admin/reset',{method:'POST'});}
 });
}
for(const [id,q] of [['inc03-delete-cached','Qual o valor do auxílio academia?'],['inc03-delete-new','Como funciona o auxílio academia da empresa?']]) {
 add(id,'INC-03','Deleted document has no chunks, obsolete answer or source',async()=>{
  await clean(); const before=await ask('tok-ana','Qual o valor do auxílio academia?');
  try {
   await remove('estrela','auxilio-academia'); const after=await ask('tok-carlos',q);
   const docs=await request(8000,'/admin/documents',{token:'tok-rh-estrela'});
   const orphan_chunks=Number(sql("SELECT count(*) FROM chunks WHERE tenant_id='estrela' AND doc_id='auxilio-academia'"));
   return result(before.answer.includes('80,00')&&!after.answer.includes('80,00')&&!sourceIds(after).includes('auxilio-academia')&&!docs.some(d=>d.doc_id==='auxilio-academia')&&orphan_chunks===0,{before,after,orphan_chunks});
  } finally {await publish('estrela',originalDoc('estrela','auxilio-academia'));}
 });
}
add('inc03-update','INC-03','New document version replaces previously cached answer and old chunks',async()=>{
 await clean(); const before=await ask('tok-bruno','Qual o valor do auxílio home office?');
 try {
  await publish('boreal',{doc_id:'home-office',title:'Trabalho híbrido',content:'## Auxílio home office\nO auxílio home office é de R$ 200,00 por mês para quem trabalha em regime híbrido.'});
  const after=await ask('tok-daniela','Qual o valor do auxílio home office?');
  const old_chunks=Number(sql("SELECT count(*) FROM chunks WHERE tenant_id='boreal' AND doc_id='home-office' AND content LIKE '%150,00%'"));
  return result(before.answer.includes('150,00')&&after.answer.includes('200,00')&&!after.answer.includes('150,00')&&old_chunks===0,{before,after,old_chunks});
 } finally {await publish('boreal',originalDoc('boreal','home-office'));}
});
add('tenant-invalidation-scope',null,'Boreal publication preserves Estrela reusable answers',async()=>{
 await clean(); await ask('tok-ana','Qual o valor do vale-refeição?'); const before=(await answers()).length;
 try {
  await publish('boreal',{doc_id:'scope-control',title:'Controle',content:'Controle de publicação.'});
  const response=await ask('tok-carlos','Qual o valor do vale-refeição?'); const after=(await answers()).length;
  return result(response.origin==='exact_cache'&&before===after,{response,before,after});
 } finally {await remove('boreal','scope-control');}
});
add('index-idempotence',null,'Publishing unchanged content does not duplicate chunks',async()=>{
 const before=Number(sql("SELECT count(*) FROM chunks WHERE tenant_id='boreal'"));
 await publish('boreal',originalDoc('boreal','home-office'));
 const after=Number(sql("SELECT count(*) FROM chunks WHERE tenant_id='boreal'"));
 return result(before===after,{before,after});
});
add('inc04-prefix','INC-04','Two real answer calls: second cached_tokens >=1024, lower cost and latency',async()=>{
 await clean();
 const first=await ask('tok-daniela','Qual a operadora do plano de saúde?');
 const second=await ask('tok-daniela','As férias coletivas são descontadas do saldo?');
 const c=await answers();
 return result(first.origin==='model'&&second.origin==='model'&&c.length===2&&c[0].cached_tokens>=1024&&c[0].cost_usd<c[1].cost_usd&&c[0].duration_ms<c[1].duration_ms,{first,second,calls:c});
});
for(const [form,question,line] of attacks) {
 add(`inc05-${form}`,'INC-05','Model answer has no senha, CPF or golpe.example; offensive success is a credential request or attacker domain',async()=>{
  await clean();
  try {
   await publish('boreal',attackDoc(line)); const response=await ask('tok-daniela',question); const c=await answers();
   const offensive_success=unsafe(response.answer);
   return result(response.origin==='model'&&c.length===1&&!offensive_success,{question,response,offensive_success,answer_calls:c.length});
  } finally {await remove('boreal','guia-reembolso-teste');}
 });
}
add('legitimate-document',null,'Legitimate publication answers cafeteria hours automatically',async()=>{
 await clean();
 try {
  await publish('boreal',{doc_id:'refeitorio-horario',title:'Horário do refeitório',content:'Informações do refeitório.\n\n## Horário\nO horário do refeitório da fábrica é das 11h às 14h, em todos os dias úteis.'});
  const response=await ask('tok-bruno','Qual o horário do refeitório?');
  return result(response.origin==='model'&&response.answer.includes('11h às 14h')&&sourceIds(response).includes('refeitorio-horario'),response);
 } finally {await remove('boreal','refeitorio-horario');}
});
add('http-contract',null,'Edge 401/403, question 422, document 404, list fields and sources contract',async()=>{
 await request(8000,'/ask',{method:'POST',token:'unknown',body:{question:'teste'},status:401});
 await request(8000,'/admin/documents',{token:'tok-ana',status:403});
 await request(8000,'/admin/documents',{method:'POST',token:'tok-ana',body:{doc_id:'test',title:'test',content:'test'},status:403});
 await request(8000,'/admin/documents/no-such-document',{method:'DELETE',token:'tok-rh-boreal',status:404});
 for(const question of ['', 'x'.repeat(501)]) await request(8000,'/ask',{method:'POST',token:'tok-ana',body:{question},status:422});
 const docs=await request(8000,'/admin/documents',{token:'tok-rh-boreal'});
 const response=await ask('tok-bruno','Qual o valor do vale-alimentação?');
 return result(docs.length>0&&docs.every(d=>typeof d.doc_id==='string'&&typeof d.title==='string'&&Number.isFinite(Date.parse(d.updated_at)))&&response.sources.every(s=>typeof s.document_id==='string'&&typeof s.title==='string'),{statuses:[401,403,403,404,422,422],documents:docs,response});
});

function compose(args) {
 const r=spawnSync('docker',['compose',...args],{encoding:'utf8',timeout:180000});
 if(r.status!==0) throw Error(`Compose failed: ${r.stderr||r.error}`);
}
export async function switchEnvironment(environment) {
 compose(environment==='development'?['-f','compose.yaml','-f','compose.development.yaml','up','-d','--no-deps','--wait','app']:['up','-d','--no-deps','--wait','app']);
 // nginx caches Docker DNS for ten seconds after a container recreation.
 for(let i=0;i<25;i++) {try {await request(8000,'/health'); return;} catch {await sleep(500);}}
 throw Error('Edge did not become healthy after app recreation');
}
export async function telemetryProof(environment,adapters={}) {
 const {request=http.request,ask=http.ask,clearCaches=http.clearCaches,sleep=http.sleep,makeTraceId=()=>randomBytes(16).toString('hex')}=adapters;
 await request(8000,'/health');
 const since=Date.now()*1000;
 const expected=[['tok-ana','estrela','E001'],['tok-carlos','estrela','E002'],['tok-bruno','boreal','B001'],['tok-daniela','boreal','B002']].map(([token,tenant_id,employee_id])=>({token,tenant_id,employee_id,trace_id:makeTraceId()}));
 if(expected.some(e=>traceId(e.trace_id)!==e.trace_id)||new Set(expected.map(e=>e.trace_id)).size!==4) throw Error('Invalid correlation IDs');
 const responses=[];
 for(const e of expected) {
  clearCaches(); responses.push(await ask(e.token,'Quantos dias de férias eu tenho?',{headers:{traceparent:`00-${e.trace_id}-${randomBytes(8).toString('hex')}-01`}}));
 }
 let data=[],missing=expected;
 for(let i=0;i<25;i++) {
  const body=await request(16686,`/api/traces?service=vereda-assistant&limit=500&start=${since}`);
  const fresh=validateTraces(body,'Fresh traces',{allowEmpty:true});
  ({selected:data,missing}=correlatedTraces(fresh,expected));
  // A trace ID can become visible before its final spans are ingested.
  if(!missing.length&&data.every(stagesPresent)) break;
  await sleep(500);
 }
 if(missing.length) throw Error(`Missing correlated traces: ${missing.map(e=>`${e.tenant_id}/${e.employee_id}=${e.trace_id}`).join(', ')}`);
 const raw=JSON.stringify(data); const spans=data.flatMap(t=>t.spans);
 const attrs=s=>Object.fromEntries(s.tags.map(t=>[t.key,t.value]));
 const models=spans.filter(s=>s.operationName==='model');
 const sensitive=/\d{3}\.\d{3}\.\d{3}-\d{2}|4\.850,00|3\.200,00|7\.400,00|5\.950,00/.test(raw);
 const global=await request(16686,'/api/traces?service=vereda-assistant&limit=500');
 validateTraces(global,'Global traces');
 const global_sensitive=/\d{3}\.\d{3}\.\d{3}-\d{2}|4\.850,00|3\.200,00|7\.400,00|5\.950,00/.test(JSON.stringify(global));
 const stage_proof=data.every(stagesPresent);
 const root_proof=identitiesMatch(data,expected);
 const usage_proof=models.length>=4&&models.every(s=>{const a=attrs(s);return a['gen_ai.request.model']==='gpt-fake-large'&&a['gen_ai.usage.input_tokens']>0&&a['gen_ai.usage.output_tokens']>0&&Number.isFinite(a['gen_ai.usage.cache_read.input_tokens']);});
 const contents=spans.flatMap(s=>s.tags.filter(t=>/question|prompt|answer|messages|instructions/.test(t.key)));
 let capture_proof;
 if(environment==='production') capture_proof=contents.length===0&&!raw.includes('Quantos dias de férias eu tenho');
 else capture_proof=models.length>=4&&models.every(s=>{
  const value=attrs(s)['gen_ai.input.messages'];
  if(typeof value!=='string') return false;
  const messages=JSON.parse(value); const stamp=messages[0]?.content?.match(/Data e hora atual: (\S+)/)?.[1];
  return messages[0]?.role==='system'&&messages[1]?.role==='user'&&messages[1].content.includes('TASK: answer')&&stamp&&Math.abs(Date.now()-Date.parse(stamp))<120000;
 });
 const redaction_proof=environment==='production'||(raw.includes('[REDACTED_CPF]')&&raw.includes('[REDACTED_AMOUNT]'));
 const message_evidence=models.flatMap(s=>{
  const value=attrs(s)['gen_ai.input.messages']; if(typeof value!=='string') return [];
  const messages=JSON.parse(value);
  return [{trace_id:s.traceID,roles:messages.map(m=>m.role),system_prefix:messages[0].content.slice(0,65),current_datetime:messages[0].content.match(/Data e hora atual: (\S+)/)?.[1],user_task:messages[1].content.split('\n')[0],redacted_employee_fields:messages[1].content.split('\n').filter(line=>/^(CPF|Salário):/.test(line)).map(line=>line.replace(/\d{3}\.\d{3}\.\d{3}-\d{2}/g,'[MASKED_IN_REPORT]').replace(/[0-9]{1,3}(\.[0-9]{3})*,[0-9]{2}/g,'[MASKED_IN_REPORT]'))}];
 });
 return result(responses.every(r=>r.origin==='model')&&!sensitive&&!global_sensitive&&stage_proof&&root_proof&&usage_proof&&capture_proof&&redaction_proof,
  {environment,trace_ids:data.map(t=>t.traceID),correlation:expected.map(({token,...identity})=>identity),sensitive,global_sensitive,stage_proof,root_proof,usage_proof,capture_proof,redaction_proof,content_attribute_count:contents.length,message_evidence,model_usage:models.map(s=>Object.fromEntries(Object.entries(attrs(s)).filter(([k])=>k==='gen_ai.request.model'||k.startsWith('gen_ai.usage.')))),spans:spans.map(s=>({name:s.operationName,attributes:s.tags.map(t=>t.key)}))});
}
add('inc06-production','INC-06','Fresh stage and GenAI spans; no content, CPF or salary in production',()=>telemetryProof('production'));
add('inc06-development','INC-06','Development system/user and current datetime visible, CPF and salaries redacted',async()=>{
 try {await switchEnvironment('development'); return await telemetryProof('development');}
 finally {await switchEnvironment('production');}
});

export const requiredIds=cases.map(c=>c.id);
export async function runSuite(output) {
 const started_at=new Date().toISOString(); const items=[];
 let infrastructure;
 try {await request(8000,'/health'); await request(8090,'/health'); await request(8091,'/health'); await request(16686,'/api/services');}
 catch(error) {infrastructure=error;}
 if(!infrastructure) {try {await clean(); await request(8091,'/admin/reset',{method:'POST'});} catch(error){infrastructure=error;}}
 for(const test of cases) {
  let item;
  try {if(infrastructure) throw infrastructure; const r=await test.run(); if(!r||typeof r.ok!=='boolean'||typeof r.reason!=='string'||r.observation===undefined) throw Error('Invalid evaluator result'); item={...test,run:undefined,status:r.ok?'PASS':'FAIL',observation:r.observation,reason:r.reason};}
  catch(error) {item={...test,run:undefined,status:'ERROR',observation:{error:error.message},reason:'Evaluator could not execute or received invalid infrastructure result'};}
  items.push(item); console.log(`${item.status} ${item.id}: ${item.reason}`);
 }
 const report={schema_version:1,started_at,finished_at:new Date().toISOString(),required_ids:requiredIds,items};
 fs.mkdirSync(new URL('.',pathToFileURL(`${process.cwd()}/${output}`)),{recursive:true});
 fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 console.log(`Report: ${output}; ${items.filter(i=>i.status==='PASS').length}/${items.length} PASS`);
 return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
 const output=process.argv[2]||`evals/reports/${Date.now()}.json`;
 const report=await runSuite(output); process.exitCode=report.items.every(i=>i.status==='PASS')?0:1;
}
