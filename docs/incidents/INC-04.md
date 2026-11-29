# INC-04 — Variable prefix defeats provider caching

Reproduction: `node scripts/reproduce.mjs` (INC-04). Reset provider, ask Daniela about the health-plan operator and collective vacation deduction; inspect `/admin/calls?last=10`.

Observed: both calls reach `answer`, both have `cached_tokens: 0`, with input around 1,640 tokens. Exact token, cost and duration observations are in [original evidence](../evidence/original-reproduction.json).

Cause: `prompt.py:system_prompt` puts an ISO timestamp with fractional seconds before the long stable MANUAL. The first differing character truncates the common prefix well before 1,024 tokens. `app/CHANGELOG.md` dates this change to August 12, consistent with the reported cost increase. This is distinct from application response caching.

Original causal excerpt (`v1-baseline`, `prompt.py:system_prompt`):

```python
now = datetime.now(BRT).isoformat()
return f"Data e hora atual: {now}\n\n{MANUAL}"
```

Decision: [ADR 0003](../adr/0003-provider-prefix.md). IDs: `inc04-prefix`, `inc06-development` (current datetime proof).
