# RxJS — Structured Output (SO)

> Semantic knowledge determines meaning. Structured Output constrains representation. CSE constructs behavior.

**Workstream:** SO-01–SO-07 · **Target:** RxJS 7.8.2 / functional TypeScript  
**Date:** 2026-12-14 · **Status:** SO-01 conceptual design prepared; review pending. No provider implementation or test execution claimed.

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
- [Architecture and First Principles](docs/ARCHITECTURE.md)
- [Schema Design Principles](docs/SCHEMA-DESIGN.md)
- [SO-01–SO-07 Roadmap](docs/ROADMAP.md)

## Existing canonical contracts

- [RIM v0.1 — concurrency reference](https://github.com/hansschenker/rxjs-rim/blob/70bef22a2fbfa2f6aba8565669f21e73be13f461/spec/rim.schema.json)
- [RIM v0.2 — linear workflow](https://github.com/hansschenker/rxjs-rim/blob/70bef22a2fbfa2f6aba8565669f21e73be13f461/spec/linear-workflow.schema.json)
- [DoubleNumbers canonical example](https://github.com/hansschenker/rxjs-rim/blob/70bef22a2fbfa2f6aba8565669f21e73be13f461/examples/double-numbers.linear.rim.json)

These are separate bounded profiles, not one universal model. SO-02 will audit and formally pin supported revisions, derive provider representations and specify local validation. The links above identify the revisions inspected during SO-01, not a completed compatibility audit.

## Ecosystem

[Knowledge Web](https://github.com/hansschenker/rxjs-knowledge-web) · [CSE Plan](https://github.com/hansschenker/rxjs-cse-plan) · [CSE](https://github.com/hansschenker/rxjs-cse) · [CF](https://github.com/hansschenker/rxjs-cf) · [Vocabulary](https://github.com/hansschenker/rxjs-vocabulary) · [RKU](https://github.com/hansschenker/rxjs-rku) · [RAG](https://github.com/hansschenker/rxjs-rag) · [RIM](https://github.com/hansschenker/rxjs-rim) · [RIL](https://github.com/hansschenker/rxjs-ril) · [Semantic Topology](https://github.com/hansschenker/rxjs-semantic-topology)

**Non-goals:** independent vocabulary, competing canonical schema, another DSL, LLM-to-operator-chain generator, automatic subscription, execution of model-generated code, or treating schema conformance as semantic correctness.
