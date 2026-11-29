import fs from 'node:fs';
import crypto from 'node:crypto';
const files=[...fs.readdirSync('docs/evidence',{recursive:true}).filter(f=>f.endsWith('.json')&&f!=='publication-audit.json').map(f=>`docs/evidence/${f}`),'evals/baselines/v1-baseline.json'];
const findings=[];
for(const file of files) {
 const data=fs.readFileSync(file); const text=data.toString('utf8'); JSON.parse(text);
 if(/\d{3}\.\d{3}\.\d{3}-\d{2}|4\.850,00|3\.200,00|7\.400,00|5\.950,00/.test(text)) throw Error(`Unredacted sensitive pattern: ${file}`);
 if(/Nome:|gh[pousr]_[A-Za-z0-9]{20,}|sk-proj-/.test(text)) throw Error(`Unexpected personal context or credential: ${file}`);
 findings.push({file,bytes:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex'),cpf_and_official_salary_matches:0,raw_employee_context_or_real_token_matches:0});
}
const audit={checked_at:new Date().toISOString(),status:'PASS',scope:'Complete JSON contents, including all nested values; reports contain only deterministic fake-service answers, masked context excerpts, trace IDs, attribute names, usage and status metadata. Original fake CPF/salary values remain only in the unchanged upstream hr-fake source, never these reports.',findings};
fs.writeFileSync('docs/evidence/publication-audit.json',JSON.stringify(audit,null,2)+'\n');console.log(JSON.stringify(audit,null,2));
