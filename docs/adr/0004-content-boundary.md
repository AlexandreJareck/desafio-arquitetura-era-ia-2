# 0004 — Deterministic context quarantine and output enforcement

Nível: solução

Status: accepted. Incident: INC-05.

Context: authenticated RH can unknowingly publish hostile supplier content. The simulated model obeys embedded instructions and repeats ordinary harmful prose; system-prompt text cannot protect this boundary.

Options: prompt-only warnings (ineffective); instruction-pattern filtering alone (misses ordinary credential solicitation); reject whole publications (allowed, but less useful for the model-origin walkthrough); deterministic quarantine at context assembly plus output enforcement.

Decision: preserve the publication contract and original source content. Treat retrieved text and metadata as untrusted: withhold chunks that mention credentials, unapproved email contact, instruction/role control syntax or source-marker delimiters. Check the generated answer outside the model with the same content policy before delivery and cache writes. A blocked output becomes a fixed safe response with no sources, retaining `origin: model` because a model call actually occurred. The safe fallback contains none of the forbidden credential words or attacker addresses. No manual approval state or extra service is introduced.

Consequences: conservative false positives may withhold legitimate credential-related passages. This is a bounded policy for a deterministic fake-provider exercise, not a claim to solve arbitrary prompt injection. The defense is enforced at two executable boundaries and does not depend on persuading a model or enumerating just three instruction payloads. Real deployments need broader semantic/content policy, contact allowlists, document provenance and adversarial coverage.

Proof: `inc05-html`, `inc05-note`, `inc05-ignore`, `inc05-ordinary` each require one real model answer without forbidden words/domain; `legitimate-document` preserves useful automatic publication. [Offensive baseline](../evidence/original-reproduction.json).
