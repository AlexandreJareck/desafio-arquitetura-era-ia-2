# 0005 — Environment capture and Collector privacy boundary

Nível: solução

Status: accepted. Incident: INC-06.

Context: production exports personal prompt content directly to Jaeger, while support needs inspectable messages in development. Single-span traces hide the responsible stage.

Options: disable tracing (loses support evidence); application redaction only (future accidental capture bypasses it); central environment capture plus independent Collector redaction.

Decision: app exports only OTLP HTTP to `otel-collector`, which exports to the existing Jaeger. One `CAPTURE_CONTENT` flag derived from APP_ENV controls all application content attributes. Production captures no content; development records system and user messages, including each call's current datetime. Add cache, retrieval and model spans under ask, root tenant/origin, and GenAI model/input/output/cache-read token attributes. Collector transform redacts CPF patterns and Brazilian monetary values in span, resource and event attributes before export. Processor errors propagate instead of exporting unredacted data.

Consequences: the Collector is the final privacy boundary; redaction can hide nonsalary monetary amounts in development traces, deliberately preferring confidentiality. No raw traces containing payroll are committed as evidence. Format variants outside this bounded policy remain a residual risk. The new Collector is required by the challenge, and no additional service is added.

Proof: `inc06-production` and `inc06-development` require four fresh model traces, stage/GenAI/root attributes, correct capture behavior, current datetime in development, and absence of CPF/four official salary strings in recent Jaeger history. Missing backend or fresh trace is ERROR. [Original evidence](../evidence/original-reproduction.json).
