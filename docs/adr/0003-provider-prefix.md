# 0003 — Stable manual before per-call datetime

Nível: software

Status: accepted. Incident: INC-04.

Context: the August datetime feature changed the beginning of every serialized provider input, destroying prefix reuse while all requests stayed successful.

Options: remove datetime (breaks product contract); round/cache datetime (not current on every call); put the stable manual first and current datetime afterward.

Decision: keep the existing MANUAL verbatim as the first system content, followed by the newly computed ISO datetime on every call. Tenant/question/context remain after the stable prefix. The provider and its five-minute/1,024-token rules remain unchanged.

Consequences: input after the timestamp remains variable, but the long shared prefix is discounted. Application answer-cache hits remain separate from provider prompt-cache hits.

Proof: `inc04-prefix` requires two actual answer calls, at least 1,024 cached input tokens on the second, and lower cost/duration; `inc06-development` checks current datetime in all four personal model calls. [Baseline zero-token observations](../evidence/original-reproduction.json).
