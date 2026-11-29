# INC-01 — Company boundaries in answer caches

Reproduction on the unmodified upstream SHA: `node scripts/reproduce.mjs` (INC-01 section). Ana asks `Qual o valor do vale-refeição?`, Bruno asks `qual é o valor do vale-refeição?`, Carlos repeats Ana's question. All requests go through port 8000.

Observed: Ana gets R$ 35,00 from `model`; Bruno receives the same Estrela document through `semantic_cache`; Carlos receives `exact_cache`, without another answer call. [Original evidence](../evidence/original-reproduction.json).

Cause: `app/assistant/cache.py`, `exact_key` hashes only the normalized question; `get_semantic` searches the entire table without a tenant predicate. `main.py:ask` checks these caches before tenant-filtered retrieval. The retrieval filter cannot protect responses returned earlier.

Original causal excerpts, preserved in `v1-baseline`:

```python
return hashlib.sha256(normalize(question).encode()).hexdigest()
# get_semantic SQL:
"SELECT response, 1 - (embedding <=> %s::vector) AS similarity FROM semantic_cache "
"ORDER BY embedding <=> %s::vector LIMIT 1"
```

Decision: [ADR 0001](../adr/0001-answer-caches.md). Evaluation IDs: `inc01-exact`, `inc01-semantic`; preservation controls `cache-exact-reuse`, `cache-semantic-reuse`.
