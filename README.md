# RxJS — Structured Output (SO)

> Semantic knowledge determines meaning. Structured Output constrains representation. CSE constructs behavior.

**Workstream:** SO-01–SO-07 · **Target:** RxJS 7.8.2 / functional TypeScript  
**Date:** 2026-12-14 · **Status:** SO-01–SO-07 implemented and verified for the bounded prototype (340/340 tests; 32/32 synthetic benchmark trials; 4/4 independent construction fixtures). Live provider and production authorization remain pending.

Created by **Hans Schenker with ChatGPT (OpenAI)**, contributing interpretation architecture, schema boundaries and verification design.

## Mission

Transform authored reactive intentions into inspectable, schema-constrained semantic candidates. Use existing Conceptual Foundations (CF), Operator Knowledge (OP), Reactive Knowledge Units (RKUs), vocabulary and typed infrastructure to resolve those candidates into the canonical Reactive Intention Model (RIM). Construct verified workflows only from accepted supported intentions.

This is the selected destination for the SO workstream, following completion of OP-01–OP-22. The earlier [SO-01 design](https://github.com/hansschenker/rxjs-structured-output/tree/379c20559444a7e06136b3362ccfdf402b911aa2) is the conceptual baseline; the original repository remains unchanged. The [CSE proposal, ADR-012](https://github.com/hansschenker/rxjs-cse-plan/blob/cb05b12ec0bde54d07598e6b0626df620ac2f510/README.md) remains the architectural integration reference. This repository does not replace RIM, RIL or the construction runtime.

```mermaid
flowchart TD
    I[Human intention / Reactive BDD] --> U[Schema-constrained interpretation]
    K[CF / OP / vocabulary / RKU] --> U
    S[Versioned provider schema] --> U
    U --> C[Semantic candidate + evidence + diagnostics]
    C --> V[Typed RIL / normalization / evidence-based resolution]
    V -->|Unresolved| Q[Clarify / review / reject]
    Q --> I
    V -->|Accepted| R[Canonical RIM]
    R --> P[Construction Grammar / Pipeline Plan]
    P --> W[Lazy RxJS 7.8.2 workflow]
    W --> T[Independent verification]
    T --> X[Explicit connection / effects]
```

For a supported profile the candidate may directly resemble a canonical RIM instance, but still requires local decoding, normalization and evidence-based resolution. The diagram shows responsibilities, not a newly mandated internal ordering of RIL and RIM.

## Documents

- [SO-01 — Conceptual Foundations](docs/SO-01.md)
- [SO-02 — Schema Contract](docs/SO-02.md) · [Verification](evidence/SO-02.json)
- [SO-03 — OpenAI Adapter](docs/SO-03.md) · [Verification](evidence/SO-03.json)
- [SO-04 — Semantic Knowledge Integration](docs/SO-04.md) · [Knowledge pins](knowledge/pins.json) · [Verification](evidence/SO-04.json)
- [SO-05 — Interpretation Benchmark](docs/SO-05.md) · [Predeclared cases](benchmarks/suite.json) · [Verification](evidence/SO-05.json)
- [SO-06 — Semantic Diagnostics](docs/SO-06.md) · [Review fixture](fixtures/double-numbers.review.json) · [Verification](evidence/SO-06.json)
- [SO-07 — CSE Integration](docs/SO-07.md) · [Construction pins](spec/construction-pins.json) · [Verification](evidence/SO-07.json)
- [Architecture and First Principles](docs/ARCHITECTURE.md)
- [Schema Design Principles](docs/SCHEMA-DESIGN.md)
- [SO-01–SO-07 Roadmap](docs/ROADMAP.md)

## Existing canonical contracts

- [RIM v0.1 — concurrency reference](https://github.com/hansschenker/rxjs-rim/blob/70bef22a2fbfa2f6aba8565669f21e73be13f461/spec/rim.schema.json)
- [RIM v0.2 — linear workflow](https://github.com/hansschenker/rxjs-rim/blob/70bef22a2fbfa2f6aba8565669f21e73be13f461/spec/linear-workflow.schema.json)
- [DoubleNumbers canonical example](https://github.com/hansschenker/rxjs-rim/blob/70bef22a2fbfa2f6aba8565669f21e73be13f461/examples/double-numbers.linear.rim.json)

These are separate bounded profiles, not one universal model. SO-02 audits both profiles and implements the linear-workflow contract only. See [pins](spec/pins.json), the generated [wire schema](spec/linear-workflow.wire.schema.json), and [DoubleNumbers fixtures](fixtures/). The SO-03 adapter uses this schema; live provider admission remains opt-in.

## Ecosystem

[Knowledge Web](https://github.com/hansschenker/rxjs-knowledge-web) · [CSE Plan](https://github.com/hansschenker/rxjs-cse-plan) · [CSE](https://github.com/hansschenker/rxjs-cse) · [CF](https://github.com/hansschenker/rxjs-cf) · [Vocabulary](https://github.com/hansschenker/rxjs-vocabulary) · [RKU](https://github.com/hansschenker/rxjs-rku) · [RAG](https://github.com/hansschenker/rxjs-rag) · [RIM](https://github.com/hansschenker/rxjs-rim) · [RIL](https://github.com/hansschenker/rxjs-ril) · [Semantic Topology](https://github.com/hansschenker/rxjs-semantic-topology)

**Non-goals:** independent vocabulary, competing canonical schema, another DSL, LLM-to-operator-chain generator, automatic subscription, execution of model-generated code, or treating schema conformance as semantic correctness.

## Local verification

Node.js 22.13+, TypeScript 5.8.3 and RxJS 7.8.2. Mocked checks do not need an API key.

```sh
npm install
npm run generate
npm run verify
# Optional independent JSON Schema check (Python):
python -m pip install -r requirements-dev.txt
python scripts/verify-jsonschema.py
```

The adapter is on-demand and independent per subscription. `npm run verify:provider` checks the HTTP/contract boundary without RxJS when TypeScript is already installed. See [SO-03](docs/SO-03.md) for the full lifecycle verification and opt-in live request. The SO-07 prototype separately exposes a verified lazy numeric workflow; only explicit business subscription executes it. Run `npm run demo:construction` for the synthetic end-to-end example.
