# Follow-up — telemetry evaluator review

The review of commit `2ffddb66fcf045c5cb86b640e6be9485f7ecb332` reproduced two evaluator false positives: a non-array global Jaeger result and four unrelated Ana traces could both pass. [Historical negative probes](evidence/review-fix/before-probes.json) record those results. They were isolated fixtures, not evidence of a live personal-data leak.

## Corrections

- Both Jaeger queries validate the envelope, backend errors, trace IDs, spans and tags, rejecting invalid/duplicate data. Invalid responses are evaluator ERROR.
- Each employee request sends a unique W3C `traceparent`. The app preserves it in OpenTelemetry, while routes and response fields stay unchanged. The evaluator requires each exact trace ID and its expected tenant/employee. Missing correlated traces are ERROR; a retrieved trace with incorrect identity is FAIL.
- The integration test exposed incremental Jaeger ingestion: a trace ID may appear before its final spans. A bounded poll waits for the required stages. After the deadline, a present trace missing stages is FAIL, while an absent correlated trace is ERROR.
- The original baseline app has no context propagation. Its INC-01–INC-05 cases must still fail behaviorally in the downgrade proof; only the two INC-06 items may have missing-trace ERROR. The original tag and baseline JSON are not regenerated.

## Verification

`node --test evals/gate.test.mjs evals/telemetry.test.mjs` runs 22 tests, including the reported false positives, wrong tenant/employee, missing individual traces despite background traffic, malformed fresh/global payloads, duplicate IDs, partial ingestion and valid production/development controls. The tests exercise the same exported evaluator used in integration through stubbed external I/O. [Unit test output](evidence/review-fix/unit-tests.txt).

The complete clean-stack gate passed all 32 scenarios with correlated identities in both environments. [Local integration report](evidence/review-fix/local-gate.json). Historical reports elsewhere in `docs/evidence/` retain their original checker version and outcomes.

The [three updated gate proofs](evidence/review-fix/gates/gate-outcomes.json) passed: corrected main had 32 PASS; the original app had 17 PASS, 13 behavioral FAIL for INC-01–INC-05 and two missing-correlation ERROR for INC-06; app stopped had 32 ERROR. Main and production were restored with a clean checkout. [Downgrade report](evidence/review-fix/gates/original-app.json).

[CI for the correction](https://github.com/AlexandreJareck/mba-desafio-arquitetura-era-ia-2/actions/runs/46312147014) passed the 22 unit tests and the 32 integration cases. [CI report](evidence/review-fix/ci.json) and [run metadata](evidence/review-fix/ci-outcome.json). The original tag, baseline and protected upstream files remain unchanged.
