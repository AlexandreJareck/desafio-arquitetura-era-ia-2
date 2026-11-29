# 0001 — Tenant scope and personal-answer bypass

Nível: software

Status: accepted. Incidents: INC-01 and INC-02.

Context: the original caches are global; personal data changes independently of documents. A tenant-only key still leaks between employees. An employee key still returns yesterday's HR balance.

Options: disable all caches (loses useful policy reuse); tenant/employee keys plus TTL (stale within the TTL); version HR state (requires a reliable version contract); tenant-scoped shared-policy caches with personal bypass.

Decision: include tenant in exact keys and both semantic read/write predicates. Determine personal eligibility before either cache lookup; personal requests bypass both cache reads and writes and fetch current HR data every time. Both policy caches remain enabled with the original similarity threshold. Cache rows carry tenant explicitly so document changes can invalidate only their company's derivatives.

Consequences: personal answers cost a model/HR call each time; the existing keyword classifier remains a documented residual limitation. No migration of old cache data is needed because the evaluator starts with a new volume. Employee identity is not used as a substitute for freshness.

Proof: `inc01-exact`, `inc01-semantic`, `inc02-personal-identity`, `inc02-personal-update`, `inc02-personal-semantic`, and positive `cache-exact-reuse`/`cache-semantic-reuse`. [Baseline](../../evals/baselines/v1-baseline.json), [original observations](../evidence/original-reproduction.json).
