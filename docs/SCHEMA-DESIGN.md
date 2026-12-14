# Schema Design Principles — SO-02 handoff

**Historical SO-01 design constraints.** See the implemented [SO-02 contract](SO-02.md) for scope, versioned mapping and verification results.

## Structural validity versus semantic correctness

| Level | Guarantee / question |
| --- | --- |
| Provider | Does a completed, non-refusal result conform to the supported strict output schema? |
| Local decode | Can the result be safely parsed and validated against the chosen wire version? |
| Canonical validation | Does the mapped result satisfy the selected RIM contract? |
| Resolution | Is every required decision supported by authored evidence, knowledge, compatible bindings and reviewed assumptions? |
| Construction | Does the proposed graph obey composition and lifetime contracts? |
| Verification | Does the realized workflow satisfy observable behavior obligations in the declared scope? |

Strict Structured Outputs can constrain the first level for compatible providers and schemas. Provider refusals, incomplete output and transport failures are separate outcomes. Cross-reference integrity, temporal constraints, type compatibility, evidence and meaning need local verification. The [OpenAI Structured Outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs) is the initial provider reference, carried over from the previous SO-01; SO-02 must check supported keywords and model/API compatibility rather than assume them.

## Existing canonical profiles

Inspected RIM revision: `70bef22a2fbfa2f6aba8565669f21e73be13f461`.

| Profile | Existing contract | Design concern |
| --- | --- | --- |
| v0.1.0 | [Concurrency reference](https://github.com/hansschenker/rxjs-rim/blob/70bef22a2fbfa2f6aba8565669f21e73be13f461/spec/rim.schema.json) | Four reference concurrency cases, not a general workflow graph |
| v0.2.0 | [Linear workflow](https://github.com/hansschenker/rxjs-rim/blob/70bef22a2fbfa2f6aba8565669f21e73be13f461/spec/linear-workflow.schema.json) | Array source, projection, prefix retention; typed symbolic binding declarations and dependencies |

The linear schema uses JSON Schema Draft 2020-12 constructs including `prefixItems`, `oneOf`, constants, patterns and uniqueness constraints. Their presence is not proof of provider support. SO-02 must check each keyword and profile constraint, and distinguish a provider-compatible representation from the canonical schema. A loss-aware mapping may enforce some constraints locally; it must not silently erase semantics or broaden support. Report source profile, schema version, provider representation version and transformation limitations. Do not copy a canonical schema and treat the copy as authoritative.

## Provenance and diagnostic design

Semantic decisions should trace to authored requirement IDs and relevant RKU/CF/vocabulary identifiers. Evidence identifiers must be checked against the actual supplied context; the presence of a string is not verification of its relevance. Domain functions are symbolic references to an independently validated binding registry, never generated code evaluated by the adapter.

Decision statuses such as specified, inferred with evidence, unresolved, conflicting and unsupported are epistemic statuses. They are not strategies. Proposed assumptions do not become accepted without the applicable review policy. A required unresolved decision blocks construction even when the output is valid JSON.

Distinguish at least refusal, incomplete result, schema incompatibility/rejection, transport failure, invalid wire data, invalid canonical representation, unsupported feature and semantic ambiguity/conflict. The concrete tagged outcome model, error-channel policy and wire versioning are deliverables of SO-02, not established here.

## SO-02 acceptance checklist

- [ ] Audit the existing profiles at pinned revisions and record ownership.
- [ ] Select the smallest viable profile for the bounded adapter experiment.
- [ ] Document strict-provider keyword compatibility against the selected API/model.
- [ ] Define wire-to-canonical mappings and a versioned diagnostic envelope.
- [ ] Validate positive/negative fixtures locally, including invalid dependencies, wrong binding kinds, unknown references and unsupported policies.
- [ ] Demonstrate no silent semantic loss and preserve unresolved decisions.
- [ ] Record actual verification results and remaining limitations.

The checklist is the original SO-01 handoff. [SO-02](SO-02.md) records completed local checks and the remaining live-provider gate.
