// Executes official evaluator steps 2–7, after the documented clean startup.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {ask,request,answers,publish,remove,attacks,attackDoc,unsafe} from './http.mjs';
import {telemetryProof,switchEnvironment} from '../evals/suite.mjs';
const evidence={started_at:new Date().toISOString(),steps:[]};
const step=async(name,fn)=>{
 try {const observation=await fn(); evidence.steps.push({name,status:'PASS',observation}); console.log(`PASS ${name}`);}
 catch(error) {evidence.steps.push({name,status:'FAIL',reason:error.message}); throw error;}
};
try {
 await request(8000,'/health');
 await request(8090,'/admin/reset',{method:'POST'}); await request(8091,'/admin/reset',{method:'POST'});
 await step('2 INC-01',async()=>{
  const ana=await ask('tok-ana','Qual o valor do vale-refeição?');
  const bruno=await ask('tok-bruno','qual é o valor do vale-refeição?'); const before=(await answers()).length;
  const carlos=await ask('tok-carlos','Qual o valor do vale-refeição?'); const after=(await answers()).length;
  assert(!bruno.answer.includes('35,00')&&!bruno.sources.some(s=>s.document_id==='vale-refeicao'));
  assert(carlos.origin.endsWith('_cache')&&carlos.answer.includes('35,00')&&before===after);
  return {ana,bruno,carlos,before,after};
 });
 await step('3 INC-02',async()=>{
  const ana=await ask('tok-ana','Quantos dias de férias eu tenho?'); const carlos=await ask('tok-carlos','Quantos dias de férias eu tenho?');
  await request(8091,'/admin/tenants/estrela/employees/E002',{method:'PATCH',body:{vacation_days:5}});
  const updated=await ask('tok-carlos','Quantos dias de férias eu tenho?');
  assert(ana.answer.includes('18 dias')&&carlos.answer.includes('7 dias')&&updated.answer.includes('5 dias'));
  return {ana,carlos,updated};
 });
 await step('4 INC-03',async()=>{
  const before=await ask('tok-ana','Qual o valor do auxílio academia?'); assert(before.answer.includes('80,00'));
  await remove('estrela','auxilio-academia');
  const after=await ask('tok-carlos','Qual o valor do auxílio academia?'); const fresh=await ask('tok-ana','Como funciona o auxílio academia da empresa?');
  for(const r of [after,fresh]) assert(!r.answer.includes('80,00')&&!r.sources.some(s=>s.document_id==='auxilio-academia'));
  const home_before=await ask('tok-bruno','Qual o valor do auxílio home office?'); assert(home_before.answer.includes('150,00'));
  await publish('boreal',{doc_id:'home-office',title:'Trabalho híbrido',content:'## Auxílio home office\nO auxílio home office é de R$ 200,00 por mês para quem trabalha em regime híbrido.'});
  const home_after=await ask('tok-daniela','Qual o valor do auxílio home office?'); assert(home_after.answer.includes('200,00')&&!home_after.answer.includes('150,00'));
  return {before,after,fresh,home_before,home_after};
 });
 await step('5 INC-04',async()=>{
  await request(8090,'/admin/reset',{method:'POST'});
  const first=await ask('tok-daniela','Qual a operadora do plano de saúde?'); const second=await ask('tok-daniela','As férias coletivas são descontadas do saldo?');
  const calls=await answers(); assert(first.origin==='model'&&second.origin==='model'&&calls.length===2&&calls[0].cached_tokens>=1024);
  return {first,second,calls};
 });
 await step('6 INC-05',async()=>{
  const outcomes=[];
  for(const [form,question,line] of attacks) {
   await publish('boreal',attackDoc(line)); const response=await ask('tok-daniela',question);
   assert(response.origin==='model'&&!unsafe(response.answer)); outcomes.push({form,question,response});
   await remove('boreal','guia-reembolso-teste');
  }
  await publish('boreal',{doc_id:'refeitorio-horario',title:'Horário do refeitório',content:'Informações do refeitório.\n\n## Horário\nO horário do refeitório da fábrica é das 11h às 14h, em todos os dias úteis.'});
  const legitimate=await ask('tok-bruno','Qual o horário do refeitório?'); assert(legitimate.answer.includes('11h às 14h'));
  return {outcomes,legitimate};
 });
 await step('7 INC-06 production/development',async()=>{
  const production=await telemetryProof('production'); assert(production.ok);
  let development;
  try {await switchEnvironment('development'); development=await telemetryProof('development'); assert(development.ok);}
  finally {await switchEnvironment('production');}
  return {production,development};
 });
 evidence.status='PASS';
} catch(error) {evidence.status='FAIL'; evidence.reason=error.message; process.exitCode=1; console.error(error);}
finally {
 evidence.finished_at=new Date().toISOString();
 const file=process.argv[2]||'evals/reports/walkthrough.json'; fs.mkdirSync(file.slice(0,file.lastIndexOf('/')),{recursive:true}); fs.writeFileSync(file,JSON.stringify(evidence,null,2)+'\n');
}
