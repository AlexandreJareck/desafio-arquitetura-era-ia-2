# 0002 — Reconcile chunks and invalidate tenant derivatives

Nível: solução

Status: accepted. Incident: INC-03.

Context: deleting the source row leaves orphan chunks and already-generated answers. Updating replaces chunks but not caches. All three representations must follow the published knowledge state.

Options: global cache eviction and full reembedding; per-source dependency tracking for every answer; tenant-scoped invalidation with hash-based incremental reindexing.

Decision: reindex explicitly deletes tenant chunks whose document no longer exists; changed documents replace their chunks using their content hash; unchanged documents retain their chunks. Successful publish/delete invalidates both answer-cache tables only for that tenant. A nonexistent delete remains 404 and does not publish a state change.

Consequences: a small edit invalidates all policy answers in the company, trading temporary cost for an auditable freshness boundary. Other companies retain useful answers. Concurrent publication/query linearizability is outside the challenge's scope; a production system would need a publication transaction or generation identifiers across index and caches.

Proof: `inc03-delete-cached`, `inc03-delete-new`, `inc03-update`, `tenant-invalidation-scope`, `index-idempotence`. [Original orphan/cache evidence](../evidence/original-reproduction.json).
