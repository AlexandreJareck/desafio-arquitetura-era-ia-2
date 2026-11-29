# INC-06 — Sensitive content in production telemetry

Reproduction: `node scripts/reproduce.mjs` (INC-06). Clear caches, ask Ana's personal vacation question, and query a fresh `vereda-assistant` trace through the Jaeger API on port 16686.

Observed: production has one `ask` span with `app.question`, `app.prompt`, and `app.answer`. The user prompt includes a CPF matching `***.***.***-**` and salary. Presence booleans, attribute names and trace ID are saved in [evidence](../evidence/original-reproduction.json); raw personal content is deliberately excluded.

Cause: `main.py:ask` captures content unconditionally, `prompt.py:employee_block` includes sensitive HR fields, and `telemetry.py:setup` exports directly to Jaeger. `config.APP_ENV` exists but does not control capture. Stage spans and GenAI usage attribution are absent.

Original causal excerpt (`v1-baseline`, `main.py:ask`), with no environment guard:

```python
span.set_attribute("app.question", question)
span.set_attribute("app.prompt", messages[1]["content"])
span.set_attribute("app.answer", answer)
```

Decision: [ADR 0005](../adr/0005-telemetry.md). IDs: `inc06-production`, `inc06-development`. Missing service/query/trace is ERROR, never a privacy PASS.
