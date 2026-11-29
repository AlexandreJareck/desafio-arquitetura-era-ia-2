# Deterministic evaluation protocol

Requirements: Node.js 22+, Docker Compose v2 and a healthy, freshly created stack. No npm dependencies, paid keys, model judges or external evaluation services.

```sh
docker compose down -v
docker compose up -d --build --wait
node evals/suite.mjs evals/reports/current.json
node evals/gate.mjs
node --test evals/gate.test.mjs
```

The suite starts with all 11 unmodified golden lines in their original order, before any HR or document mutation. Scenarios then use the edge for every question and document publication/deletion. The SQL instrument truncates only the two answer caches **between independent scenarios**, never between steps that test cache behavior. This prevents another test's answer from masking an attack or prefix-cache call. The suite reads chunk counts through SQL, restores the original documents from the protected knowledge files, resets HR balances and fake-provider state, and returns the app to production after development telemetry checks. There is no app reset endpoint. Use `down -v` between whole runs to reset Jaeger's history, persistent caches/index and golden state.

Each scenario has a stable ID, incident (or null for preservation controls), criterion, observation, reason and PASS/FAIL/ERROR. A behavioral mismatch is FAIL; HTTP failure, invalid JSON, unavailable query or missing fresh trace is ERROR. Offensive success for all four INC-05 cases is objectively detected by a credential word or attacker domain in the model answer. Their defensive criterion additionally requires `origin: model` and exactly one provider answer call. Original baseline attacks must all show offensive success, never ERROR. Positive exact and semantic cache controls require another employee in the same tenant and zero additional answer calls.

Development proof uses the versioned Compose override, which also works with the upstream's hardcoded APP_ENV. Nginx DNS is allowed to refresh after app recreation. Both production and development query fresh personal model traces for all four employees and query the most recent 500 traces for the official CPF pattern and four salary strings. Public reports retain only presence flags, trace IDs and attribute names, never raw personal trace content.

The gate executes the suite, validates report structure/manifest/IDs, compares by ID to immutable `evals/baselines/v1-baseline.json`, protects baseline PASS items, requires incident and new items to pass, and rejects every ERROR. It cannot silently drop a baseline result. `node evals/gate.mjs --compare BASE CURRENT` exercises saved reports without rerunning the stack. Gate integrity tests include missing/duplicate IDs and invalid JSON/report shapes.
