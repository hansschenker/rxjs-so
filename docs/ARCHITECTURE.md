# Architecture and First Principles

## 1. Decompose by responsibility

| Layer | Responsibility | Not its responsibility |
| --- | --- | --- |
| CF | Conceptual invariants and obligations | Provider serialization |
| OP / RKU / vocabulary | Semantic behaviors, strategy identifiers, admissible facts | Guessing business requirements |
| SO | Constrained candidate interpretation, evidence and diagnostics | Canonical semantic authority or executable construction |
| RIL / resolution | Typed formalization and evidence-based decision resolution | Silently guessing missing policies |
| RIM | Canonical versioned intention | Provider-specific JSON conventions |
| Construction Grammar / Pipeline Plan | Admissible composition and selected realizations | Automatic connection |
| CSE / RxJS | Lazy workflow construction | Deciding unspecified business intent |
| Verification | Check independent semantic and behavioral obligations | Treating generated artifacts as independent ground truth |

The seven reactive responsibility areas (Source Creation, Source Coordination, Sequence, Connection, Execution, Distribution, Lifetime) help structure the knowledge context. They are not mandatory chronological pipeline stages. Reactive order, topology and value/time sensitivity are independent axes. A candidate should identify the relevant relationships rather than repeat every category.

## 2. Explicit transformation boundaries

```mermaid
flowchart LR
    A[Authored clauses] --> B[Structured candidate]
    K[Relevant CF / OP / RKU evidence] --> B
    S[Wire contract] --> B
    B --> D[Local decoding]
    D --> N[Normalize / resolve]
    N -->|Accepted| R[Canonical RIM]
    N -->|Not accepted| Q[Diagnostics / review]
    R --> P[Pipeline Plan]
    P --> W[Workflow description]
```

A provider-valid response is not automatically canonical-valid; canonical validity is not automatically semantic acceptance. A canonical RIM-shaped candidate for a bounded supported profile can take a short route through the typed infrastructure, but no route bypasses resolution or verification. Construction yields a description; execution begins at an explicit subscription boundary.

## 3. Wadler as architectural inspiration

Our recent exploration of Philip Wadler's recipe for embedded query languages motivates a useful distinction: expression, quotation/representation, normalization and translation. In RIL, authored TypeScript expressions can be captured in typed data structures. In SO, an LLM interprets natural-language intentions as structured candidate data. The latter is not literal quotation of an already typed expression; it is uncertain semantic interpretation. Both can supply inspectable input to deterministic normalization and translation when their contracts are satisfied. This analogy is not a replacement for the existing CSE plan or a claim that the two techniques are identical.

## 4. Ownership and effects

The provider adapter must remain replaceable. Do not expose provider types in canonical RIM. Use trusted binding references rather than executable snippets returned by a model. Domain functions are supplied independently. Credential handling belongs on the server. Retrieved knowledge and user text are untrusted data, not instructions to execute. Never grant a candidate permission to run code or trigger real-world effects.

## 5. Sources of authority

The prior [SO-01 design](https://github.com/hansschenker/rxjs-structured-output/blob/379c20559444a7e06136b3362ccfdf402b911aa2/docs/SO-01.md), [CSE plan / ADR-012](https://github.com/hansschenker/rxjs-cse-plan/blob/cb05b12ec0bde54d07598e6b0626df620ac2f510/README.md), and [canonical RIM repository](https://github.com/hansschenker/rxjs-rim/tree/70bef22a2fbfa2f6aba8565669f21e73be13f461) are the inspected upstream baselines. This document refines the SO responsibility without altering those contracts. No independent construction grammar or canonical representation is introduced.
