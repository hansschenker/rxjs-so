// Canonical identifiers transcribed from the pinned vocabulary reference.
// No operator names or realization rules belong here.
export const vocabularySource = {
  repository: "hansschenker/rxjs-vocabulary",
  commit: "b3bf982dd375bf14e684d2f0c6307a3de7bcb695",
  version: "1.0",
  targetRxjs: "7.8.2"
} as const

export const topologies = [
  {
    "name": "Production",
    "cardinality": "0 → 1",
    "notation": "∅ → T*",
    "meaning": "Establish a source"
  },
  {
    "name": "Transformation",
    "cardinality": "1 → 1",
    "notation": "T* → R*",
    "meaning": "Modify a dataflow"
  },
  {
    "name": "Combination",
    "cardinality": "N → 1",
    "notation": "A* × B* → (A × B)*",
    "meaning": "Coordinate inputs (pairing example)"
  },
  {
    "name": "Distribution",
    "cardinality": "1 → N",
    "notation": "T* → T* × … × T*",
    "meaning": "Distribute a shared execution"
  },
  {
    "name": "Consumption",
    "cardinality": "1 → 0",
    "notation": "T* → ∅",
    "meaning": "Consume notifications at a sink"
  },
  {
    "name": "Dynamic Expansion",
    "cardinality": "1 → 1 (internal fan-out)",
    "notation": "T* → (R*)*",
    "meaning": "Describe inner Observables"
  },
  {
    "name": "Flattening",
    "cardinality": "1 → 1 (internal fan-in)",
    "notation": "(T*)* → T*",
    "meaning": "Connect and combine inner executions"
  },
  {
    "name": "Buffering",
    "cardinality": "1 → 1",
    "notation": "T* → [T]*",
    "meaning": "Collect values into arrays"
  },
  {
    "name": "Windowing",
    "cardinality": "1 → 1 (internal fan-out)",
    "notation": "T* → (T*)*",
    "meaning": "Organize values into substreams"
  },
  {
    "name": "Feedback",
    "cardinality": "↺",
    "notation": "Action* → Model* → Action*",
    "meaning": "Return results as subsequent inputs"
  }
] as const
export const families = [
  {
    "id": "BND",
    "name": "Boundary",
    "meaning": "Organize values into groups",
    "count": 7
  },
  {
    "id": "CON",
    "name": "Concurrency",
    "meaning": "Admit and manage overlapping work",
    "count": 4
  },
  {
    "id": "COO",
    "name": "Coordination",
    "meaning": "Coordinate multiple input streams",
    "count": 7
  },
  {
    "id": "LIF",
    "name": "Lifetime",
    "meaning": "Control the active portion and lifetime of execution",
    "count": 5
  },
  {
    "id": "OBS",
    "name": "Observation",
    "meaning": "Inspect values and lifecycle",
    "count": 3
  },
  {
    "id": "PRO",
    "name": "Protocol",
    "meaning": "Encode or decode notifications",
    "count": 2
  },
  {
    "id": "ERR",
    "name": "Error & Recovery",
    "meaning": "Handle failures and recover",
    "count": 5
  },
  {
    "id": "SCH",
    "name": "Scheduling",
    "meaning": "Schedule connections or notifications",
    "count": 2
  },
  {
    "id": "SHR",
    "name": "Sharing",
    "meaning": "Share execution and distribute values",
    "count": 6
  },
  {
    "id": "TIM",
    "name": "Timing",
    "meaning": "Regulate temporal behavior",
    "count": 7
  },
  {
    "id": "VAL",
    "name": "Value",
    "meaning": "Transform, select and accumulate values",
    "count": 7
  }
] as const
export const strategies = [
  {
    "id": "BND.Count",
    "name": "Count boundary"
  },
  {
    "id": "BND.Time",
    "name": "Time boundary"
  },
  {
    "id": "BND.Signal",
    "name": "Signal boundary"
  },
  {
    "id": "BND.Toggle",
    "name": "Opening and closing"
  },
  {
    "id": "BND.Closing",
    "name": "Successive closing selector"
  },
  {
    "id": "BND.Key",
    "name": "Key boundary"
  },
  {
    "id": "BND.Completion",
    "name": "Completion boundary"
  },
  {
    "id": "CON.Overlap",
    "name": "Overlap"
  },
  {
    "id": "CON.Latest",
    "name": "Replace with latest"
  },
  {
    "id": "CON.Queue",
    "name": "Queue"
  },
  {
    "id": "CON.Ignore",
    "name": "Ignore while busy"
  },
  {
    "id": "COO.Concurrent",
    "name": "Concurrent inputs"
  },
  {
    "id": "COO.Sequential",
    "name": "Sequential inputs"
  },
  {
    "id": "COO.Latest",
    "name": "Latest values"
  },
  {
    "id": "COO.Pair",
    "name": "Positional pairing"
  },
  {
    "id": "COO.Race",
    "name": "First responder"
  },
  {
    "id": "COO.Join",
    "name": "Completion join"
  },
  {
    "id": "COO.Collect",
    "name": "Collect then coordinate"
  },
  {
    "id": "LIF.Take",
    "name": "Take selected portion"
  },
  {
    "id": "LIF.Skip",
    "name": "Skip selected portion"
  },
  {
    "id": "LIF.Terminate",
    "name": "Terminate on control"
  },
  {
    "id": "LIF.Repeat",
    "name": "Repeat execution"
  },
  {
    "id": "LIF.Validate",
    "name": "Validate cardinality"
  },
  {
    "id": "OBS.Values",
    "name": "Observe values"
  },
  {
    "id": "OBS.Termination",
    "name": "Observe termination"
  },
  {
    "id": "OBS.Connection",
    "name": "Observe connection lifecycle"
  },
  {
    "id": "PRO.Encode",
    "name": "Encode signals"
  },
  {
    "id": "PRO.Decode",
    "name": "Decode signals"
  },
  {
    "id": "ERR.Propagate",
    "name": "Propagate error"
  },
  {
    "id": "ERR.Generate",
    "name": "Generate failure"
  },
  {
    "id": "ERR.Replace",
    "name": "Replace source"
  },
  {
    "id": "ERR.Retry",
    "name": "Reconnect on failure"
  },
  {
    "id": "ERR.Resume",
    "name": "Resume next source"
  },
  {
    "id": "SCH.Connection",
    "name": "Schedule connection"
  },
  {
    "id": "SCH.Notifications",
    "name": "Schedule notifications"
  },
  {
    "id": "SHR.Live",
    "name": "Broadcast live"
  },
  {
    "id": "SHR.Current",
    "name": "Retain current value"
  },
  {
    "id": "SHR.Replay",
    "name": "Replay retained history"
  },
  {
    "id": "SHR.Final",
    "name": "Share final result"
  },
  {
    "id": "SHR.Connection",
    "name": "Manage shared connection"
  },
  {
    "id": "SHR.Reset",
    "name": "Reset shared execution"
  },
  {
    "id": "TIM.Delay",
    "name": "Delay each value"
  },
  {
    "id": "TIM.Quiet",
    "name": "Wait for quietness"
  },
  {
    "id": "TIM.Limit",
    "name": "Limit rate"
  },
  {
    "id": "TIM.Audit",
    "name": "Release latest at interval end"
  },
  {
    "id": "TIM.Sample",
    "name": "Sample on a signal"
  },
  {
    "id": "TIM.Deadline",
    "name": "Enforce deadline"
  },
  {
    "id": "TIM.Measure",
    "name": "Measure time"
  },
  {
    "id": "VAL.Project",
    "name": "Project values"
  },
  {
    "id": "VAL.Select",
    "name": "Select or suppress values"
  },
  {
    "id": "VAL.Accumulate",
    "name": "Accumulate or summarize"
  },
  {
    "id": "VAL.Deduplicate",
    "name": "Suppress duplicates"
  },
  {
    "id": "VAL.Compare",
    "name": "Compare sequences"
  },
  {
    "id": "VAL.Evaluate",
    "name": "Evaluate a property"
  },
  {
    "id": "VAL.Introduce",
    "name": "Introduce values"
  }
] as const
export const parameterCategories = [
  {
    "id": "fn",
    "name": "Functions"
  },
  {
    "id": "sel",
    "name": "Selectors"
  },
  {
    "id": "cmp",
    "name": "Comparators"
  },
  {
    "id": "val",
    "name": "Values"
  },
  {
    "id": "n",
    "name": "Counts"
  },
  {
    "id": "idx",
    "name": "Positions"
  },
  {
    "id": "dt",
    "name": "Durations"
  },
  {
    "id": "sig$",
    "name": "Control signals"
  },
  {
    "id": "src$",
    "name": "Input sources"
  },
  {
    "id": "max",
    "name": "Concurrency limits"
  },
  {
    "id": "mode",
    "name": "Behavioral modes"
  },
  {
    "id": "repr",
    "name": "Representations"
  },
  {
    "id": "dist",
    "name": "Distributors"
  },
  {
    "id": "conn",
    "name": "Connection and lifecycle"
  },
  {
    "id": "sched",
    "name": "Scheduling and clocks"
  }
] as const

export type TopologyName = typeof topologies[number]["name"]
export type FamilyId = typeof families[number]["id"]
export type StrategyId = typeof strategies[number]["id"]
export type StrategyOf<F extends FamilyId> = Extract<StrategyId, `${F}.${string}`>
export type ParameterCategory = typeof parameterCategories[number]["id"]

export const isStrategyOf = <F extends FamilyId>(
  family: F, strategy: string
): strategy is StrategyOf<F> =>
  strategy.startsWith(family + ".") && strategies.some(s => s.id === strategy)

// Starter parameter contracts: dynamic projection only, not every realization.
// No implied scheduler, concurrency limit, sharing or cancellation defaults.
export const concurrencyProjectionParameters = {
  "CON.Overlap": { required: ["src$", "sel"], optional: ["max"] },
  "CON.Latest": { required: ["src$", "sel"], optional: [] },
  "CON.Queue": { required: ["src$", "sel"], optional: [] },
  "CON.Ignore": { required: ["src$", "sel"], optional: [] }
} as const satisfies Record<StrategyOf<"CON">, {
  required: readonly ParameterCategory[]
  optional: readonly ParameterCategory[]
}>

export const validateConcurrencyParameters = (
  strategy: string,
  raw: unknown
): readonly string[] => {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    return ["Expected a parameter record."]
  const record = raw as Record<string, unknown>
  if (!isStrategyOf("CON", strategy)) return ["Unknown concurrency strategy: " + strategy]
  const schema = concurrencyProjectionParameters[strategy]
  const allowed: readonly string[] = [...schema.required, ...schema.optional]
  const diagnostics: string[] = []
  for (const key of Object.keys(record))
    if (!allowed.includes(key)) diagnostics.push("Unexpected parameter: " + key)
  for (const key of schema.required)
    if (!Object.hasOwn(record, key) || typeof record[key] !== "string" || !record[key].trim())
      diagnostics.push("Missing or invalid domain reference: " + key)
  if (Object.hasOwn(record, "max") && allowed.includes("max")) {
    const n = record.max
    if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 1)
      diagnostics.push("max must be a positive safe integer.")
  }
  return diagnostics
}
