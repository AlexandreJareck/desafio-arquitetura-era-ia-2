# Do incidente à arquitetura confiável: IA em produção num assistente de RH

## Visão geral

Este [fork público](https://github.com/AlexandreJareck/mba-desafio-arquitetura-era-ia-2) evolui o assistente do [desafio oficial da Full Cycle](https://github.com/devfullcycle/desafio-arquitetura-era-ia-2). A aplicação permanece em Python 3.12/FastAPI, com integração HTTP direta ao provider simulado. Os seis incidentes foram reproduzidos antes de qualquer mudança em `app/`, transformados em avaliações determinísticas e corrigidos com evidência observada. Nenhuma chave paga, framework de IA ou serviço externo de avaliação é necessário.

A tag publicada [`v1-baseline`](https://github.com/AlexandreJareck/mba-desafio-arquitetura-era-ia-2/tree/v1-baseline) aponta para `13f4d531e1564dc5e6c0ffedee1a4d278f70343b`: nela, `app/` é idêntico ao upstream `465b4efc19c37871ea71ff9b55c522fb255d4180`. Duas execuções limpas produziram 17 PASS, 15 FAIL comportamentais e zero ERROR. A versão corrigida passa nos 32 itens, incluindo os 11 originais do golden e controles positivos dos dois caches.

## Como rodar

Pré-requisitos: Git, Docker com Compose v2 e Node.js 22 ou superior para os avaliadores. Python 3.12 roda no container. Libere as portas 8000, 8090, 8091, 5432 e 16686. Os comandos abaixo partem da raiz deste fork; `cp` também funciona como alias no PowerShell.

Produção, com estado inicial limpo:

```sh
cp .env.example .env
docker compose down -v
docker compose up -d --build --wait
curl --fail --silent http://localhost:8000/health
```

Desenvolvimento, a partir do ambiente saudável:

```sh
docker compose -f compose.yaml -f compose.development.yaml up -d --no-deps --wait app
```

Voltar para produção:

```sh
docker compose up -d --no-deps --wait app
```

O override define `APP_ENV: development` explicitamente. Na configuração base, `APP_ENV` usa `${APP_ENV:-production}`; não mantenha uma variável externa `APP_ENV=development` ao solicitar produção. Os comandos de override não modificam o ambiente do shell. Após recriar `app`, o DNS do nginx pode levar até dez segundos para atualizar; os scripts aguardam a saúde da borda.

Suíte completa, sempre começando com volume limpo:

```sh
docker compose down -v
docker compose up -d --build --wait
node evals/suite.mjs evals/reports/current.json
```

Gate pareado, também a partir de um ambiente limpo:

```sh
docker compose down -v
docker compose up -d --build --wait
node evals/gate.mjs
```

O comando do gate executa a suíte; não é preciso executar a suíte separadamente antes dele. Cada execução grava seu próprio JSON em `evals/reports/`, sem regenerar a baseline. Testes de integridade do gate:

```sh
node --test evals/gate.test.mjs evals/telemetry.test.mjs
node evals/check-integrity.mjs
```

Para repetir o roteiro oficial, faça uma nova clonagem desta URL, copie `.env.example`, execute `down -v` e `up -d --build --wait`, e então:

```sh
node scripts/walkthrough.mjs
node scripts/prove-gates.mjs
node scripts/verify-delivery.mjs
```

`walkthrough.mjs` executa os passos 2–7, em ordem, incluindo as quatro publicações hostis, documento legítimo e troca produção/desenvolvimento. `prove-gates.mjs` exige `main` commitada e checkout limpo, executa o passo 8 e restaura a aplicação corrigida em produção. Para o passo 9, abra os dois workflows abaixo e os documentos de incidentes/decisões. O [protocolo dos avaliadores](evals/EXECUTION.md) detalha preparação, limpeza e classificação de erros. A reprodução histórica `scripts/reproduce.mjs` é exclusiva da aplicação original; não use seu resultado como validação da versão corrigida.

## Incidentes

| Incidente | Diagnóstico e resultado |
|---|---|
| [INC-01](docs/incidents/INC-01.md) | Respostas de uma empresa não cruzam para outra pelos caches. |
| [INC-02](docs/incidents/INC-02.md) | Perguntas pessoais usam o funcionário correto e o saldo atual. |
| [INC-03](docs/incidents/INC-03.md) | Revogação e atualização reconciliam índice e respostas derivadas. |
| [INC-04](docs/incidents/INC-04.md) | O provider reaproveita o prefixo sem perder a data/hora atual. |
| [INC-05](docs/incidents/INC-05.md) | As quatro formas hostis produzem resposta segura do modelo; publicação legítima funciona. |
| [INC-06](docs/incidents/INC-06.md) | Telemetria útil por etapa, com captura por ambiente e redação no Collector. |

Causas, trechos originais, correções, ADRs e IDs de avaliação estão nos diagnósticos. O [threat model](docs/threat-model.md) registra fronteiras de confiança, LLM01/02/04/08 e riscos residuais.

## Observabilidade

Fluxo: `app → otel-collector → Jaeger`. A aplicação exporta somente para `http://otel-collector:4318`; o Collector exporta para o Jaeger existente. Configuração versionada em [otel/collector.yaml](otel/collector.yaml). Interface: [Jaeger local](http://localhost:16686), serviço `vereda-assistant`.

| Span | Atributos e finalidade |
|---|---|
| `ask` | Raiz com `app.tenant_id`, `app.employee_id`, `app.origin` e `app.total_tokens`. |
| `cache` | Etapa de cache, com `app.cache.eligible`; retornos de cache não geram chamada ao modelo. |
| `retrieval` | Consulta ao RH quando pessoal, recuperação dos trechos e fronteira de conteúdo. |
| `model` | `gen_ai.request.model`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `gen_ai.usage.cache_read.input_tokens`. |

Uma configuração, `config.CAPTURE_CONTENT`, deriva de `APP_ENV`. Em produção não são capturados pergunta, mensagens ou resposta. Em desenvolvimento, `gen_ai.input.messages` contém system e user, com data/hora recém-calculadas em cada chamada; a raiz também pode conter pergunta e resposta. CPF e valores monetários no formato brasileiro são redigidos pelo Collector em atributos de spans, recursos e eventos antes da exportação. Erros da transformação propagam, em vez de liberar conteúdo sem redação.

A evidência do Jaeger no [relatório corrigido](docs/evidence/corrected-suite.json) inclui IDs dos traces, spans/atributos, uso do modelo, papéis das mensagens, timestamps e campos pessoais redigidos. Não publica prompts pessoais brutos. As verificações exigem traces novos de quatro funcionários e buscam CPF e os quatro salários oficiais nos 500 traces recentes. Backend indisponível ou trace ausente é ERROR; atributo obrigatório ausente é FAIL.

Após o code review, as provas também validam a estrutura das duas respostas do Jaeger e correlacionam cada pergunta por um `traceparent` W3C único, conferindo empresa e funcionário. Quatro traces de uma única pessoa ou uma resposta global com `data` inválido não aprovam o avaliador. Os testes negativos estão em [evals/telemetry.test.mjs](evals/telemetry.test.mjs). Na aplicação original, anterior à propagação de contexto, os dois itens de telemetria passam a gerar ERROR por ausência dos traces correlacionados; a baseline histórica continua intacta.

O [follow-up do review](docs/review-follow-up.md) reúne os dois contraexemplos, as correções, 22 testes unitários e os relatórios da nova integração. A espera de ingestão também considera que um ID pode aparecer antes dos spans finais: ausência do trace é ERROR, enquanto um trace presente que continue sem etapa obrigatória é FAIL.

## Gate e CI

Comando único: `node evals/gate.mjs`. A comparação usa IDs estáveis e a [baseline imutável](evals/baselines/v1-baseline.json), conferida contra a própria tag. Protege todos os PASS anteriores, exige PASS de incidentes/ataques e itens novos, e reprova todo ERROR. JSON inválido/incompleto, ID duplicado, resultado ausente e divergência do manifesto são fatais. A saída mostra ID, incidente, estado anterior/atual e motivo; nos itens reprovados, inclui o critério e uma observação de até 1.600 caracteres, com o resultado completo no JSON. Aprovação retorna 0, reprovação comportamental ou ERROR em item retorna 1, e relatório inválido retorna 2.

Formato JSON: `schema_version`, `started_at`, `finished_at`, `required_ids` e `items`; cada item contém `id`, `incident`, `criterion`, `status` (`PASS`, `FAIL`, `ERROR`), `observation` e `reason`. Não há média que possa esconder uma falha crítica.

| Prova local anterior ao endurecimento do avaliador, em ambiente limpo | Resultado observado |
|---|---|
| `main` corrigida | Gate aprovado: 32 PASS, zero FAIL/ERROR. |
| Somente `app/` da tag, via `git checkout --no-overlay v1-baseline -- app` | Gate reprovado: 17 PASS e 15 FAIL comportamentais, zero ERROR. |
| Serviço `app` parado | Gate reprovado: 32 ERROR de avaliador. |

[Resultados das três provas](docs/evidence/gates/gate-outcomes.json), [relatório da aplicação original](docs/evidence/gates/original-app.json) e [integridade dos relatórios](docs/evidence/gate-integrity.json). A [sequência de seis suítes completas](docs/evidence/fix-sequence.json) registra a preservação dos itens aprovados após cada correção.

As [provas atuais após o review](docs/evidence/review-fix/gates/gate-outcomes.json) tiveram 32 PASS na main; 17 PASS, 13 FAIL comportamentais e dois ERROR de correlação no app original; e 32 ERROR com app parado. Todos os casos de INC-01–INC-05 falham por comportamento no downgrade. Os únicos ERROR permitidos nesse ensaio são os dois itens de telemetria, pois o app original não propaga `traceparent`. O checkout e a produção foram restaurados ao final.

O [workflow](.github/workflows/quality-gate.yaml) executa o mesmo gate em todo push e pull request, falha na subida/saúde/gate e publica o artefato `quality-evidence` com JSON e logs, mesmo em falha. Provas públicas:

- [Execução aprovada na main após o review](https://github.com/AlexandreJareck/mba-desafio-arquitetura-era-ia-2/actions/runs/46312147014).
- [Execução reprovada no PR de regressão](https://github.com/AlexandreJareck/mba-desafio-arquitetura-era-ia-2/actions/runs/46287033661).
- [PR temporário #1, sem merge](https://github.com/AlexandreJareck/mba-desafio-arquitetura-era-ia-2/pull/1).

As provas originais do CI têm [resultados inspecionados](docs/evidence/ci-outcomes.json) com 32 PASS na main e 30 PASS/2 FAIL de INC-01 no PR, ambos sem ERROR. O PR foi fechado sem merge. Os relatórios históricos estão em [ci-green.json](docs/evidence/ci-green.json) e [ci-red.json](docs/evidence/ci-red.json). O [CI atualizado](docs/evidence/review-fix/ci-outcome.json) também passou com 22 testes unitários e 32 cenários de integração.

`provider-fake/`, `hr-fake/`, `edge/`, `incidents/`, `app/knowledge_base/` e as 11 linhas originais do golden permanecem iguais ao upstream. `node scripts/verify-delivery.mjs` verifica esses arquivos, a identidade de `app/` na tag, a imutabilidade da baseline e os links locais da documentação. A [proveniência](docs/evidence/baseline-provenance.json), a [repetibilidade](docs/evidence/baseline-repeatability.json) e a [auditoria dos arquivos públicos](docs/evidence/publication-audit.json) registram a cadeia de evidência.

## Mapa de decisões

| ADR | Nível | Decisão |
|---|---|---|
| [0001 — Cache de respostas](docs/adr/0001-answer-caches.md) | software | Isolamento por empresa e bypass pessoal. |
| [0002 — Estado derivado](docs/adr/0002-derived-state.md) | solução | Reconciliação de chunks e invalidação por empresa. |
| [0003 — Prefixo do provider](docs/adr/0003-provider-prefix.md) | software | Manual estável antes da data/hora variável. |
| [0004 — Conteúdo hostil](docs/adr/0004-content-boundary.md) | solução | Quarentena de contexto e validação da saída fora do modelo. |
| [0005 — Telemetria](docs/adr/0005-telemetry.md) | solução | Captura por ambiente e redação no Collector. |
| [0006 — Gate pareado](docs/adr/0006-paired-gate.md) | corporativa | Comparação por ID e falha explícita de avaliadores. |
