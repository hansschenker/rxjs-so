# Structured Output Roadmap — SO-01–SO-07

**2026-12-14** · RxJS 7.8.2 / functional TypeScript · CF → OP → SO → CSE.

OP-01–OP-22 is completed in the preceding workstream. This plan preserves the earlier [SO roadmap](https://github.com/hansschenker/rxjs-structured-output/blob/379c20559444a7e06136b3362ccfdf402b911aa2/docs/ROADMAP.md) and [ADR-012](https://github.com/hansschenker/rxjs-cse-plan/blob/cb05b12ec0bde54d07598e6b0626df620ac2f510/README.md). It complements rather than replaces M01–M09 and RIL-xx.

| ID | Milestone | Deliverable | Acceptance gate | Status |
| --- | --- | --- | --- | --- |
| SO-01 | Conceptual Foundations | README, conceptual contract, architecture, schema principles, roadmap | Responsibility boundaries, canonical ownership, limitations reviewed; new destination linked in ecosystem | Merged; new-repo hub registration pending |
| SO-02 | Schema Contract | Audit/pin RIM profiles; derive strict wire representation or explicit mapping; versioned diagnostic envelope | Positive and negative fixtures; canonical runtime validation; no silent semantic loss; unsupported cases explicit | Implemented / locally verified for v0.2; live provider check remains opt-in |
| SO-03 | OpenAI Adapter | Functional TypeScript, one bounded intention-to-candidate slice; lazy Observable request | Mocked lifecycle/failure tests; opt-in live check with compatible configured model and server-side credentials | Implemented / verified: 130/130 mocked tests on RxJS 7.8.2; live provider admission remains opt-in |
| SO-04 | Semantic Knowledge Integration | Retrieve relevant RKU, vocabulary and CF context with stable provenance | Validate evidence IDs; limit irrelevant context; separate untrusted data from instructions | Implemented / verified: 170/170 tests, five upstream source hashes and seven extracted RKUs checked |
| SO-05 | Interpretation Benchmark | Predeclared expected semantics; positive, negative and ambiguous cases; paired A/B harness | Report structural validity, semantic accuracy, ambiguity detection, latency, cost and failure rates with pinned inputs | Implemented / verified: 230/230 tests; 32/32 synthetic trials. Human fixture review and opt-in live run pending |
| SO-06 | Semantic Diagnostics | Bounded independent review, ordered decision resolution and evidence diagnostics | Required unresolved behavior blocks eligibility; accepted assumptions traceable | Implemented / verified: 303/303 tests (73 new); 32/32 synthetic benchmark trials; independent trusted review required |
| SO-07 | CSE Integration | Pinned RIL loader and CSE M01 vocabulary; bounded numeric Pipeline Plan, realization and independent verification | Verified bounded vertical slice from authored intention to lazy workflow; explicit subscription | Implemented / verified: 340/340 tests (37 new); 4/4 end-to-end fixtures; pinned RIL/CSE integration; explicit connection |

## Benchmark progression

Start with DoubleNumbers and the four independent concurrency reference cases. Add Live Search and Drag and Drop when the supported profiles represent timing and lifetime. Snake and Mario are later multi-workflow benchmarks. Compare normalized semantics, not JSON key order or operator names. Report schema coverage, validator coverage and model stochasticity separately. Finite examples do not establish universal correctness.

## Development discipline

Use functional, class-free application logic, explicit cancellation and sharing, Vitest and virtual time where applicable. No provider-specific types in canonical RIM. Maintain deterministic mock tests independent of API access; live tests must be explicitly enabled. Every milestone records acceptance evidence, versioned dependencies, limitations and unresolved decisions. Do not claim tests passed without executing them.

## Repository continuity

The new workstream destination is `hansschenker/rxjs-so`. The historical `rxjs-structured-output` repository and its existing Knowledge Web/CSE proposal links are retained as historical references until registration of the new destination. No other repositories are changed by this documentation package.
