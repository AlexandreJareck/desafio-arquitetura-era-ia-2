# INC-03 — Revocation and derived state

Reproduction: `node scripts/reproduce.mjs` (INC-03). Ask the academy amount; DELETE `/admin/documents/auxilio-academia` as RH Estrela; repeat and ask a new wording. Ask Boreal's home-office amount, publish R$ 200,00, repeat the old question.

Observed: deleted academy document disappears from the list but two orphan chunks remain. Both an old question (`exact_cache`) and a new question (`model`) still return R$ 80,00 and cite it. Home-office update continues returning R$ 150,00 from `exact_cache`. [Evidence](../evidence/original-reproduction.json).

Cause: `knowledge.py:reindex` only iterates existing documents, so deleted documents' chunks are never visited. Updated documents replace their chunks, but `main.py:publish_document` and `revoke_document` do not invalidate derived answers.

Original causal excerpt (`v1-baseline`, `knowledge.py:reindex`): `for doc_id, title, content, doc_hash in documents:` is the only cleanup path; `DELETE FROM chunks WHERE tenant_id = %s AND doc_id = %s` occurs only inside that loop. A revoked document is absent from `documents` and therefore its DELETE is unreachable. The publish route returns `knowledge.reindex(tenant_id)` directly without any cache eviction.

Decision: [ADR 0002](../adr/0002-derived-state.md). IDs: `inc03-delete-cached`, `inc03-delete-new`, `inc03-update`, `tenant-invalidation-scope`, `index-idempotence`.
