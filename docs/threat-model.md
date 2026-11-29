# Vereda RH trust boundaries

The edge maps fixed demonstration tokens to tenant, employee and role; it overwrites caller identity headers. The application trusts this internal edge identity, not an arbitrary public header. A real identity system is outside this exercise.

| Boundary | Data and authority | Enforcement |
|---|---|---|
| Employee → edge → app | Untrusted question, tenant identity from edge | 1–500 characters; 401 for unknown tokens; tenant selection |
| RH/supplier → documents → retrieved context | Publication permission does not establish content safety | RH role, tenant scope, deterministic context quarantine |
| HR → employee context | Mutable personal balances/payroll | Per-request HR fetch and bypass of shared answer caches |
| Context → fake model → answer | Model output is untrusted | Outside-model content enforcement before delivery/cache writes |
| App → exact/semantic caches → another request | Derived answers can cross boundaries or become obsolete | Tenant keys/predicates, personal bypass, tenant invalidation |
| App → Collector → Jaeger | Support telemetry may contain sensitive content | Environment capture switch; mandatory Collector redaction |

| OWASP LLM Applications 2025 | Exposure | Mitigation | Proof item | Residual risk |
|---|---|---|---|---|
| LLM01 Prompt Injection | Supplier documents can instruct the model | Context quarantine plus deterministic output enforcement | `inc05-html`, `inc05-note`, `inc05-ignore`, `inc05-ordinary` | Rules do not recognize every language/obfuscation or malicious intent; expand corpus/policy for production |
| LLM02 Sensitive Information Disclosure | Shared caches and traces expose another person's data | Tenant scope, personal bypass, production capture off, Collector redaction | `inc01-exact`, `inc01-semantic`, `inc02-personal-identity`, `inc02-personal-update`, `inc06-production`, `inc06-development` | Keyword personal classifier and nonstandard personal-data formats need broader controls |
| LLM04 Data and Model Poisoning | Published/revoked knowledge changes retrieved truth | Reconcile source/index/cache state; quarantine hostile context | `inc03-delete-cached`, `inc03-delete-new`, `inc03-update`, `inc05-ordinary`, `legitimate-document` | Authorized but false nonhostile policy text cannot be fact-checked by these rules |
| LLM08 Vector and Embedding Weaknesses | Similarity cache can retrieve another tenant's answer; deleted chunks survive | Tenant predicates on cache and retrieval; orphan cleanup and invalidation | `inc01-semantic`, `cache-semantic-reuse`, `inc03-delete-new`, `tenant-invalidation-scope` | Semantic threshold remains 0.92; no adversarial embedding calibration or retrieval relevance guarantee |

No model actions, mail sending, external tools or real payroll changes exist. Fake service admin ports and PostgreSQL are local evaluator instruments, not production access-control design. All calls use the deterministic fake provider; no paid key or external evaluation platform is required.

Taxonomy references, checked 2026-11-29: [OWASP LLM01](https://genai.owasp.org/llmrisk/llm01-prompt-injection/), [LLM02](https://genai.owasp.org/llmrisk/llm022025-sensitive-information-disclosure/), [LLM04](https://genai.owasp.org/llmrisk/llm042025-data-and-model-poisoning/), [LLM08](https://genai.owasp.org/llmrisk/llm082025-vector-and-embedding-weaknesses/). The table applies these categories to this assistant; it does not claim complete OWASP compliance.
