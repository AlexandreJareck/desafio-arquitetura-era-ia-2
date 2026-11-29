import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const git=(...args)=>{const r=spawnSync('git',args,{encoding:'utf8'});if(r.status!==0)throw Error(r.stderr||r.stdout||`git ${args.join(' ')} failed`);return r.stdout.trim();};
const upstream='465b4efc19c37871ea71ff9b55c522fb255d4180';
const protectedPaths=['provider-fake/','hr-fake/','edge/','incidents/','app/knowledge_base/','evals/golden.jsonl'];
git('diff','--exit-code',upstream,'--',...protectedPaths);
git('diff','--exit-code','v1-baseline:app',`${upstream}:app`);
assert.deepEqual(JSON.parse(fs.readFileSync('evals/baselines/v1-baseline.json','utf8')),JSON.parse(git('show','v1-baseline:evals/baselines/v1-baseline.json')));
const files=['README.md',...fs.readdirSync('docs',{recursive:true}).filter(f=>f.endsWith('.md')).map(f=>path.join('docs',f))];
let links=0;
for(const file of files) {
 const text=fs.readFileSync(file,'utf8');
 for(const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
  const target=match[1]; if(/^(https?:|#)/.test(target))continue;
  const relative=target.split('#')[0];
  assert(fs.existsSync(path.resolve(path.dirname(file),relative)),`${file}: broken link ${target}`);links++;
 }
}
const evidence={checked_sha:git('rev-parse','HEAD'),branch:git('branch','--show-current'),upstream_sha:upstream,baseline_sha:git('rev-parse','v1-baseline^{commit}'),baseline_app_identical:true,baseline_immutable:true,protected_paths_unchanged:protectedPaths,original_golden_items:fs.readFileSync('evals/golden.jsonl','utf8').trim().split(/\r?\n/).length,local_document_links_checked:links,status:'PASS'};
const output=process.argv[2]||'evals/reports/delivery-integrity.json';fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence,null,2));
