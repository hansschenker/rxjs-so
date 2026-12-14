# RxJS — The First Principles Vocabulary

### Four vocabularies for understanding, describing and composing reactive computations

Created by Hans Schenker with the help of **OpenAI ChatGPT (GPT-6.2)**, which contributed the succinct notation, consolidation of the four vocabularies, and teaching methodology.

**Version 1.0 · RxJS 7.8.2 · 7 December 2026**

This repository is the shared vocabulary reference for future RxJS projects. Use its identifiers consistently when describing a workflow, documenting an operator, building a typed topology, or selecting an implementation.

> Topology gives structure. Family gives responsibility. Strategy gives behavior. Parameterization gives specialization.

## 1. First Principles

Rather than begin with an operator name, begin with a structural and behavioral intention.

| Vocabulary | Question | Count |
| --- | --- | ---: |
| I — Topology | What is the structure? | 10 |
| II — Family | What is the responsibility? | 11 |
| III — Strategy | What is the behavior? | 55 |
| IV — Parameterization | How is the behavior specialized? | 15 |

```mermaid
flowchart TD
  T["I. Topology · Structure"] --> F["II. Family · Responsibility"]
  F --> S["III. Strategy · Behavior"]
  S --> P["IV. Parameterization · Specialization"]
  P --> I["Implementation · Realization"]
  I --> C["Composition · Workflow"]
  C --> E["Connection · Execution"]
```

The four vocabularies are the inputs to an architectural decision. Implementation is the realization, not a fifth vocabulary in this catalogue.

## I. Topology — Structural vocabulary

Use the established [Typed Dataflow Topology (TDT)](https://github.com/hansschenker/rxjs-tdt) and [Cω type notation](https://github.com/hansschenker/rxjs-type-notation).

| Topology | Cardinality | Typed notation | Intention |
| --- | --- | --- | --- |
| Production | `0 → 1` | `∅ → T*` | Establish a source |
| Transformation | `1 → 1` | `T* → R*` | Modify a dataflow |
| Combination | `N → 1` | `A* × B* → (A × B)*` | Coordinate inputs (pairing example) |
| Distribution | `1 → N` | `T* → T* × … × T*` | Distribute a shared execution |
| Consumption | `1 → 0` | `T* → ∅` | Consume notifications at a sink |
| Dynamic Expansion | `1 → 1` (internal fan-out) | `T* → (R*)*` | Describe inner Observables |
| Flattening | `1 → 1` (internal fan-in) | `(T*)* → T*` | Connect and combine inner executions |
| Buffering | `1 → 1` | `T* → [T]*` | Collect values into arrays |
| Windowing | `1 → 1` (internal fan-out) | `T* → (T*)*` | Organize values into substreams |
| Feedback | `↺` | `Action* → Model* → Action*` | Return results as subsequent inputs |

| Symbol | Meaning |
| --- | --- |
| `0`, `1`, `N` | No, one, or multiple Observable ports/connections |
| `↺` | Feedback cycle |
| `∅` | No Observable port, not an EMPTY Observable |
| `T!` | Individual value of type T |
| `T*` | Observable of T values |
| `[T]` | Collection of T values |
| `(T*)*` | Observable of Observables |
| `A* × B*` | Two separately typed streams |
| `(A × B)*` | One stream of pairs |

**Reading rules.** Cardinality describes stream ports or explicitly shown runtime connections, not the number of emissions. The ten patterns are not mutually exclusive graph primitives. The first five express basic connection arrangements; the others add type or recurrence information. The pairing signature for Combination is illustrative; merge need not emit pairs. Distribution's 1 → N is runtime fan-out, not the return type of share. A higher-order stream is one external Observable; inner connections can vary over time. Dynamic Expansion describes inner sources without necessarily connecting them. Feedback includes different forms of recurrence; an explicit connection cycle is not implied by every stateful operator.

The default compact notation counts primary value-flow ports. Additional control ports may be shown explicitly, e.g. `1→1 + sig$` or `2→1 (Source, Signal)` for takeUntil. State which view is being used. Mark description versus execution topology when relevant.

## II. Family — Responsibility vocabulary

The canonical family names and responsibilities come from our [55 Strategy Buckets](https://github.com/hansschenker/rxjs-55-strategies).

| Notation | Policy Family | Responsibility | Strategies |
| --- | --- | --- | ---: |
| `BND` | Boundary | Organize values into groups | 7 |
| `CON` | Concurrency | Admit and manage overlapping work | 4 |
| `COO` | Coordination | Coordinate multiple input streams | 7 |
| `LIF` | Lifetime | Control the active portion and lifetime of execution | 5 |
| `OBS` | Observation | Inspect values and lifecycle | 3 |
| `PRO` | Protocol | Encode or decode notifications | 2 |
| `ERR` | Error & Recovery | Handle failures and recover | 5 |
| `SCH` | Scheduling | Schedule connections or notifications | 2 |
| `SHR` | Sharing | Share execution and distribute values | 6 |
| `TIM` | Timing | Regulate temporal behavior | 7 |
| `VAL` | Value | Transform, select and accumulate values | 7 |
| | **Total** | | **55** |

Boundary concerns grouping, not the entry and exit of the reactive computation. Sharing includes distribution, connection ownership and reset.

## III. Strategy — Behavioral vocabulary

Use a family-qualified identifier: `Family.Strategy`. For example, `CON.Latest` means replace active inner work with the latest work, whereas `COO.Latest` coordinates the latest values from multiple inputs.

The compact names below are aliases for the full names of all 55 strategies in the [Strategy Atlas](https://github.com/hansschenker/rxjs-55-strategies/blob/main/STRATEGIES.md). Implementations are representative, not exhaustive.

| # | Notation | Strategy | Representative realization |
| ---: | --- | --- | --- |
| 1 | `BND.Count` | Count boundary | bufferCount, windowCount |
| 2 | `BND.Time` | Time boundary | bufferTime, windowTime |
| 3 | `BND.Signal` | Signal boundary | buffer, window |
| 4 | `BND.Toggle` | Opening and closing | bufferToggle, windowToggle |
| 5 | `BND.Closing` | Successive closing selector | bufferWhen, windowWhen |
| 6 | `BND.Key` | Key boundary | groupBy |
| 7 | `BND.Completion` | Completion boundary | toArray |
| 8 | `CON.Overlap` | Overlap | mergeMap, mergeAll |
| 9 | `CON.Latest` | Replace with latest | switchMap, switchAll |
| 10 | `CON.Queue` | Queue | concatMap, concatAll |
| 11 | `CON.Ignore` | Ignore while busy | exhaustMap, exhaustAll |
| 12 | `COO.Concurrent` | Concurrent inputs | merge, mergeWith |
| 13 | `COO.Sequential` | Sequential inputs | concat, concatWith |
| 14 | `COO.Latest` | Latest values | combineLatest, withLatestFrom |
| 15 | `COO.Pair` | Positional pairing | zip, zipWith |
| 16 | `COO.Race` | First responder | race, raceWith |
| 17 | `COO.Join` | Completion join | forkJoin |
| 18 | `COO.Collect` | Collect then coordinate | combineLatestAll, zipAll |
| 19 | `LIF.Take` | Take selected portion | take, takeLast, takeWhile |
| 20 | `LIF.Skip` | Skip selected portion | skip, skipUntil, skipWhile |
| 21 | `LIF.Terminate` | Terminate on control | takeUntil |
| 22 | `LIF.Repeat` | Repeat execution | repeat, repeatWhen |
| 23 | `LIF.Validate` | Validate cardinality | single |
| 24 | `OBS.Values` | Observe values | tap |
| 25 | `OBS.Termination` | Observe termination | tap({ error, complete }) |
| 26 | `OBS.Connection` | Observe connection lifecycle | finalize |
| 27 | `PRO.Encode` | Encode signals | materialize |
| 28 | `PRO.Decode` | Decode signals | dematerialize |
| 29 | `ERR.Propagate` | Propagate error | Default Observable protocol |
| 30 | `ERR.Generate` | Generate failure | throwIfEmpty |
| 31 | `ERR.Replace` | Replace source | catchError |
| 32 | `ERR.Retry` | Reconnect on failure | retry, retryWhen |
| 33 | `ERR.Resume` | Resume next source | onErrorResumeNextWith |
| 34 | `SCH.Connection` | Schedule connection | subscribeOn |
| 35 | `SCH.Notifications` | Schedule notifications | observeOn |
| 36 | `SHR.Live` | Broadcast live | share, multicast, publish |
| 37 | `SHR.Current` | Retain current value | BehaviorSubject, publishBehavior |
| 38 | `SHR.Replay` | Replay retained history | shareReplay, publishReplay |
| 39 | `SHR.Final` | Share final result | AsyncSubject, publishLast |
| 40 | `SHR.Connection` | Manage shared connection | connectable, connect, refCount |
| 41 | `SHR.Reset` | Reset shared execution | share reset options |
| 42 | `TIM.Delay` | Delay each value | delay, delayWhen |
| 43 | `TIM.Quiet` | Wait for quietness | debounce, debounceTime |
| 44 | `TIM.Limit` | Limit rate | throttle, throttleTime |
| 45 | `TIM.Audit` | Release latest at interval end | audit, auditTime |
| 46 | `TIM.Sample` | Sample on a signal | sample, sampleTime |
| 47 | `TIM.Deadline` | Enforce deadline | timeout |
| 48 | `TIM.Measure` | Measure time | timestamp, timeInterval |
| 49 | `VAL.Project` | Project values | map |
| 50 | `VAL.Select` | Select or suppress values | filter, find, partition |
| 51 | `VAL.Accumulate` | Accumulate or summarize | scan, reduce, pairwise |
| 52 | `VAL.Deduplicate` | Suppress duplicates | distinct, distinctUntilChanged |
| 53 | `VAL.Compare` | Compare sequences | sequenceEqual |
| 54 | `VAL.Evaluate` | Evaluate a property | every, isEmpty |
| 55 | `VAL.Introduce` | Introduce values | startWith, endWith, defaultIfEmpty |

Strategies are behavioral solutions, not necessarily individual operators. Some are realized by default protocol behavior, options, static combinators or composition. An operator can have a primary strategy and participating strategies. Legacy examples such as publish and multicast are included for understanding historical RxJS; prefer modern alternatives when writing new code.

The four Concurrency strategies illustrate the vocabulary especially clearly:

| Strategy | New work while busy | Connection policy |
| --- | --- | --- |
| `CON.Overlap` | Admit or queue at capacity | Allow overlap |
| `CON.Latest` | Replace active work | Unsubscribe previous inner |
| `CON.Queue` | Queue | Connect sequentially after completion |
| `CON.Ignore` | Reject | Keep current inner |

Unsubscription closes the connection; actual external cancellation depends on producer teardown.

## IV. Parameterization — Specialization vocabulary

These 15 categories consolidate the parameters, options and behavioral facets found in the 55-strategy catalogue. They are a practical vocabulary, not a claim of mathematical minimality.

| # | Notation | Parameterization | Concrete specializations |
| ---: | --- | --- | --- |
| 1 | `fn` | Functions | Projection, predicate, reducer, error factory, effect, cleanup |
| 2 | `sel` | Selectors | Key, element, duration, closing, inner Observable, replacement selector |
| 3 | `cmp` | Comparators | Equality, ordering |
| 4 | `val` | Values | Constant, seed, initial, default, fallback |
| 5 | `n` | Counts | Take, skip, group size, replay size, repeat/retry count |
| 6 | `idx` | Positions | Index, first, last, group start interval |
| 7 | `dt` | Durations | Delay, span, period, deadline, due time, replay window |
| 8 | `sig$` | Control signals | Opening, closing, termination, sampling, flushing, reset notifier |
| 9 | `src$` | Input sources | Fixed, ordered, competing, primary, secondary, dynamic inner descriptions |
| 10 | `max` | Concurrency limits | Single, bounded overlap, unbounded overlap |
| 11 | `mode` | Behavioral modes | Leading, trailing, inclusive, trigger, release phase |
| 12 | `repr` | Representations | Scalar, array, tuple, record, notification, window |
| 13 | `dist` | Distributors | Subject, BehaviorSubject, ReplaySubject, AsyncSubject, connector factory |
| 14 | `conn` | Connection and lifecycle | Manual, scoped, reference counting, reset on error/complete/zero consumers |
| 15 | `sched` | Scheduling and clocks | queueScheduler, asapScheduler, asyncScheduler, animationFrameScheduler, virtual time, timestamp provider |

Use concrete semantic names such as `seed`, `predicate`, `size`, `stop$` and `bufferSize` when they clarify the role. The short identifiers categorize them; they are not mandatory TypeScript variable names or literal RxJS option names. Selectors and comparators are specialized functions; these categories intentionally overlap. Sources, modes, representations and connection policies may be selected by composition or operator choice rather than a literal argument.

For a pipeable operator factory, the type-level idea is:

```text
operator : P → (T* → R*)
```

Supplying P creates a specialized stream transformation, not an execution. Other constructs such as static combinators and terminal subscriptions have different signatures.

## 2. Unified First Principles notation

```text
⟨ T, F, S, P ⟩ ⇒ I

Topology | Family.Strategy | Parameters ⇒ Implementation
```

T = structure, F = responsibility, S = behavior, P = specialization, I = realization.

| First Principles expression | Implementation |
| --- | --- |
| `1→1 \| VAL.Project \| fn` | `map(fn)` |
| `1→1 \| VAL.Select \| predicate` | `filter(predicate)` |
| `1→1 \| VAL.Accumulate \| fn, seed` | `scan(fn, seed)` |
| `1→1 \| LIF.Take \| n=5` | `take(5)` |
| `1→1 + sig$ \| LIF.Terminate \| stop$` | `takeUntil(stop$)` |
| `1→1 \| CON.Latest \| sel` | `switchMap(sel)` |
| `1→1 \| CON.Overlap \| sel, max=4` | `mergeMap(sel, 4)` |
| `N→1 \| COO.Latest \| src$` | `combineLatest(sources)` |
| `1→1 \| TIM.Quiet \| dt=300ms` | `debounceTime(300)` |
| `1→N \| SHR.Live \| dist=Subject, conn=refCount` | `share()` |
| `1→N \| SHR.Replay \| n=1, conn=refCount` | `shareReplay({ bufferSize: 1, refCount: true })` |
| `1→1 \| SCH.Notifications \| sched=asyncScheduler` | `observeOn(asyncScheduler)` |

This is a design notation, not a programming language, executable specification or promise of a unique mapping. Where lifecycle details matter, explicitly state default and chosen reset conditions, scheduler, source type, and cancellation behavior.

### Example: a live search workflow

**Business intention:** After typing becomes quiet, request the newest query's results. Cancel obsolete connections, share the latest result and close the view's connection on teardown.

```text
1→1 | TIM.Quiet    | dt=300ms             ⇒ debounceTime(300)
1→1 | CON.Latest   | sel=search           ⇒ switchMap(search)
1→N | SHR.Replay   | n=1, conn=refCount    ⇒ shareReplay(...)
1→1 + sig$ | LIF.Terminate | sig$=stop$   ⇒ takeUntil(stop$)
```

```ts
import { debounceTime, switchMap, shareReplay, takeUntil } from 'rxjs';

const results$ = query$.pipe(
  debounceTime(300),
  switchMap(search),
  shareReplay({ bufferSize: 1, refCount: true })
);

const connection = results$.pipe(takeUntil(stop$)).subscribe(render);
```

Here query$, search, stop$ and render are supplied by the application. A new accepted query unsubscribes the previous inner; actual request cancellation requires a cancellable producer. The shared producer is disconnected if the final observer leaves before completion; shareReplay retains successful completion, and resets on error. stop$ must emit to terminate the view connection. Error handling is not shown; select a recovery strategy separately if required. The pipeline is a description until connected.

## 3. Working convention for future RxJS projects

1. Recognize the Topology.
2. Identify the Family.
3. Select the Strategy.
4. Specialize the behavior by Parameterization.
5. Derive the Implementation.
6. Compose the Workflow.
7. Connect the Description.

Use the canonical identifiers in documentation and teaching material. Prefer family-qualified strategy names. Keep the distinction between stream description and execution, primary and control ports, value retention and sharing, and cancellation and underlying physical teardown explicit. Add semantic port names where useful.

Changes to the vocabulary should be made here first or reconciled here explicitly. Preserve existing identifiers unless a documented revision is necessary. This is our project convention, not an official RxJS API standard.

## 4. Scope and references

- [Typed Dataflow Topology](https://github.com/hansschenker/rxjs-tdt) — 10 typed patterns and their visual grammar.
- [Cω Type Notation](https://github.com/hansschenker/rxjs-type-notation) — succinct value and stream types.
- [RxJS 55 Strategy Buckets](https://github.com/hansschenker/rxjs-55-strategies) — 11 families, 55 strategies and 114 named pipeable operator profiles.
- [Topology and Policy Atlas](https://github.com/hansschenker/rxjs-topology-policy) — underlying policy analysis.
- [RxJS From First Principles](https://github.com/hansschenker/rxjs-from-first-principles) — conceptual foundations.
- [RxJS From Top to Bottom](https://github.com/hansschenker/rxjs-top-down-teaching) — workflow-first teaching methodology.

The compact family/strategy/parameter aliases and the 15-category consolidation are established here as version 1.0 of our project vocabulary. The source Strategy Atlas uses the older term Configuration; this reference uses Parameterization. The 55-strategy taxonomy is a reviewed teaching classification, not a proof of irreducibility. Exact behavior still requires the Observable protocol, implementation-specific contracts, and temporal traces or tests.

## 5. Contributors

- **Hans Schenker** — First Principles teaching direction, RxJS architectural intuition, iterative refinement and adoption of the vocabulary.
- **OpenAI ChatGPT (GPT-6.2)** — AI-assisted synthesis of the four vocabularies, succinct identifiers, unified notation, parameterization classification, examples and documentation.

This attribution records the collaborative contribution; it does not imply that the AI has a GitHub account.

---

**Topology is its structure.  
Family is its responsibility.  
Strategy is its behavior.  
Parameterization is its expressive power.  
Composition is its grammar.  
Connection brings it to life.**
