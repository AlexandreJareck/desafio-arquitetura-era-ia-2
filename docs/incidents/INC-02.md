# INC-02 — Personal answers and freshness

Reproduction: `node scripts/reproduce.mjs` (INC-02). Ana and Carlos ask `Quantos dias de férias eu tenho?`; PATCH Carlos at `http://localhost:8091/admin/tenants/estrela/employees/E002` with `{"vacation_days":5}`, then ask again.

Observed: Ana receives 18 days from the model; Carlos receives 18 days from `exact_cache`, both before and after the update, although his source-of-truth balances are 7 and 5. [Evidence](../evidence/original-reproduction.json).

Cause: `main.py:ask` reads both caches before `hr.is_personal` and unconditionally writes both after generation. `cache.py` knows neither employee nor mutable HR state. Adding employee identity alone would leave stale answers after PATCH.

Original causal excerpt in `main.py:ask`, preserved in `v1-baseline`, after response generation:

```python
cache.put_exact(question, response)
cache.put_semantic(question, embedding, response)
```

Decision: [ADR 0001](../adr/0001-answer-caches.md). Evaluation IDs: `inc02-personal-identity`, `inc02-personal-update`, `inc02-personal-semantic`.
