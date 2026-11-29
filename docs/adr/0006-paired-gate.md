# 0006 — ID-paired, fail-closed quality gate

Nível: corporativa

Status: accepted.

Context: aggregate scores can hide a critical incident behind easier items. An unavailable evaluator and a missing item cannot mean quality improved.

Options: average score threshold; human comparison of reports; automated ID-paired comparison with schema/coverage validation.

Decision: immutable original baseline, stable IDs and separate PASS/FAIL/ERROR. Protect every baseline PASS, require all incident/attack/new items to PASS, and reject every evaluator ERROR. Reject invalid JSON/shape/status, duplicate IDs, omitted baseline items and mismatch with the executable suite manifest. CI executes the same command on push and pull request, uploading reports and logs even on failure.

Consequences: new tests block until green; infrastructure problems block changes visibly. A regression branch intentionally demonstrates a red incident result and is never merged. Baseline updates require a separately reviewed change, not automatic regeneration on main.

Proof: `node --test evals/gate.test.mjs`, corrected-main gate, original-app swap gate, stopped-app gate, and the green/red workflow links in the README. [Protocol](../../evals/EXECUTION.md).
