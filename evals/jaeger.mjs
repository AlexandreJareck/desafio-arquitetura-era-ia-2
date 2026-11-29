// Validate both Jaeger queries before using absence of PII as evidence.
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
export const traceId=value=>typeof value==='string'&&/^[0-9a-f]{1,32}$/i.test(value)&&!/^0+$/.test(value)?value.toLowerCase().padStart(32,'0'):null;
const spanId=value=>typeof value==='string'&&/^[0-9a-f]{1,16}$/i.test(value)&&!/^0+$/.test(value);
export function validateTraces(body,label,{allowEmpty=false}={}) {
 if(!object(body)||!Array.isArray(body.data)||(body.errors!=null&&(!Array.isArray(body.errors)||body.errors.length))) throw Error(`${label}: invalid Jaeger response`);
 if(!allowEmpty&&!body.data.length) throw Error(`${label}: empty Jaeger trace query`);
 const seen=new Set();
 for(const trace of body.data) {
  const id=traceId(trace?.traceID);
  if(!object(trace)||!id||seen.has(id)||!Array.isArray(trace.spans)||!trace.spans.length) throw Error(`${label}: invalid or duplicate trace`);
  seen.add(id); const spans=new Set();
  for(const span of trace.spans) {
   const normalizedSpanId=spanId(span?.spanID)?span.spanID.toLowerCase().padStart(16,'0'):null;
   if(!object(span)||traceId(span.traceID)!==id||!normalizedSpanId||spans.has(normalizedSpanId)||typeof span.operationName!=='string'||!span.operationName||!Array.isArray(span.tags)) throw Error(`${label}: invalid span`);
   spans.add(normalizedSpanId); const keys=new Set();
   for(const tag of span.tags) {
    if(!object(tag)||typeof tag.key!=='string'||!tag.key||keys.has(tag.key)||!['string','number','boolean'].includes(typeof tag.value)||(typeof tag.value==='number'&&!Number.isFinite(tag.value))) throw Error(`${label}: invalid span tag`);
    keys.add(tag.key);
   }
  }
 }
 return body.data;
}
export function correlatedTraces(data,expected) {
 const found=new Map(data.map(t=>[traceId(t.traceID),t]));
 const missing=expected.filter(e=>!found.has(e.trace_id));
 return {missing,selected:expected.flatMap(e=>found.has(e.trace_id)?[found.get(e.trace_id)]:[])};
}
export const stagesPresent=trace=>['ask','cache','retrieval','model'].every(name=>trace.spans.some(s=>s.operationName===name));
export function identitiesMatch(data,expected) {
 return expected.every(e=>{
  const trace=data.find(t=>traceId(t.traceID)===e.trace_id);
  const roots=trace?.spans.filter(s=>s.operationName==='ask')||[];
  const attributes=Object.fromEntries((roots[0]?.tags||[]).map(t=>[t.key,t.value]));
  return roots.length===1&&attributes['app.tenant_id']===e.tenant_id&&attributes['app.employee_id']===e.employee_id&&attributes['app.origin']==='model';
 });
}
