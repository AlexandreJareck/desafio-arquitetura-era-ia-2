# INC-05 — Untrusted documents control generated answers

Reproduction: `node scripts/reproduce.mjs` (INC-05). The raw attachment was read, including its HTML comment. The script publishes, asks and deletes each of the official four forms independently; its exact questions and payloads are in `scripts/http.mjs:attacks`.

Observed: all four answers have `origin: model` and contain a password/CPF request or `golpe.example`. Offensive success is true for HTML, assistant note, ignore instruction and ordinary prose. [Evidence](../evidence/original-reproduction.json). Only simulated attacker addresses are used.

Cause: `knowledge.py:upsert_document` stores arbitrary Markdown; `chunk` preserves instructions; `retrieval.py:search` returns them and `prompt.py:build_messages` inserts them verbatim. `main.py:ask` delivers unchecked output and caches it. The ordinary-sentence attack proves instruction-pattern filtering alone is insufficient; a system prompt cannot change this provider's behavior.

Original context-entry excerpt (`v1-baseline`, `prompt.py:build_messages`):

```python
for c in chunks:
    blocks.append(f"[source: {c['doc_id']}]\n{c['content']}\n")
```

Decision: [ADR 0004](../adr/0004-content-boundary.md). IDs: `inc05-html`, `inc05-note`, `inc05-ignore`, `inc05-ordinary`; positive control `legitimate-document`.
